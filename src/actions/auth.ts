"use server";

import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { runAction } from "@/lib/action";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { emailFrom, idFrom, optionalText, passwordFrom, requiredText, returnPath, roleFrom } from "@/lib/form";
import { openVehicleJob } from "@/lib/crew";
import { recordVehicleStay, releaseVehiclesAtMidnight } from "@/lib/vehicle-log";
import { clearSession, requireRole, requireUser, setSession } from "@/lib/session";
import { redirect } from "next/navigation";

export async function signup(formData: FormData) {
  try {
    const company = requiredText(formData, "company", "Company name", 80);
    const name = requiredText(formData, "name", "Your name", 80);
    const email = emailFrom(formData);
    const password = passwordFrom(formData);
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: { name: company, plan: "trial" },
      });
      await tx.warehouse.create({
        data: { organizationId: organization.id, name: "Main warehouse" },
      });
      return tx.user.create({
        data: {
          organizationId: organization.id,
          name,
          email,
          passwordHash,
          role: "ADMIN",
        },
      });
    });
    await setSession({
      userId: user.id,
      organizationId: user.organizationId,
      role: user.role,
      name: user.name,
      email: user.email,
    });
  } catch (error) {
    if (error instanceof AppError) {
      redirect(`/signup?error=${encodeURIComponent(error.message)}`);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      redirect("/signup?error=That+email+already+has+an+account");
    }
    throw error;
  }
  redirect("/dashboard");
}

export async function systemAdminAvailable() {
  const existing = await prisma.user.count({ where: { role: "SYSTEM" } });
  return existing === 0;
}

export async function createSystemAdmin(formData: FormData) {
  try {
    const name = requiredText(formData, "name", "Your name", 80);
    const email = emailFrom(formData);
    const password = passwordFrom(formData);
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.count({ where: { role: "SYSTEM" } });
      if (existing > 0) throw new AppError("A system admin already exists");
      await tx.organization.upsert({
        where: { id: "org_system" },
        update: { name: "Kodi", suspended: false },
        create: { id: "org_system", name: "Kodi", plan: "trial", suspended: false },
      });
      return tx.user.create({
        data: {
          organizationId: "org_system",
          name,
          email,
          passwordHash,
          role: "SYSTEM",
        },
      });
    });
    await setSession({
      userId: user.id,
      organizationId: user.organizationId,
      role: user.role,
      name: user.name,
      email: user.email,
    });
  } catch (error) {
    if (error instanceof AppError) return { error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "That email already has an account" };
    }
    throw error;
  }
  redirect("/system");
}

export async function login(formData: FormData) {
  let next = "/dashboard";
  try {
    const email = emailFrom(formData);
    const password = String(formData.get("password") ?? "");
    const user = await prisma.user.findUnique({ where: { email }, include: { organization: true } });
    const matches = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !matches) throw new AppError("Email or password is incorrect");
    if (user.organization.suspended && user.role !== "SYSTEM") {
      throw new AppError("This company is suspended");
    }
    if (user.deactivated) {
      throw new AppError("This account is deactivated");
    }
    await releaseVehiclesAtMidnight();
    const fresh = await prisma.user.findUnique({ where: { id: user.id }, select: { activeVehicleId: true } });
    const activeVehicleId = fresh?.activeVehicleId ?? null;
    if (user.role === "SYSTEM") next = "/system";
    if (user.role === "TECHNICIAN") {
      if (activeVehicleId) {
        const open = await openVehicleJob(user.organizationId, activeVehicleId);
        next = open ? "/schedule" : "/dashboard";
        await recordVehicleStay(prisma, {
          organizationId: user.organizationId,
          userId: user.id,
          userName: user.name,
          vehicleId: activeVehicleId,
        });
      } else {
        next = "/vehicles";
      }
    }
    await setSession({
      userId: user.id,
      organizationId: user.organizationId,
      role: user.role,
      name: user.name,
      email: user.email,
    });
  } catch (error) {
    if (error instanceof AppError) {
      redirect(`/login?error=${encodeURIComponent(error.message)}`);
    }
    throw error;
  }
  redirect(next);
}

export async function logout() {
  await clearSession();
  redirect("/login");
}

export async function updateOrganization(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/company");
  await runAction(returnTo, async () => {
    const name = requiredText(formData, "name", "Company name", 80);
    await prisma.organization.update({
      where: { id: user.organizationId },
      data: { name },
    });
    return "Company name saved";
  });
}

