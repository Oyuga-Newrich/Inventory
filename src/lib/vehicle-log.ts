import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { MOVEMENT_LABEL, actorLabel } from "@/lib/labels";
import { startOfWorkDay, workDayKey } from "@/lib/workday";

type Db = Prisma.TransactionClient | typeof prisma;

let releasedFor = "";

/** Close yesterday's checkouts at Nairobi midnight so every car is available, even if nobody signed out. */
export async function releaseVehiclesAtMidnight(now = new Date()) {
  const day = workDayKey(now);
  if (releasedFor === day) return;
  const start = startOfWorkDay(now);
  await prisma.$transaction(async (tx) => {
    await tx.vehicleStay.updateMany({
      where: { endedAt: null, startedAt: { lt: start } },
      data: { endedAt: start },
    });
    const open = await tx.vehicleStay.findMany({
      where: { endedAt: null },
      select: { userId: true, vehicleId: true },
    });
    const held = new Set(open.filter((stay) => stay.userId).map((stay) => `${stay.userId}:${stay.vehicleId}`));
    const users = await tx.user.findMany({
      where: { activeVehicleId: { not: null } },
      select: { id: true, activeVehicleId: true },
    });
    const release = users.filter((user) => !held.has(`${user.id}:${user.activeVehicleId}`)).map((user) => user.id);
    if (release.length > 0) {
      await tx.user.updateMany({ where: { id: { in: release } }, data: { activeVehicleId: null } });
    }
  });
  releasedFor = day;
}

export async function recordVehicleStay(
  db: Db,
  input: { organizationId: string; userId: string; userName: string; vehicleId: string | null },
) {
  const open = await db.vehicleStay.findFirst({
    where: { organizationId: input.organizationId, userId: input.userId, endedAt: null },
  });
  if (input.vehicleId && open?.vehicleId === input.vehicleId) return;
  const now = new Date();
  if (open) {
    await db.vehicleStay.update({ where: { id: open.id }, data: { endedAt: now } });
  }
  if (!input.vehicleId) return;
  await db.vehicleStay.create({
    data: {
      organizationId: input.organizationId,
      vehicleId: input.vehicleId,
      userId: input.userId,
      userName: input.userName,
    },
  });
}

export type VehicleLogAction = { id: string; at: string; text: string };

export type VehicleLogBlock = {
  id: string;
  name: string;
  startedAt: string;
  endedAt: string | null;
  inferred: boolean;
  actions: VehicleLogAction[];
};

