"use server";

import type { Prisma } from "@prisma/client";
import { runAction } from "@/lib/action";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { customerListQuery, hotspotListQuery, idFrom, noteFrom, optionalText, requiredText, returnPath, scheduleListQuery, serialIdsFrom } from "@/lib/form";
import { JOB_TITLE_MAX, dayFromKey, dayKeyFromDate, formatInvoiceAmount, isInvoiceJob, kindFrom, minuteFrom, priorityFrom, scheduledOnFrom, statusFrom, todayKey, weekStartKey } from "@/lib/jobs";
import { isMatchable } from "@/lib/maps";
import { openVehicleJob, sharesCrewJob } from "@/lib/crew";
import { jobChargesFrom, priceBreakdown } from "@/lib/price-list";
import { PRICE_LINES_MAX, PRICE_QUANTITY_MAX, chargeLines, chargesTotal, formatPrice } from "@/lib/prices";
import { consumeJobQuantity, releaseJobQuantities, restoreJobQuantity, useFromWarehouse, useUpStock } from "@/lib/stock";
import { notifyJobAssigned, notifyOfficeFromTechnician } from "@/lib/push";
import { requireRole, type CurrentUser } from "@/lib/session";

const jobInclude = {
  site: { include: { customer: true } },
  hotspot: true,
  customer: true,
  assignee: true,
} as const;

export async function createJob(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "NOC"]);
  const returnTo = returnPath(formData, "/schedule");
  const scheduledOn = scheduledOnFrom(formData);
  const query = returnTo === "/hotspots" ? hotspotListQuery(formData) : returnTo === "/customers" ? customerListQuery(formData) : scheduleListQuery(formData);
  if (returnTo !== "/hotspots" && returnTo !== "/customers") query.set("week", weekStartKey(dayKeyFromDate(scheduledOn)));
  await runAction(
    returnTo,
    async () => {
      const title = requiredText(formData, "title", "Title", JOB_TITLE_MAX);
      const kind = kindFrom(formData);
      const priority = priorityFrom(formData);
      const startMinute = minuteFrom(formData);
      const customerId = await customerInCompany(user.organizationId, formData);
      const hotspotId = customerId ? null : await hotspotInCompany(user.organizationId, formData);
      const location = requiredText(formData, "location", "Location", 300);
      const contactPhone = optionalText(formData, "contactPhone", 40);
      const assignee = await assigneeInCompany(user.organizationId, optionalUserId(formData));
      const charges = await jobChargesFrom(user.organizationId, formData);
      const job = await prisma.$transaction(async (tx) => {
        const created = await tx.job.create({
          data: {
            organizationId: user.organizationId,
            title,
            kind,
            priority,
            scheduledOn,
            startMinute,
            location,
            contactName: "",
            contactPhone,
            customerId,
            hotspotId,
            assigneeId: assignee.id,
            assigneeName: assignee.name,
            charges: { create: charges },
          },
        });
        if (customerId) await rememberPlace(tx, user.organizationId, customerId, location);
        return created;
      });
      await notifyJobAssigned({
        organizationId: user.organizationId,
        assigneeId: assignee.id,
        actorId: user.userId,
        jobId: job.id,
        title,
        location,
      }).catch(() => {});
      return "Job scheduled";
    },
    query,
  );
}

export async function addJobCharges(formData: FormData) {
  const user = await requireRole(["TECHNICIAN"]);
  const returnTo = returnPath(formData, "/schedule");
  await runAction(returnTo, async () => {
    const job = await crewJob(user, idFrom(formData, "jobId", "Job"));
    if (isInvoiceJob(job.title)) throw new AppError("The office handles an invoice");
    const adding = await jobChargesFrom(user.organizationId, formData);
    if (adding.length === 0) throw new AppError("Add a service charge");
    const existing = await prisma.jobCharge.findMany({ where: { jobId: job.id, organizationId: user.organizationId } });
    let created = 0;
    let total = chargesTotal(existing);
    for (const charge of adding) {
      const match = existing.find((row) => row.workPriceId === charge.workPriceId && row.area === charge.area);
      if (match) {
        if (match.quantity + charge.quantity > PRICE_QUANTITY_MAX) throw new AppError("That quantity is too large");
        total += match.price * charge.quantity;
      } else {
        created += 1;
        total += charge.price * charge.quantity;
      }
    }
    if (existing.length + created > PRICE_LINES_MAX) throw new AppError(`A job can list up to ${PRICE_LINES_MAX} service charges`);
    await prisma.$transaction(async (tx) => {
      for (const charge of adding) {
        const match = existing.find((row) => row.workPriceId === charge.workPriceId && row.area === charge.area);
        if (match) {
          match.quantity += charge.quantity;
          await tx.jobCharge.update({ where: { id: match.id }, data: { quantity: match.quantity } });
        } else {
          await tx.jobCharge.create({ data: { ...charge, jobId: job.id } });
        }
      }
    });
    const added = adding.map((charge) => `${charge.name} × ${charge.quantity}`).join(", ");
    await tellOffice(user, job, "Charges to invoice", `Added ${added}. Total ${formatPrice(total)}`);
    return "Charges sent to the office";
  }, scheduleListQuery(formData));
}

