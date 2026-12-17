import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE,
  type Role,
  type SessionPayload,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth-token";
import { prisma } from "@/lib/db";
import { releaseVehiclesAtMidnight } from "@/lib/vehicle-log";
import { endOfWorkDay } from "@/lib/workday";

export type CurrentUser = SessionPayload & {
  organizationName: string;
  nickname: string;
  activeVehicleId: string | null;
  activeVehicleLabel: string | null;
};

const WEEK = 60 * 60 * 24 * 7;

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export async function setSession(payload: SessionPayload) {
  const until = payload.role === "TECHNICIAN" ? endOfWorkDay() : undefined;
  const token = await signSessionToken(payload, until);
  const maxAge = until ? Math.max(60, Math.floor((until.getTime() - Date.now()) / 1000)) : WEEK;
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { ...cookieOptions, maxAge });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  // The session cookie opts the page out of static prerendering. The database
  // query has to come after it, because the runtime file does not exist during `next build`.
  const jar = await cookies();
  await releaseVehiclesAtMidnight();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: { organization: true, activeVehicle: true },
  });

  if (!user || user.organizationId !== payload.organizationId) {
    return null;
  }
  if (user.organization.suspended && user.role !== "SYSTEM") {
    return null;
  }
  if (user.deactivated) {
    return null;
  }

  const vehicle =
    user.activeVehicle && user.activeVehicle.organizationId === user.organizationId
      ? user.activeVehicle
      : null;

  return {
    userId: user.id,
    organizationId: user.organizationId,
    role: user.role,
    name: user.name,
    email: user.email,
    nickname: user.nickname,
    organizationName: user.organization.name,
    activeVehicleId: vehicle?.id ?? null,
    activeVehicleLabel: vehicle ? `${vehicle.name} · ${vehicle.plate}` : null,
  };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/logout");
  return user;
}

export async function requireRole(roles: Role[]) {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    redirect("/dashboard?error=You+do+not+have+access+to+that+page.");
  }
  return user;
}
