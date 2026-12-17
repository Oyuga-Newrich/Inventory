import { SignJWT, jwtVerify } from "jose";
import { workDayKey } from "@/lib/workday";

export const SESSION_COOKIE = "fieldstock_session";

export const ROLES = ["SYSTEM", "ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] as const;
export type Role = (typeof ROLES)[number];

export type SessionPayload = {
  userId: string;
  organizationId: string;
  role: Role;
  name: string;
  email: string;
};

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters");
  }
  return new TextEncoder().encode(value);
}

function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export async function signSessionToken(payload: SessionPayload, expiresAt?: Date) {
  const claims = expiresAt ? { ...payload, day: workDayKey() } : payload;
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresAt ?? "7d")
    .sign(secret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    const userId = payload.userId;
    const organizationId = payload.organizationId;
    const role = payload.role;
    const name = payload.name;
    const email = payload.email;
    if (
      typeof userId !== "string" ||
      typeof organizationId !== "string" ||
      typeof role !== "string" ||
      typeof name !== "string" ||
      typeof email !== "string" ||
      !isRole(role)
    ) {
      return null;
    }
    if (role === "TECHNICIAN" && payload.day !== workDayKey()) return null;
    return { userId, organizationId, role, name, email };
  } catch {
    return null;
  }
}