export async function createInvoiceFromCharges(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "NOC"]);
  const returnTo = returnPath(formData, "/schedule");
  const query = scheduleListQuery(formData);
  await runAction(returnTo, async () => {
    const job = await openJob(user.organizationId, idFrom(formData, "jobId", "Job"));
    if (isInvoiceJob(job.title)) throw new AppError("This is already an invoice");
    if (job.status === "CANCELLED") throw new AppError("That job was cancelled");
    const charges = await prisma.jobCharge.findMany({
      where: { jobId: job.id, organizationId: user.organizationId },
      orderBy: { id: "asc" },
    });
    if (charges.length === 0) throw new AppError("This job has no service charges");
    const source = job.title.trim() || "this job";
    const title = `Invoice · ${source}`.slice(0, JOB_TITLE_MAX + 20);
    const marker = `From “${source}”`;
    const amount = chargesTotal(charges);
    const listed = ["Work charged:", ...chargeLines(charges.map((charge) => ({ ...charge, area: charge.area === "away" ? "away" : "local" })))].join("\n");
    const open = await prisma.job.findFirst({
      where: {
        organizationId: user.organizationId,
        title,
        status: { in: ["SCHEDULED", "ON_SITE"] },
        customerId: job.customerId,
        hotspotId: job.hotspotId,
        siteId: job.siteId,
        note: { startsWith: marker },
      },
      orderBy: { createdAt: "desc" },
    });
    const note = [open ? `${marker}, updated by ${user.name}.` : `${marker}, created by ${user.name}.`, listed].filter(Boolean).join("\n");
    const saved = open
      ? await prisma.$transaction(async (tx) => {
          await tx.jobCharge.deleteMany({ where: { jobId: open.id } });
          await tx.jobCharge.createMany({ data: charges.map((charge) => ({ ...chargeCopy(charge), jobId: open.id })) });
          return tx.job.update({ where: { id: open.id }, data: { invoiceAmount: amount, note, priority: "HIGH" } });
        })
      : await prisma.job.create({
          data: {
            organizationId: user.organizationId,
            title,
            kind: "OTHER",
            priority: "HIGH",
            scheduledOn: dayFromKey(todayKey()),
            startMinute: job.startMinute,
            location: job.location,
            contactName: job.contactName,
            contactPhone: job.contactPhone,
            note,
            invoiceAmount: amount,
            customerId: job.customerId,
            siteId: job.siteId,
            hotspotId: job.hotspotId,
            charges: { create: charges.map((charge) => chargeCopy(charge)) },
          },
        });
    query.set("job", saved.id);
    query.set("week", weekStartKey(todayKey()));
    return open ? "Invoice updated" : "Invoice created";
  }, query);
}

export async function updateInvoiceAmount(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "NOC"]);
  const returnTo = returnPath(formData, "/schedule");
  await runAction(returnTo, async () => {
    const job = await openJob(user.organizationId, idFrom(formData, "jobId", "Job"));
    if (!isInvoiceJob(job.title)) throw new AppError("Only an invoice has an amount");
    if (job.status === "DONE" || job.status === "CANCELLED") throw new AppError("That invoice is already closed");
    const invoiceAmount = invoiceAmountFrom(formData);
    const breakdown = await priceBreakdown(user.organizationId, formData, invoiceAmount);
    const reason = optionalText(formData, "reason", 300);
    const before = formatInvoiceAmount(job.invoiceAmount) || "no amount";
    const change = `Amount changed from ${before} to ${formatInvoiceAmount(invoiceAmount)} by ${user.name}${reason ? `: ${reason}` : "."}`;
    const note = [job.note, change, breakdown].filter(Boolean).join("\n");
    await prisma.job.update({ where: { id: job.id }, data: { invoiceAmount, note } });
    return "Invoice amount updated";
  }, scheduleListQuery(formData));
}