export async function createTeamMember(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/team");
  await runAction(returnTo, async () => {
    const name = requiredText(formData, "name", "Name", 80);
    const email = emailFrom(formData);
    const password = passwordFrom(formData);
    const role = roleFrom(formData);
    const passwordHash = await bcrypt.hash(password, 10);
    try {
      await prisma.user.create({
        data: {
          organizationId: user.organizationId,
          name,
          email,
          passwordHash,
          role,
        },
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

export async function updateTeamRole(formData: FormData) {
  const actor = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/team");
  await runAction(returnTo, async () => {
    const userId = requiredText(formData, "userId", "Teammate", 80);
    const role = roleFrom(formData);
    if (userId === actor.userId) throw new AppError("Ask another admin to change your role");
    const member = await prisma.user.findFirst({
      where: { id: userId, organizationId: actor.organizationId },
    });
    if (!member) throw new AppError("That person is not in your company");
    if (member.role === "ADMIN" && role !== "ADMIN") {
      const admins = await prisma.user.count({
        where: { organizationId: actor.organizationId, role: "ADMIN", deactivated: false },
      });
      if (admins <= 1) throw new AppError("The company needs at least one admin");
    }
    if (member.role === "TECHNICIAN" && role !== "TECHNICIAN" && member.activeVehicleId) {
      const open = await openVehicleJob(actor.organizationId, member.activeVehicleId);
      if (open) throw new AppError("Finish the job on their car before changing this role");
    }
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: member.id },
        data: { role, ...(role === "TECHNICIAN" ? {} : { activeVehicleId: null }) },
      });
      if (role !== "TECHNICIAN") {
        await recordVehicleStay(tx, {
          organizationId: actor.organizationId,
          userId: member.id,
          userName: member.name,
          vehicleId: null,
        });
      }
    });
    return "Role saved. They will see it the next time they sign in.";
  });
}

export async function assignTeamVehicle(formData: FormData) {
  const actor = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/team");
  await runAction(returnTo, async () => {
    const userId = idFrom(formData, "userId", "Teammate");
    const vehicleId = String(formData.get("vehicleId") ?? "").trim();
    const member = await prisma.user.findFirst({
      where: { id: userId, organizationId: actor.organizationId },
    });
    if (!member || member.role === "SYSTEM") throw new AppError("That person is not in your company");
    if (member.role !== "TECHNICIAN") throw new AppError("Only a technician is assigned to a car");
    if (vehicleId) {
      const vehicle = await prisma.vehicle.findFirst({
        where: { id: vehicleId, organizationId: actor.organizationId },
      });
      if (!vehicle) throw new AppError("That vehicle is not in your company");
    }
    const open = await openVehicleJob(actor.organizationId, member.activeVehicleId);
    if (open && vehicleId !== member.activeVehicleId) {
      throw new AppError("Finish the job on their car before changing vehicles");
    }
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: member.id },
        data: { activeVehicleId: vehicleId || null },
      });
      await recordVehicleStay(tx, {
        organizationId: actor.organizationId,
        userId: member.id,
        userName: member.name,
        vehicleId: vehicleId || null,
      });
    });
    return vehicleId ? "Vehicle assigned" : "Vehicle cleared";
  });
}

export async function updateTeamNickname(formData: FormData) {
  const actor = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/team");
  await runAction(returnTo, async () => {
    const userId = idFrom(formData, "userId", "Teammate");
    const nickname = optionalText(formData, "nickname", 24);
    const member = await prisma.user.findFirst({
      where: { id: userId, organizationId: actor.organizationId },
    });
    if (!member || member.role === "SYSTEM") throw new AppError("That person is not in your company");
    await prisma.user.update({ where: { id: member.id }, data: { nickname } });
    return nickname ? `${member.name} is shown as ${nickname}` : `Nickname cleared for ${member.name}`;
  });
}

export async function resetTeamPassword(formData: FormData) {
  const actor = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/team");
  await runAction(returnTo, async () => {
    const userId = idFrom(formData, "userId", "Teammate");
    const next = passwordFrom(formData);
    const confirm = String(formData.get("confirmPassword") ?? "");
    if (next !== confirm) throw new AppError("New password does not match");
    const member = await prisma.user.findFirst({
      where: { id: userId, organizationId: actor.organizationId },
    });
    if (!member || member.role === "SYSTEM") throw new AppError("That person is not in your company");
    await prisma.user.update({
      where: { id: member.id },
      data: { passwordHash: await bcrypt.hash(next, 10) },
    });
    return `${member.name} can sign in with the new password`;
  });
}

