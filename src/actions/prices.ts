"use server";

import { Prisma } from "@prisma/client";
import { runAction } from "@/lib/action";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { idFrom, optionalText, requiredText } from "@/lib/form";
import { awayPriceFrom, priceFrom } from "@/lib/prices";
import { requireRole } from "@/lib/session";

const EDITORS = ["ADMIN", "NOC"] as const;

function fieldsFrom(formData: FormData) {
  return {
    name: requiredText(formData, "name", "Type of work", 80),
    price: priceFrom(formData),
    awayPrice: awayPriceFrom(formData),
    unit: optionalText(formData, "unit", 20) || "each",
    details: optionalText(formData, "details", 300),
  };
}

async function assertUnique(organizationId: string, name: string, exceptId?: string) {
  const existing = await prisma.workPrice.findMany({ where: { organizationId }, select: { id: true, name: true } });
  if (existing.some((item) => item.id !== exceptId && item.name.toLowerCase() === name.toLowerCase())) {
    throw new AppError(`${name} is already in service charges`);
  }
}

function rethrow(error: unknown, name: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new AppError(`${name} is already in service charges`);
  }
  throw error;
}

async function ownPrice(organizationId: string, formData: FormData) {
  const item = await prisma.workPrice.findFirst({ where: { id: idFrom(formData, "priceId", "Service charge"), organizationId } });
  if (!item) throw new AppError("That service charge is not in your company");
  return item;
}

export async function addWorkPrice(formData: FormData) {
  const user = await requireRole([...EDITORS]);
  await runAction("/settings", async () => {
    const data = fieldsFrom(formData);
    await assertUnique(user.organizationId, data.name);
    await prisma.workPrice.create({ data: { ...data, organizationId: user.organizationId } }).catch((error) => rethrow(error, data.name));
    return `${data.name} added`;
  });
}

export async function updateWorkPrice(formData: FormData) {
  const user = await requireRole([...EDITORS]);
  await runAction("/settings", async () => {
    const item = await ownPrice(user.organizationId, formData);
    const data = fieldsFrom(formData);
    await assertUnique(user.organizationId, data.name, item.id);
    await prisma.workPrice.update({ where: { id: item.id }, data }).catch((error) => rethrow(error, data.name));
    return `${data.name} updated`;
  });
}

export async function removeWorkPrice(formData: FormData) {
  const user = await requireRole([...EDITORS]);
  await runAction("/settings", async () => {
    const item = await ownPrice(user.organizationId, formData);
    await prisma.workPrice.delete({ where: { id: item.id } });
    return `${item.name} removed`;
  });
}