export async function updateJob(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "NOC"]);
  const returnTo = returnPath(formData, "/schedule");
  const scheduledOn = scheduledOnFrom(formData);
  const query = scheduleListQuery(formData);
  query.set("week", weekStartKey(dayKeyFromDate(scheduledOn)));
  await runAction(
    returnTo,
    async () => {
      const job = await openJob(user.organizationId, idFrom(formData, "jobId", "Job"));
      if (job.status === "DONE" || job.status === "CANCELLED") throw new AppError("That job is already closed");
      const title = requiredText(formData, "title", "Title", JOB_TITLE_MAX);
      const kind = kindFrom(formData);
      const priority = priorityFrom(formData);
      const startMinute = minuteFrom(formData);
      const customerId = await customerInCompany(user.organizationId, formData);
      const hotspotId = customerId ? null : await hotspotInCompany(user.organizationId, formData);
      const location = requiredText(formData, "location", "Location", 300);
      const contactPhone = optionalText(formData, "contactPhone", 40);
      const assignee = await assigneeInCompany(user.organizationId, optionalUserId(formData));
      const charges = await jobChargesFrom(user.organizationId, formData);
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
            contactName: "",
            contactPhone,
            customerId,
            hotspotId,
            siteId,
            assigneeId: assignee.id,
            assigneeName: assignee.name,
          },
        });
        if (customerId) await rememberPlace(tx, user.organizationId, customerId, location);
        if (!isInvoiceJob(job.title)) {
          await tx.jobCharge.deleteMany({ where: { jobId: job.id, workPriceId: { not: null } } });
          if (charges.length > 0) {
            await tx.jobCharge.createMany({ data: charges.map((charge) => ({ ...charge, jobId: job.id })) });
          }
        }
      });
      if (assignee.id && assignee.id !== job.assigneeId) {
        await notifyJobAssigned({
          organizationId: user.organizationId,
          assigneeId: assignee.id,
          actorId: user.userId,
          jobId: job.id,
          title,
          location,
        }).catch(() => {});
      }
      return "Job updated";
    },
    query,
  );
}

export async function saveNavigationPlace(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "NOC", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/schedule");
  await runAction(returnTo, async () => {
    const job = await prisma.job.findFirst({
      where: { id: idFrom(formData, "jobId", "Job"), organizationId: user.organizationId },
    });
    if (!job) throw new AppError("That job is not in your company");
    const place = requiredText(formData, "pin", "Pin or place", 300);
    if (!isMatchable(place)) {
      throw new AppError("Paste a Maps pin or write a place with a road, landmark, or area");
    }
    if (job.customerId) {
      await prisma.customer.updateMany({
        where: { id: job.customerId, organizationId: user.organizationId },
        data: { pin: place },
      });
    } else if (job.hotspotId) {
      await prisma.hotspot.updateMany({
        where: { id: job.hotspotId, organizationId: user.organizationId },
        data: { address: place },
      });
    } else {
      await prisma.job.update({ where: { id: job.id }, data: { location: place } });
    }
    return "Navigation place saved";
  }, scheduleListQuery(formData));
}

async function rememberPlace(tx: Prisma.TransactionClient, organizationId: string, customerId: string, location: string) {
  if (isMatchable(location)) {
    await tx.customer.updateMany({
      where: { id: customerId, organizationId },
      data: { pin: location },
    });
    return;
  }
  await tx.customer.updateMany({
    where: { id: customerId, organizationId, location: "" },
    data: { location },
  });
}