export async function loadVehicleLogs(organizationId: string, vehicleIds: string[]) {
  const logs = new Map<string, VehicleLogBlock[]>();
  for (const id of vehicleIds) logs.set(id, []);
  if (vehicleIds.length === 0) return logs;

  const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * 120);
  const [stays, movements, equipment] = await Promise.all([
    prisma.vehicleStay.findMany({
      where: { organizationId, vehicleId: { in: vehicleIds } },
      orderBy: { startedAt: "desc" },
      take: 80,
    }),
    prisma.movement.findMany({
      where: {
        organizationId,
        createdAt: { gte: since },
        OR: [
          { fromHolderType: "VEHICLE", fromHolderId: { in: vehicleIds } },
          { toHolderType: "VEHICLE", toHolderId: { in: vehicleIds } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 400,
      include: {
        product: true,
        serial: true,
        actor: true,
        job: true,
        site: { include: { customer: true } },
        hotspot: true,
      },
    }),
    prisma.jobEquipment.findMany({
      where: { organizationId, serialUnitId: { not: null }, job: { vehicleId: { in: vehicleIds } } },
      include: { product: true, serial: true, job: true },
      take: 200,
    }),
  ]);

  const blocks = new Map<string, VehicleLogBlock>();
  for (const stay of stays) {
    const block: VehicleLogBlock = {
      id: stay.id,
      name: stay.userName,
      startedAt: stay.startedAt.toISOString(),
      endedAt: stay.endedAt?.toISOString() ?? null,
      inferred: false,
      actions: [],
    };
    blocks.set(stay.id, block);
    const list = logs.get(stay.vehicleId);
    if (list && list.length < 12) list.push(block);
  }

  function stayFor(vehicleId: string, actorId: string | null, actorName: string, at: Date) {
    return stays.find((stay) => {
      if (stay.vehicleId !== vehicleId) return false;
      const samePerson = (actorId && stay.userId === actorId) || stay.userName === actorName;
      if (!samePerson) return false;
      if (at < stay.startedAt) return false;
      if (stay.endedAt && at > stay.endedAt) return false;
      return true;
    });
  }

  function push(vehicleId: string, block: VehicleLogBlock, action: VehicleLogAction) {
    if (block.actions.length >= 24) return;
    block.actions.push(action);
    const list = logs.get(vehicleId);
    if (list && !list.includes(block) && list.length < 12) list.push(block);
  }

  for (const movement of movements) {
    const name = actorLabel(movement.actor, movement.actorName);
    const vehicles = vehicleIds.filter(
      (id) =>
        (movement.fromHolderType === "VEHICLE" && movement.fromHolderId === id) ||
        (movement.toHolderType === "VEHICLE" && movement.toHolderId === id),
    );
    for (const vehicleId of vehicles) {
      const stay = stayFor(vehicleId, movement.actorId, name, movement.createdAt);
      const block =
        (stay && blocks.get(stay.id)) ||
        inferredBlock(logs, blocks, vehicleId, name, movement.createdAt);
      if (!block) continue;
      if (block.inferred) widen(block, movement.createdAt);
      push(vehicleId, block, { id: `${movement.id}:${vehicleId}`, at: movement.createdAt.toISOString(), text: movementText(movement) });
    }
  }

  for (const item of equipment) {
    const vehicleId = item.job.vehicleId;
    if (!vehicleId || !logs.has(vehicleId) || !item.serial) continue;
    const at = item.job.updatedAt;
    const name = item.job.assigneeName || "Crew";
    const stay = stayFor(vehicleId, item.job.assigneeId, name, at);
    const block = (stay && blocks.get(stay.id)) || inferredBlock(logs, blocks, vehicleId, name, at);
    if (!block) continue;
    const already = block.actions.some((action) => action.text.includes(item.serial?.serialNumber ?? ""));
    if (already) continue;
    push(vehicleId, block, {
      id: item.id,
      at: at.toISOString(),
      text: `Assigned ${item.product.name} ${item.serial.serialNumber}${item.job.title ? ` · ${item.job.title}` : ""}`,
    });
  }

  for (const list of logs.values()) {
    for (const block of list) {
      block.actions.sort((a, b) => a.at.localeCompare(b.at));
    }
    list.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }
  return logs;
}

function widen(block: VehicleLogBlock, at: Date) {
  const iso = at.toISOString();
  if (iso < block.startedAt) block.startedAt = iso;
  if (!block.endedAt || iso > block.endedAt) block.endedAt = iso;
}

function inferredBlock(
  logs: Map<string, VehicleLogBlock[]>,
  blocks: Map<string, VehicleLogBlock>,
  vehicleId: string,
  name: string,
  at: Date,
) {
  const list = logs.get(vehicleId);
  if (!list) return null;
  const id = `day:${vehicleId}:${name}:${workDayKey(at)}`;
  const existing = blocks.get(id);
  if (existing) return existing;
  if (list.length >= 12) return null;
  const block: VehicleLogBlock = {
    id,
    name,
    startedAt: at.toISOString(),
    endedAt: at.toISOString(),
    inferred: true,
    actions: [],
  };
  blocks.set(id, block);
  list.push(block);
  return block;
}

function movementText(movement: {
  type: keyof typeof MOVEMENT_LABEL;
  quantity: number;
  note: string;
  product: { name: string; unit: string };
  serial: { serialNumber: string } | null;
  job: { title: string } | null;
  site: { name: string; customer: { name: string } } | null;
  hotspot: { name: string } | null;
}) {
  const item = movement.serial
    ? movement.serial.serialNumber
    : `${movement.quantity} ${movement.product.unit}`;
  const place = movement.site
    ? ` at ${movement.site.customer.name} — ${movement.site.name}`
    : movement.hotspot
      ? ` at ${movement.hotspot.name}`
      : "";
  const job = movement.job?.title ? ` · ${movement.job.title}` : "";
  const note = movement.note ? ` · ${movement.note}` : "";
  return `${MOVEMENT_LABEL[movement.type]} ${movement.product.name} ${item}${place}${job}${note}`;
}
