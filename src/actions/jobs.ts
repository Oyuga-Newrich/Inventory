"use server";

import { runAction } from "@/lib/action";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { idFrom, noteFrom, requiredText, returnPath, scheduleListQuery } from "@/lib/form";
import { dayKeyFromDate, kindFrom, minuteFrom, priorityFrom, scheduledOnFrom, statusFrom, weekStartKey } from "@/lib/jobs";
import { issueJobEquipment } from "@/lib/stock";
import { requireRole } from "@/lib/session";

const jobInclude = {
  site: { include: { customer: true } },
  hotspot: true,
  customer: true,
  assignee: true,
} as const;

export async function createJob(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/schedule");
  const scheduledOn = scheduledOnFrom(formData);
  const query = scheduleListQuery(formData);
  query.set("week", weekStartKey(dayKeyFromDate(scheduledOn)));
  await runAction(
    returnTo,
    async () => {
      const title = requiredText(formData, "title", "Title", 80);
      const kind = kindFrom(formData);
      const priority = priorityFrom(formData);
      const startMinute = minuteFrom(formData);
      const customerId = await customerInCompany(user.organizationId, formData);
      const location = requiredText(formData, "location", "Location", 120);
      const assignee = await assigneeInCompany(user.organizationId, optionalUserId(formData));
      const items = await itemsInCompany(user.organizationId, formData);
      await prisma.$transaction(async (tx) => {
        await tx.job.create({
          data: {
            organizationId: user.organizationId,
            title,
            kind,
            priority,
            scheduledOn,
            startMinute,
            location,
            customerId,
            assigneeId: assignee.id,
            assigneeName: assignee.name,
            items: { create: items.map((item) => ({ ...item, organizationId: user.organizationId })) },
          },
        });
        if (customerId) {
          await tx.customer.updateMany({
            where: { id: customerId, organizationId: user.organizationId, location: "" },
            data: { location },
          });
        }
      });
      return "Job scheduled";
    },
    query,
  );
}

export async function updateJob(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/schedule");
  const scheduledOn = scheduledOnFrom(formData);
  const query = scheduleListQuery(formData);
  query.set("week", weekStartKey(dayKeyFromDate(scheduledOn)));
  await runAction(
    returnTo,
    async () => {
      const job = await openJob(user.organizationId, idFrom(formData, "jobId", "Job"));
      if (job.status === "DONE" || job.status === "CANCELLED") throw new AppError("That job is already closed");
      const title = requiredText(formData, "title", "Title", 80);
      const kind = kindFrom(formData);
      const priority = priorityFrom(formData);
      const startMinute = minuteFrom(formData);
      const customerId = await customerInCompany(user.organizationId, formData);
      const location = requiredText(formData, "location", "Location", 120);
      const assignee = await assigneeInCompany(user.organizationId, optionalUserId(formData));
      const items = await itemsInCompany(user.organizationId, formData);
      const siteId = job.site && customerId && job.site.customerId === customerId ? job.siteId : null;
      await prisma.$transaction(async (tx) => {
        await tx.job.update({
          where: { id: job.id },
          data: {
            title,
            kind,
            priority,
            scheduledOn,
            startMinute,
            location,
            customerId,
            siteId,
            assigneeId: assignee.id,
            assigneeName: assignee.name,
          },
        });
        if (customerId) {
          await tx.customer.updateMany({
            where: { id: customerId, organizationId: user.organizationId, location: "" },
            data: { location },
          });
        }
        await tx.jobItem.deleteMany({ where: { jobId: job.id } });
        if (items.length > 0) {
          await tx.jobItem.createMany({
            data: items.map((item) => ({ ...item, organizationId: user.organizationId, jobId: job.id })),
          });
        }
      });
      return "Job updated";
    },
    query,
  );
}

export async function progressJob(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/schedule");
  const query = scheduleListQuery(formData);
  await runAction(
    returnTo,
    async () => {
      const job = await openJob(user.organizationId, idFrom(formData, "jobId", "Job"));
      if (job.status === "DONE" || job.status === "CANCELLED") {
        throw new AppError("That job is already closed");
      }
      const next = statusFrom(String(formData.get("status") ?? ""));
      const note = noteFrom(formData);
      if (user.role === "TECHNICIAN" && job.assigneeId && job.assigneeId !== user.userId) {
        throw new AppError("That job is assigned to someone else");
      }
      if (next === "NOTE") {
        if (!note) throw new AppError("Add a note");
        if (user.role === "TECHNICIAN" && job.status !== "SCHEDULED" && job.status !== "ON_SITE") {
          throw new AppError("That job is already closed");
        }
        await prisma.job.update({ where: { id: job.id }, data: { note } });
        return "Note saved";
      }
      if (next === "CANCELLED") {
        if (user.role === "TECHNICIAN") throw new AppError("You do not have access to cancel this job");
        if (String(formData.get("confirm") ?? "") !== "yes") throw new AppError("Confirm that this job should be cancelled");
      } else if (user.role === "TECHNICIAN" && next !== "ON_SITE" && next !== "DONE") {
        throw new AppError("Choose what happened on this job");
      }
      if (next === "ON_SITE" && job.status !== "SCHEDULED") {
        throw new AppError("That job is no longer scheduled");
      }
      if (next === "DONE" && job.status !== "SCHEDULED" && job.status !== "ON_SITE") {
        throw new AppError("That job is already closed");
      }
      await prisma.job.update({
        where: { id: job.id },
        data: { status: next, ...(note ? { note } : {}) },
      });
      if (next === "ON_SITE") return "Job started";
      if (next === "DONE") return "Job marked done";
      return "Job cancelled";
    },
    query,
  );
}