export async function progressJob(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "NOC", "TECHNICIAN"]);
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
      const entered = noteFrom(formData);
      let note = entered;
      const onCrew = user.role === "TECHNICIAN" && Boolean(user.activeVehicleId) && job.vehicleId === user.activeVehicleId;
      if (user.role === "TECHNICIAN" && job.assigneeId && job.assigneeId !== user.userId && !(await sharesCrewJob(user, job))) {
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
        if (user.role === "TECHNICIAN" && !onCrew) throw new AppError("You do not have access to cancel this job");
        const reason = requiredText(formData, "reason", "Reason", 500);
        note = job.note ? `${job.note}\nCancelled: ${reason}` : `Cancelled: ${reason}`;
        await releaseJobQuantities({
          organizationId: user.organizationId,
          actorId: user.userId,
          actorName: user.name,
          jobId: job.id,
        });
      } else if (user.role === "TECHNICIAN" && next !== "ON_SITE" && next !== "DONE") {
        throw new AppError("Choose what happened on this job");
      }
      if (next === "ON_SITE" && isInvoiceJob(job.title)) {
        throw new AppError("The office completes an invoice");
      }
      if (next === "ON_SITE" && job.status !== "SCHEDULED") {
        throw new AppError("That job is no longer scheduled");
      }
      if (next === "DONE" && job.status !== "SCHEDULED" && job.status !== "ON_SITE") {
        throw new AppError("That job is already closed");
      }
      if (next === "ON_SITE" && user.role === "TECHNICIAN") {
        if (!user.activeVehicleId) throw new AppError("Choose the car you are in");
        const busy = await openVehicleJob(user.organizationId, user.activeVehicleId);
        if (busy) throw new AppError("Finish the job already on this car before starting another");
        await prisma.job.update({
          where: { id: job.id },
          data: {
            status: "ON_SITE",
            vehicleId: user.activeVehicleId,
            assigneeId: job.assigneeId ?? user.userId,
            assigneeName: job.assigneeName || user.name,
            actorName: user.name,
            ...(note ? { note } : {}),
          },
        });
        return "Job is on this car";
      }
      await prisma.job.update({
        where: { id: job.id },
        data: {
          status: next,
          ...(next === "ON_SITE" || next === "DONE" || next === "CANCELLED" ? { actorName: user.name } : {}),
          ...(note ? { note } : {}),
        },
      });
      if (next === "ON_SITE") return "Job started";
      if (next === "DONE") {
        await tellOffice(user, job, "Job completed");
        return "Job marked done";
      }
      if (next === "CANCELLED") {
        await tellOffice(user, job, "Job cancelled");
        return "Job cancelled";
      }
      return "Job updated";
    },
    query,
  );
}

export async function completeJob(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "NOC", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/schedule");
  const query = scheduleListQuery(formData);
  await runAction(returnTo, async () => {
    const job = await prisma.job.findFirst({
      where: { id: idFrom(formData, "jobId", "Job"), organizationId: user.organizationId },
      include: { items: { include: { product: true } }, assignee: true },
    });
    if (!job) throw new AppError("That job is not in your company");
    if (job.status === "DONE" || job.status === "CANCELLED") throw new AppError("That job is already closed");
    if (isInvoiceJob(job.title)) {
      if (user.role === "TECHNICIAN") throw new AppError("The office completes an invoice");
      await prisma.job.update({ where: { id: job.id }, data: { status: "DONE", actorName: user.name } });
      return "Invoice completed";
    }
    if (job.status !== "ON_SITE") throw new AppError("Start the job before completing it");
    if (user.role === "TECHNICIAN" && job.vehicleId !== user.activeVehicleId) {
      throw new AppError("That job is on another car");
    }
    if (job.vehicleId || job.items.length === 0) {
      await prisma.job.update({ where: { id: job.id }, data: { status: "DONE", actorName: user.name } });
      await tellOffice(user, job, "Job completed");
      return "Job completed";
    }
    await useJobEquipment(user, job, formData);
    await prisma.job.update({ where: { id: job.id }, data: { status: "DONE", actorName: user.name } });
    await tellOffice(user, job, "Job completed");
    return "Job completed";
  }, query);
}

export async function saveJobNote(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "NOC", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/schedule");
  await runAction(returnTo, async () => {
    const job = await crewJob(user, idFrom(formData, "jobId", "Job"));
    await prisma.job.update({ where: { id: job.id }, data: { note: noteFrom(formData) } });
    return "Note saved";
  }, scheduleListQuery(formData));
}

