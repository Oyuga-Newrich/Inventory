import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "@/lib/db";
import { vapidKeys } from "@/lib/vapid";

type PushPayload = {
  title: string;
  body: string;
  url: string;
};

function vapid() {
  const keys = vapidKeys();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:notify@kodi.local";
  if (!keys) return null;
  return { ...keys, subject };
}

export async function notifyJobAssigned(input: {
  organizationId: string;
  assigneeId: string | null;
  actorId: string;
  jobId: string;
  title: string;
  location: string;
}) {
  if (!input.assigneeId || input.assigneeId === input.actorId) return;
  const keys = vapid();
  if (!keys) return;

  const person = await prisma.user.findFirst({
    where: { id: input.assigneeId, organizationId: input.organizationId, deactivated: false },
    select: { id: true },
  });
  if (!person) return;

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: person.id, organizationId: input.organizationId },
  });
  if (subscriptions.length === 0) return;

  setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
  const title = input.title.trim() || "Untitled job";
  const place = input.location.trim();
  const payload: PushPayload = {
    title: "Job assigned",
    body: place ? `${title} · ${place}` : title,
    url: `/schedule?job=${input.jobId}`,
  };
  const body = JSON.stringify(payload);

  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          body,
        );
      } catch (error) {
        const status = typeof error === "object" && error && "statusCode" in error ? Number(error.statusCode) : 0;
        if (status === 404 || status === 410) {
          await prisma.pushSubscription.deleteMany({ where: { id: subscription.id } });
        }
      }
    }),
  );
}