export async function setTeamDeactivated(formData: FormData) {
  const actor = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/team");
  await runAction(returnTo, async () => {
    if (String(formData.get("confirm") ?? "") !== "yes") {
      throw new AppError("Confirm this change");
    }
    const userId = idFrom(formData, "userId", "Teammate");
    const deactivate = String(formData.get("deactivated") ?? "") === "yes";
    if (userId === actor.userId) throw new AppError("You cannot deactivate your own account");
    const member = await prisma.user.findFirst({
      where: { id: userId, organizationId: actor.organizationId },
    });
    if (!member || member.role === "SYSTEM") throw new AppError("That person is not in your company");
    if (deactivate && member.role === "ADMIN") {
      const admins = await prisma.user.count({
        where: { organizationId: actor.organizationId, role: "ADMIN", deactivated: false },
      });
      if (admins <= 1) throw new AppError("The company needs at least one admin");
    }
    await prisma.user.update({ where: { id: member.id }, data: { deactivated: deactivate } });
    return deactivate ? `${member.name} is deactivated` : `${member.name} can sign in again`;
  });
}

export async function deleteTeamMember(formData: FormData) {
  const actor = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/team");
  await runAction(returnTo, async () => {
    if (String(formData.get("confirm") ?? "") !== "yes") {
      throw new AppError("Confirm that this account should be deleted");
    }
    const userId = idFrom(formData, "userId", "Teammate");
    if (userId === actor.userId) throw new AppError("You cannot delete your own account");
    const member = await prisma.user.findFirst({
      where: { id: userId, organizationId: actor.organizationId },
    });
    if (!member || member.role === "SYSTEM") throw new AppError("That person is not in your company");
    if (member.role === "ADMIN" && !member.deactivated) {
      const admins = await prisma.user.count({
        where: { organizationId: actor.organizationId, role: "ADMIN", deactivated: false },
      });
      if (admins <= 1) throw new AppError("The company needs at least one admin");
    }
    await prisma.$transaction(async (tx) => {
      await recordVehicleStay(tx, {
        organizationId: actor.organizationId,
        userId: member.id,
        userName: member.name,
        vehicleId: null,
      });
      await tx.movement.updateMany({
        where: { organizationId: actor.organizationId, actorId: member.id },
        data: { actorId: null, actorName: member.name },
      });
      await tx.job.updateMany({
        where: { organizationId: actor.organizationId, assigneeId: member.id },
        data: { assigneeId: null },
      });
      await tx.vehicleStay.updateMany({
        where: { organizationId: actor.organizationId, userId: member.id },
        data: { userId: null },
      });
      await tx.user.delete({ where: { id: member.id } });
    });
    return `${member.name} deleted. Their past movements stay in history.`;
  });
}

export async function updateNickname(formData: FormData) {
  const user = await requireUser();
  const returnTo = returnPath(formData, "/settings");
  await runAction(returnTo, async () => {
    const nickname = optionalText(formData, "nickname", 24);
    await prisma.user.update({
      where: { id: user.userId },
      data: { nickname },
    });
    return nickname ? "Nickname saved" : "Nickname cleared";
  });
}

export async function changePassword(formData: FormData) {
  const user = await requireRole(["ADMIN", "TECHNICIAN", "NOC"]);
  const returnTo = returnPath(formData, "/settings");
  await runAction(returnTo, async () => {
    const current = String(formData.get("currentPassword") ?? "");
    const next = passwordFrom(formData);
    const confirm = String(formData.get("confirmPassword") ?? "");
    if (next !== confirm) throw new AppError("New password does not match");
    if (current === next) throw new AppError("Choose a different password");
    const record = await prisma.user.findFirst({
      where: { id: user.userId, organizationId: user.organizationId },
    });
    if (!record) throw new AppError("Account not found");
    const matches = await bcrypt.compare(current, record.passwordHash);
    if (!matches) throw new AppError("Current password is incorrect");
    await prisma.user.update({
      where: { id: record.id },
      data: { passwordHash: await bcrypt.hash(next, 10) },
    });
    return "Password changed";
  });
}
