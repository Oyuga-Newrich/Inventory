"use server";

import { Prisma } from "@prisma/client";
import { runAction } from "@/lib/action";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { idFrom, requiredText, returnPath } from "@/lib/form";
import { requireRole } from "@/lib/session";
import { settingList } from "@/lib/settings";

export async function addSettingOption(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/settings");
  await runAction(returnTo, async () => {
    const list = settingList(String(formData.get("kind") ?? ""));
    if (!list) throw new AppError("Choose a settings list");
    const value = requiredText(formData, "value", list.title, list.max);
    const existing = await prisma.settingOption.findMany({
      where: { organizationId: user.organizationId, kind: list.kind },
    });
    if (existing.some((option) => option.value.toLowerCase() === value.toLowerCase())) {
      throw new AppError(`${value} is already in ${list.title.toLowerCase()}`);
    }
    try {
      await prisma.settingOption.create({
        data: { organizationId: user.organizationId, kind: list.kind, value },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError(`${value} is already in ${list.title.toLowerCase()}`);
      }
      throw error;
    }
    return `${value} added`;
  });
}

export async function removeSettingOption(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/settings");
  await runAction(returnTo, async () => {
    const optionId = idFrom(formData, "optionId", "Setting");
    const option = await prisma.settingOption.findFirst({
      where: { id: optionId, organizationId: user.organizationId },
    });
    if (!option) throw new AppError("That setting is not in your company");
    await prisma.settingOption.delete({ where: { id: option.id } });
    return `${option.value} removed`;
  });
}