export async function rescheduleJob(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "NOC", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/schedule");
  const scheduledOn = scheduledOnFrom(formData);
  const query = scheduleListQuery(formData);
  query.delete("show");
  if (returnTo === "/schedule") query.set("week", weekStartKey(dayKeyFromDate(scheduledOn)));
  await runAction(returnTo, async () => {
    const job = await prisma.job.findFirst({
      where: { id: idFrom(formData, "jobId", "Job"), organizationId: user.organizationId },
    });
    if (!job) throw new AppError("That job is not in your company");
    if (user.role === "TECHNICIAN") {
      const onCrew = Boolean(user.activeVehicleId) && job.vehicleId === user.activeVehicleId;
      const assignedHere = !job.assigneeId || job.assigneeId === user.userId;
      if (!onCrew && !assignedHere && !(await sharesCrewJob(user, job))) throw new AppError("That job is assigned to someone else");
      if (job.status === "ON_SITE" && !onCrew) throw new AppError("That job is on another car");
    }
    const startMinute = minuteFrom(formData);
    const reason = requiredText(formData, "reason", "Reason", 500);
    const line = `Rescheduled: ${reason}`;
    const note = job.note ? `${job.note}\n${line}` : line;
    if (job.status === "SCHEDULED" || job.status === "ON_SITE") {
      await releaseJobQuantities({
        organizationId: user.organizationId,
        actorId: user.userId,
        actorName: user.name,
        jobId: job.id,
      });
    }
    await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "SCHEDULED",
        vehicleId: null,
        scheduledOn,
        startMinute,
        note,
      },
    });
    const closed = job.status === "DONE" || job.status === "CANCELLED";
    await tellOffice(user, job, closed ? "Job booked again" : "Job rescheduled");
    return closed ? "Job booked again" : "Job rescheduled";
  }, query);
}

export async function assignJobEquipment(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/schedule");
  await runAction(returnTo, async () => {
    const job = await crewJob(user, idFrom(formData, "jobId", "Job"));
    if (!job.vehicleId) throw new AppError("Start the job on a car before assigning equipment");
    const stock = String(formData.get("stock") ?? "");
    if (stock.startsWith("s:")) {
      const serialId = stock.slice(2);
      const serial = await prisma.serialUnit.findFirst({
        where: { id: serialId, organizationId: user.organizationId, vehicleId: job.vehicleId, status: "ON_VEHICLE" },
        include: { product: true },
      });
      if (!serial) throw new AppError("That unit is not on this car");
      const taken = await prisma.jobEquipment.findFirst({ where: { jobId: job.id, serialUnitId: serial.id } });
      if (taken) throw new AppError("That unit is already on this job");
      await prisma.jobEquipment.create({
        data: {
          organizationId: user.organizationId,
          jobId: job.id,
          productId: serial.productId,
          serialUnitId: serial.id,
          quantity: 1,
        },
      });
      return `${serial.product.name} assigned`;
    }
    if (!stock.startsWith("q:")) throw new AppError("Choose equipment from the car");
    const productId = stock.slice(2);
    const quantity = Number(String(formData.get("quantity") ?? ""));
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) throw new AppError("Enter a quantity");
    const balance = await prisma.stockBalance.findFirst({
      where: { organizationId: user.organizationId, productId, holderType: "VEHICLE", holderId: job.vehicleId },
      include: { product: true },
    });
    if (!balance || balance.product.tracking !== "QUANTITY") throw new AppError("That product is not on this car");
    await consumeJobQuantity({
      organizationId: user.organizationId,
      actorId: user.userId,
      actorName: user.name,
      jobId: job.id,
      vehicleId: job.vehicleId,
      productId,
      quantity,
    });
    return `${balance.product.name} used up`;
  }, scheduleListQuery(formData));
}

export async function removeJobEquipment(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/schedule");
  await runAction(returnTo, async () => {
    const job = await crewJob(user, idFrom(formData, "jobId", "Job"));
    const equipmentId = idFrom(formData, "equipmentId", "Equipment");
    const equipment = await prisma.jobEquipment.findFirst({
      where: { id: equipmentId, jobId: job.id, organizationId: user.organizationId },
    });
    if (!equipment) throw new AppError("That equipment is not on this job");
    const name = await restoreJobQuantity({
      organizationId: user.organizationId,
      actorId: user.userId,
      actorName: user.name,
      equipmentId,
    });
    return equipment.serialUnitId ? `${name} removed` : `${name} put back on the car`;
  }, scheduleListQuery(formData));
}

async function crewJob(user: CurrentUser, jobId: string) {
  const job = await prisma.job.findFirst({ where: { id: jobId, organizationId: user.organizationId } });
  if (!job) throw new AppError("That job is not in your company");
  if (job.status !== "ON_SITE") throw new AppError("That job is not in progress");
  if (user.role === "TECHNICIAN" && job.vehicleId !== user.activeVehicleId) {
    throw new AppError("That job is on another car");
  }
  return job;
}

