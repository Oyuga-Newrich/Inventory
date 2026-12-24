"use server";

import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export async function savePushSubscription(input: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }) {
  const user = await requireUser();
  if (user.role === "SYSTEM") return { ok: false as const };
  const endpoint = text(input.endpoint);
  const p256dh = text(input.keys?.p256dh);
  const auth = text(input.keys?.auth);
  if (!endpoint.startsWith("https://") || !p256dh || !auth) return { ok: false as const };

  await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: {
      organizationId: user.organizationId,
      userId: user.userId,
      endpoint,
      p256dh,
      auth,
    },
    update: {
      organizationId: user.organizationId,
      userId: user.userId,
      p256dh,
      auth,
    },
  });
  return { ok: true as const };
}

export async function removePushSubscription(endpoint: string) {
  const user = await requireUser();
  const value = text(endpoint);
  if (!value) return { ok: false as const };
  await prisma.pushSubscription.deleteMany({
    where: { endpoint: value, userId: user.userId, organizationId: user.organizationId },
  });
  return { ok: true as const };
}