export async function completeJob(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/schedule");
  const query = scheduleListQuery(formData);
  await runAction(returnTo, async () => {
    const job = await prisma.job.findFirst({
      where: { id: idFrom(formData, "jobId", "Job"), organizationId: user.organizationId },
      include: { items: { include: { product: true } }, assignee: true },
    });
    if (!job) throw new AppError("That job is not in your company");
    if (job.status === "DONE" || job.status === "CANCELLED") throw new AppError("That job is already closed");
    if (job.status !== "ON_SITE") throw new AppError("Start the job before completing it");
    if (user.role === "TECHNICIAN" && job.assigneeId && job.assigneeId !== user.userId) {
      throw new AppError("That job is assigned to someone else");
    }
    const stock = await stockOnHand(
      user.organizationId,
      job.items.map((item) => ({ productId: item.productId, tracking: item.product.tracking })),
    );
    const missing = job.items.find((item) => item.quantity > (stock.get(item.productId) ?? 0));
    if (missing) throw new AppError(`Not enough stock for ${missing.product.name}. Receive more before completing.`);
    const serial = job.items.find((item) => item.product.tracking === "SERIAL");
    if (serial) throw new AppError(`${serial.product.name} is tracked by serial number. Issue it from the Issue page.`);
    if (job.items.length > 0) {
      const vehicleId = job.assignee?.activeVehicleId;
      if (!vehicleId) throw new AppError("The technician needs a vehicle before this stock can be issued");
      await issueJobEquipment({
        organizationId: user.organizationId,
        actorId: user.userId,
        actorName: user.name,
        jobId: job.id,
        vehicleId,
        lines: job.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
        note: job.title || "Issued for a job",
      });
    }
    await prisma.job.update({ where: { id: job.id }, data: { status: "DONE" } });
    return job.items.length > 0 ? "Stock issued and job completed" : "Job completed";
  }, query);
}

async function stockOnHand(organizationId: string, items: { productId: string; tracking: "SERIAL" | "QUANTITY" }[]) {
  const counts = new Map<string, number>();
  if (items.length === 0) return counts;
  const productIds = items.map((item) => item.productId);
  const [balances, serials] = await Promise.all([
    prisma.stockBalance.groupBy({
      by: ["productId"],
      where: { organizationId, holderType: "WAREHOUSE", productId: { in: productIds } },
      _sum: { quantity: true },
    }),
    prisma.serialUnit.groupBy({
      by: ["productId"],
      where: { organizationId, status: "IN_STOCK", productId: { in: productIds } },
      _count: { _all: true },
    }),
  ]);
  const quantity = new Map(balances.map((row) => [row.productId, row._sum.quantity ?? 0]));
  const serial = new Map(serials.map((row) => [row.productId, row._count._all]));
  for (const item of items) {
    counts.set(item.productId, item.tracking === "SERIAL" ? (serial.get(item.productId) ?? 0) : (quantity.get(item.productId) ?? 0));
  }
  return counts;
}

async function openJob(organizationId: string, jobId: string) {
  const job = await prisma.job.findFirst({ where: { id: jobId, organizationId }, include: jobInclude });
  if (!job) throw new AppError("That job is not in your company");
  return job;
}

function optionalUserId(formData: FormData) {
  const value = String(formData.get("assigneeId") ?? "").trim();
  return value || null;
}

async function assigneeInCompany(organizationId: string, assigneeId: string | null) {
  if (!assigneeId) return { id: null, name: "" };
  const person = await prisma.user.findFirst({ where: { id: assigneeId, organizationId } });
  if (!person) throw new AppError("That person is not in your company");
  return { id: person.id, name: person.name };
}

async function customerInCompany(organizationId: string, formData: FormData) {
  const customerId = String(formData.get("customerId") ?? "").trim();
  if (!customerId) return null;
  const customer = await prisma.customer.findFirst({ where: { id: customerId, organizationId } });
  if (!customer) throw new AppError("That customer is not in your company");
  return customer.id;
}

async function itemsInCompany(organizationId: string, formData: FormData) {
  const ids = formData.getAll("itemProductId").map((value) => String(value).trim());
  const quantities = formData.getAll("itemQuantity").map((value) => String(value).trim());
  const merged = new Map<string, number>();
  for (let index = 0; index < ids.length; index += 1) {
    if (!ids[index]) continue;
    const quantity = Number(quantities[index]);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) {
      throw new AppError("Enter a quantity for each item");
    }
    merged.set(ids[index], (merged.get(ids[index]) ?? 0) + quantity);
  }
  if (merged.size > 12) throw new AppError("Add up to 12 items");
  const items = [...merged].map(([productId, quantity]) => ({ productId, quantity }));
  if (items.length === 0) return items;
  const found = await prisma.product.findMany({
    where: { organizationId, id: { in: items.map((item) => item.productId) } },
    select: { id: true },
  });
  if (found.length !== items.length) throw new AppError("One of those products is not in your company");
  return items;
}
