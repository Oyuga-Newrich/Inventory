"use server";

import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { runAction } from "@/lib/action";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { emailFrom, idFrom, passwordFrom, requiredText, returnPath, roleFrom, systemPath } from "@/lib/form";
import { isPlan, planLabel } from "@/lib/plans";
import { requireRole } from "@/lib/session";
import { recordVehicleStay } from "@/lib/vehicle-log";

export async function createCompany(formData: FormData) {
  await requireRole(["SYSTEM"]);
  const returnTo = returnPath(formData, "/system");
  await runAction(returnTo, async () => {
    const company = requiredText(formData, "company", "Company name", 80);
    const name = requiredText(formData, "name", "Admin name", 80);
    const email = emailFrom(formData);
    const password = passwordFrom(formData);
    const passwordHash = await bcrypt.hash(password, 10);
    try {
      await prisma.$transaction(async (tx) => {
        const organization = await tx.organization.create({
          data: { name: company, plan: "trial" },
        });
        await tx.warehouse.create({
          data: { organizationId: organization.id, name: "Main warehouse" },
        });
        await tx.user.create({
          data: {
            organizationId: organization.id,
            name,
            email,
            passwordHash,
            role: "ADMIN",
          },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("That email already has an account");
      }
      throw error;
    }
    return `${company} added`;
  });
}

function companyReturn(formData: FormData) {
  return systemPath(String(formData.get("returnTo") ?? "")) ?? "/system";
}

async function customerCompany(actorOrganizationId: string, organizationId: string) {
  if (organizationId === actorOrganizationId) {
    throw new AppError("The system company cannot be changed here");
  }
  const organization = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!organization) throw new AppError("That company was not found");
  return organization;
}

export async function updateCompany(formData: FormData) {
  const actor = await requireRole(["SYSTEM"]);
  const returnTo = companyReturn(formData);
  await runAction(returnTo, async () => {
    const organizationId = idFrom(formData, "organizationId", "Company");
    const organization = await customerCompany(actor.organizationId, organizationId);
    const name = requiredText(formData, "name", "Company name", 80);
    const plan = String(formData.get("plan") ?? "");
    if (!isPlan(plan)) throw new AppError("Choose a plan");
    await prisma.organization.update({
      where: { id: organization.id },
      data: { name, plan },
    });
    return `${name} saved on ${planLabel(plan)}`;
  });
}

export async function addCompanyUser(formData: FormData) {
  const actor = await requireRole(["SYSTEM"]);
  const returnTo = companyReturn(formData);
  await runAction(returnTo, async () => {
    const organizationId = idFrom(formData, "organizationId", "Company");
    await customerCompany(actor.organizationId, organizationId);
    const name = requiredText(formData, "name", "Name", 80);
    const email = emailFrom(formData);
    const password = passwordFrom(formData);
    const role = roleFrom(formData);
    const passwordHash = await bcrypt.hash(password, 10);
    try {
      await prisma.user.create({
        data: { organizationId, name, email, passwordHash, role },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("That email already has an account");
      }
      throw error;
    }
    return `${name} can sign in with the password you set`;
  });
}

export async function updateCompanyUser(formData: FormData) {
  const actor = await requireRole(["SYSTEM"]);
  const returnTo = companyReturn(formData);
  await runAction(returnTo, async () => {
    const organizationId = idFrom(formData, "organizationId", "Company");
    await customerCompany(actor.organizationId, organizationId);
    const userId = idFrom(formData, "userId", "Person");
    const member = await prisma.user.findFirst({ where: { id: userId, organizationId } });
    if (!member || member.role === "SYSTEM") throw new AppError("That person is not in this company");
    const name = requiredText(formData, "name", "Name", 80);
    const email = emailFrom(formData);
    const role = roleFrom(formData);
    const password = String(formData.get("password") ?? "");
    if (password && (password.length < 8 || password.length > 72)) {
      throw new AppError("Password must be 8 to 72 characters");
    }
    if (member.role === "ADMIN" && role !== "ADMIN") {
      const admins = await prisma.user.count({ where: { organizationId, role: "ADMIN" } });
      if (admins <= 1) throw new AppError("This company needs at least one admin");
    }
    try {
      await prisma.user.update({
        where: { id: member.id },
        data: {
          name,
          email,
          role,
          ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("That email already has an account");
      }
      throw error;
    }
    return password ? `${name} saved, including a new password` : `${name} saved`;
  });
}

export async function deleteCompanyUser(formData: FormData) {
  const actor = await requireRole(["SYSTEM"]);
  const returnTo = companyReturn(formData);
  await runAction(returnTo, async () => {
    if (String(formData.get("confirm") ?? "") !== "yes") {
      throw new AppError("Confirm that this account should be deleted");
    }
    const organizationId = idFrom(formData, "organizationId", "Company");
    await customerCompany(actor.organizationId, organizationId);
    const userId = idFrom(formData, "userId", "Person");
    const member = await prisma.user.findFirst({ where: { id: userId, organizationId } });
    if (!member || member.role === "SYSTEM") throw new AppError("That person is not in this company");
    if (member.role === "ADMIN") {
      const admins = await prisma.user.count({ where: { organizationId, role: "ADMIN" } });
      if (admins <= 1) throw new AppError("This company needs at least one admin");
    }
    await prisma.$transaction(async (tx) => {
      await recordVehicleStay(tx, {
        organizationId,
        userId: member.id,
        userName: member.name,
        vehicleId: null,
      });
      await tx.movement.updateMany({
        where: { organizationId, actorId: member.id },
        data: { actorName: member.name },
      });
      await tx.user.delete({ where: { id: member.id } });
    });
    return `${member.name} deleted. Their past movements stay in history.`;
  });
}

export async function deleteCompany(formData: FormData) {
  const actor = await requireRole(["SYSTEM"]);
  await runAction("/system", async () => {
    if (String(formData.get("confirm") ?? "") !== "yes") {
      throw new AppError("Confirm that this company should be deleted");
    }
    const organizationId = idFrom(formData, "organizationId", "Company");
    if (organizationId === actor.organizationId) {
      throw new AppError("The system company cannot be deleted");
    }
    const organization = await prisma.organization.findUnique({ where: { id: organizationId } });
    if (!organization) throw new AppError("That company was not found");
    if (!organization.suspended) throw new AppError("Suspend the company before deleting it");
    await prisma.$transaction(async (tx) => {
      await tx.movement.deleteMany({ where: { organizationId } });
      await tx.jobEquipment.deleteMany({ where: { organizationId } });
      await tx.jobItem.deleteMany({ where: { organizationId } });
      await tx.jobCharge.deleteMany({ where: { organizationId } });
      await tx.job.deleteMany({ where: { organizationId } });
      await tx.serialUnit.deleteMany({ where: { organizationId } });
      await tx.stockBalance.deleteMany({ where: { organizationId } });
      await tx.user.updateMany({ where: { organizationId }, data: { activeVehicleId: null } });
      await tx.vehicleStay.deleteMany({ where: { organizationId } });
      await tx.vehicle.deleteMany({ where: { organizationId } });
      await tx.site.deleteMany({ where: { organizationId } });
      await tx.hotspot.deleteMany({ where: { organizationId } });
      await tx.customer.deleteMany({ where: { organizationId } });
      await tx.warehouse.deleteMany({ where: { organizationId } });
      await tx.product.deleteMany({ where: { organizationId } });
      await tx.settingOption.deleteMany({ where: { organizationId } });
      await tx.workPrice.deleteMany({ where: { organizationId } });
      await tx.user.deleteMany({ where: { organizationId } });
      await tx.organization.delete({ where: { id: organizationId } });
    });
    return `${organization.name} deleted`;
  });
}

export async function setCompanySuspended(formData: FormData) {
  const actor = await requireRole(["SYSTEM"]);
  const returnTo = companyReturn(formData);
  await runAction(returnTo, async () => {
    const organizationId = idFrom(formData, "organizationId", "Company");
    if (organizationId === actor.organizationId) {
      throw new AppError("The system company cannot be suspended");
    }
    const organization = await prisma.organization.findUnique({ where: { id: organizationId } });
    if (!organization) throw new AppError("That company was not found");
    const suspended = formData.get("suspended") === "yes";
    await prisma.organization.update({
      where: { id: organization.id },
      data: { suspended },
    });
    return suspended ? `${organization.name} suspended` : `${organization.name} restored`;
  });
}