async function useJobEquipment(
  user: { organizationId: string; userId: string; name: string },
  job: { id: string; title: string; items: { productId: string; quantity: number; product: { name: string; tracking: "SERIAL" | "QUANTITY" } }[] },
  formData: FormData,
) {
  const source = String(formData.get("source") ?? "");
  if (source !== "warehouse" && source !== "vehicle") {
    throw new AppError("Choose whether the equipment came from the store or a vehicle");
  }
  const holderId = idFrom(formData, "holderId", source === "warehouse" ? "Store" : "Vehicle");
  const serialIds = serialIdsFrom(formData);
  const units = serialIds.length
    ? await prisma.serialUnit.findMany({
        where: { id: { in: serialIds }, organizationId: user.organizationId },
        select: { id: true, productId: true },
      })
    : [];
  if (units.length !== serialIds.length) throw new AppError("One of those serial numbers is not in your company");
  const needed = new Map<string, { name: string; tracking: "SERIAL" | "QUANTITY"; quantity: number }>();
  for (const item of job.items) {
    const row = needed.get(item.productId) ?? { name: item.product.name, tracking: item.product.tracking, quantity: 0 };
    row.quantity += item.quantity;
    needed.set(item.productId, row);
  }
  for (const [productId, row] of needed) {
    if (row.tracking !== "SERIAL") continue;
    const picked = units.filter((unit) => unit.productId === productId).length;
    if (picked !== row.quantity) {
      throw new AppError(row.quantity === 1 ? `Choose the serial number for ${row.name}` : `Choose ${row.quantity} serial numbers for ${row.name}`);
    }
  }
  if (units.some((unit) => needed.get(unit.productId)?.tracking !== "SERIAL")) {
    throw new AppError("One of those serial numbers is not on this job");
  }
  const quantities = [...needed.entries()]
    .filter(([, row]) => row.tracking === "QUANTITY")
    .map(([productId, row]) => ({ productId, quantity: row.quantity }));
  const note = job.title.trim() || "Used on a job";
  const taken = {
    organizationId: user.organizationId,
    actorId: user.userId,
    actorName: user.name,
    serialIds,
    quantities,
    note,
    jobId: job.id,
  };
  if (source === "warehouse") await useFromWarehouse({ ...taken, warehouseId: holderId });
  else await useUpStock({ ...taken, vehicleId: holderId });
}

async function openJob(organizationId: string, jobId: string) {
  const job = await prisma.job.findFirst({ where: { id: jobId, organizationId }, include: jobInclude });
  if (!job) throw new AppError("That job is not in your company");
  return job;
}

async function tellOffice(
  user: CurrentUser,
  job: { id: string; title: string; location: string },
  heading: string,
  detail = "",
) {
  if (user.role !== "TECHNICIAN") return;
  await notifyOfficeFromTechnician({
    organizationId: user.organizationId,
    actorId: user.userId,
    actorName: user.name,
    actorNickname: user.nickname,
    jobId: job.id,
    title: job.title,
    location: job.location,
    heading,
    detail,
  }).catch(() => {});
}

function invoiceAmountFrom(formData: FormData) {
  const raw = String(formData.get("invoiceAmount") ?? "").trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) throw new AppError("Enter the amount to invoice in shillings");
  const cents = Math.round(Number(raw) * 100);
  if (cents < 100 || cents > 10_000_000_00) throw new AppError("Enter the amount to invoice in shillings");
  return cents;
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

async function hotspotInCompany(organizationId: string, formData: FormData) {
  const hotspotId = String(formData.get("hotspotId") ?? "").trim();
  if (!hotspotId) return null;
  const hotspot = await prisma.hotspot.findFirst({ where: { id: hotspotId, organizationId } });
  if (!hotspot) throw new AppError("That hotspot is not in your company");
  return hotspot.id;
}

function chargeCopy(
  charge: { organizationId: string; workPriceId: string | null; name: string; unit: string; price: number; quantity: number; area: string },
  jobId?: string,
) {
  return {
    organizationId: charge.organizationId,
    ...(jobId ? { jobId } : {}),
    workPriceId: charge.workPriceId,
    name: charge.name,
    unit: charge.unit,
    price: charge.price,
    quantity: charge.quantity,
    area: charge.area,
  };
}
