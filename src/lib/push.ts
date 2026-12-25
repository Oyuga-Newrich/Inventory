import { sendNotification, setVapidDetails } from "web-push";
import { prisma } from "@/lib/db";
import { displayNickname } from "@/lib/names";
import { vapidKeys } from "@/lib/vapid";

type PushPayload = {
  title: string;
  body: string;
  url: string;
};

type SubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

function vapid() {
  const keys = vapidKeys();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:notify@kodi.local";
  if (!keys) return null;
  return { ...keys, subject };
}

function jobLine(title: string, location: string, extra?: string) {
  const name = title.trim() || "Untitled job";
  const place = location.trim();
  return [name, place, extra?.trim()].filter(Boolean).join(" · ");
}

async function sendToSubscriptions(subscriptions: SubscriptionRow[], payload: PushPayload) {
  const keys = vapid();
  if (!keys || subscriptions.length === 0) return;
  setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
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

export async function notifyJobAssigned(input: {
  organizationId: string;
  assigneeId: string | null;
  actorId: string;
  jobId: string;
  title: string;
  location: string;
}) {
  if (!input.assigneeId || input.assigneeId === input.actorId) return;
  if (!vapid()) return;

  const person = await prisma.user.findFirst({
    where: { id: input.assigneeId, organizationId: input.organizationId, deactivated: false },
    select: { id: true },
  });
  if (!person) return;

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: person.id, organizationId: input.organizationId },
  });
  await sendToSubscriptions(subscriptions, {
    title: "Job assigned",
    body: jobLine(input.title, input.location),
    url: `/schedule?job=${input.jobId}`,
  });
}

export async function notifyOfficeFromTechnician(input: {
  organizationId: string;
  actorId: string;
  actorName: string;
  actorNickname?: string | null;
  jobId: string;
  title: string;
  location: string;
  heading: string;
  detail?: string;
}) {
  if (!vapid()) return;

  const office = await prisma.user.findMany({
    where: {
      organizationId: input.organizationId,
      deactivated: false,
      role: { in: ["ADMIN", "NOC", "STOREKEEPER"] },
      id: { not: input.actorId },
    },
    select: { id: true },
  });
  if (office.length === 0) return;

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { organizationId: input.organizationId, userId: { in: office.map((person) => person.id) } },
  });
  const who = displayNickname({ name: input.actorName, nickname: input.actorNickname });
  await sendToSubscriptions(subscriptions, {
    title: input.heading,
    body: [who, jobLine(input.title, input.location), input.detail?.trim()].filter(Boolean).join(" · "),
    url: `/schedule?job=${input.jobId}`,
  });
}
