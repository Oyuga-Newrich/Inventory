import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Flash } from "@/components/ui";
import { prisma } from "@/lib/db";
import { JOB_KIND_LABEL, JOB_STATUS_LABEL, MOVEMENT_LABEL, actorLabel, assigneeLabel, formatWhen } from "@/lib/labels";
import { requireUser } from "@/lib/session";

const HISTORY_LIMIT = 40;

type StayWindow = { vehicleId: string; startedAt: Date; endedAt: Date | null };

function crewWindows(stays: StayWindow[]): Prisma.MovementWhereInput[] {
  return stays.map((stay) => ({
    AND: [
      {
        createdAt: stay.endedAt ? { gte: stay.startedAt, lte: stay.endedAt } : { gte: stay.startedAt },
      },
      {
        OR: [
          { fromHolderType: "VEHICLE", fromHolderId: stay.vehicleId },
          { toHolderType: "VEHICLE", toHolderId: stay.vehicleId },
        ],
      },
    ],
  }));
}

export function jobWindows(stays: StayWindow[]): Prisma.JobWhereInput[] {
  return stays.map((stay) => ({
    vehicleId: stay.vehicleId,
    updatedAt: stay.endedAt ? { gte: stay.startedAt, lte: stay.endedAt } : { gte: stay.startedAt },
  }));
}

function covers(stay: StayWindow, at: Date) {
  if (at < stay.startedAt) return false;
  if (stay.endedAt && at > stay.endedAt) return false;
  return true;
}

function overlaps(left: StayWindow, right: StayWindow) {
  const leftEnd = left.endedAt?.getTime() ?? Number.POSITIVE_INFINITY;
  const rightEnd = right.endedAt?.getTime() ?? Number.POSITIVE_INFINITY;
  return left.startedAt.getTime() <= rightEnd && right.startedAt.getTime() <= leftEnd;
}

export async function TechnicianInstalls({ error, ok }: { error?: string; ok?: string }) {
  const user = await requireUser();
  const organizationId = user.organizationId;
  const stays = await prisma.vehicleStay.findMany({
    where: { organizationId, userId: user.userId },
    orderBy: { startedAt: "desc" },
    take: HISTORY_LIMIT,
    include: { vehicle: true },
  });
  const vehicleIds = [...new Set(stays.map((stay) => stay.vehicleId))];
  const [jobs, crewStays] = await Promise.all([
    prisma.job.findMany({
      where: {
        organizationId,
        status: { in: ["DONE", "CANCELLED"] },
        OR: [
          { assigneeId: user.userId },
          { movements: { some: { actorId: user.userId } } },
          ...jobWindows(stays),
        ],
      },
      orderBy: { updatedAt: "desc" },
      take: HISTORY_LIMIT,
      include: { customer: true, site: true, hotspot: true, vehicle: true, assignee: { select: { name: true } } },
    }),
    vehicleIds.length === 0
      ? Promise.resolve([])
      : prisma.vehicleStay.findMany({
          where: {
            organizationId,
            OR: stays.map((stay) => ({
              vehicleId: stay.vehicleId,
              startedAt: { lte: stay.endedAt ?? new Date() },
              OR: [{ endedAt: null }, { endedAt: { gte: stay.startedAt } }],
            })),
          },
          select: { vehicleId: true, userId: true, userName: true, startedAt: true, endedAt: true },
        }),
  ]);
  const movements = await prisma.movement.findMany({
    where: {
      organizationId,
      type: { in: ["INSTALL", "USE", "RETURN", "ISSUE"] },
      OR: [{ actorId: user.userId }, ...crewWindows(stays)],
    },
    orderBy: { createdAt: "desc" },
    take: HISTORY_LIMIT,
    include: {
      product: true,
      serial: true,
      actor: { select: { name: true } },
      site: { include: { customer: true } },
      hotspot: true,
    },
  });
  const plates = new Map(stays.map((stay) => [stay.vehicleId, stay.vehicle.plate]));

  function crewNames(stay: StayWindow) {
    const names = new Set<string>();
    for (const other of crewStays) {
      if (other.userId === user.userId || other.vehicleId !== stay.vehicleId || !other.userName) continue;
      if (!overlaps(stay, other)) continue;
      names.add(other.userName);
    }
    return [...names].sort((left, right) => left.localeCompare(right));
  }

  return (
    <div>
      <Flash error={error} ok={ok} />
      <h1 className="text-2xl font-semibold tracking-tight">History</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Jobs and equipment from while you were on the crew, and who was on the car with you.
      </p>

      <section className="mt-5">
        <h2 className="text-sm font-semibold">Jobs</h2>
        {jobs.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">No finished or cancelled jobs from your crews yet.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {jobs.map((job) => {
              const place = job.location || job.site?.name || job.hotspot?.name || "";
              const mine = stays.find((stay) => stay.vehicleId === job.vehicleId && covers(stay, job.updatedAt));
              const withCrew = mine ? crewNames(mine) : [];
              const who = job.actorName || assigneeLabel(job.assignee, job.assigneeName);
              const closedBy = who && who !== user.name ? who : "";
              return (
                <li key={job.id}>
                  <Link href={`/schedule?job=${job.id}`} className="block rounded-xl border border-line bg-card p-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium">{job.title || JOB_KIND_LABEL[job.kind]}</p>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${job.status === "DONE" ? "bg-pine/15 text-pine" : "bg-danger/15 text-danger"}`}>
                        {JOB_STATUS_LABEL[job.status]}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">
                      {JOB_KIND_LABEL[job.kind]}
                      {job.customer ? ` · ${job.customer.name}` : ""}
                      {place ? ` · ${place}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-ink-soft">
                      {formatWhen(job.updatedAt)}
                      {job.vehicle ? ` · ${job.vehicle.plate}` : ""}
                      {closedBy ? ` · Closed by ${closedBy}` : ""}
                    </p>
                    {withCrew.length > 0 ? <p className="mt-1 text-sm text-ink-soft">With {withCrew.join(", ")}</p> : null}
                    {job.note ? <p className="mt-2 whitespace-pre-wrap text-sm">{job.note}</p> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-sm font-semibold">Equipment</h2>
        {movements.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Nothing recorded yet.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {movements.map((movement) => {
              const where = movement.site
                ? `${movement.site.customer.name} — ${movement.site.name}`
                : movement.hotspot
                  ? movement.hotspot.name
                  : "";
              const vehicleId =
                movement.toHolderType === "VEHICLE"
                  ? movement.toHolderId
                  : movement.fromHolderType === "VEHICLE"
                    ? movement.fromHolderId
                    : null;
              const plate = vehicleId ? plates.get(vehicleId) : "";
              const recorder =
                movement.actorId === user.userId ? "" : actorLabel(movement.actor, movement.actorName);
              return (
                <li key={movement.id} className="rounded-xl border border-line bg-card p-4 text-sm">
                  <p className="font-medium">
                    {MOVEMENT_LABEL[movement.type]} · {movement.product.name}
                    {movement.serial ? <span className="font-mono text-xs"> {movement.serial.serialNumber}</span> : ` · ${movement.quantity} ${movement.product.unit}`}
                  </p>
                  <p className="mt-1 text-ink-soft">
                    {formatWhen(movement.createdAt)}
                    {plate ? ` · ${plate}` : ""}
                    {where ? ` · ${where}` : ""}
                    {recorder ? ` · Recorded by ${recorder}` : ""}
                  </p>
                  {movement.note ? <p className="mt-1">{movement.note}</p> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-sm font-semibold">Cars</h2>
        {stays.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">No car check-outs yet.</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {stays.map((stay) => {
              const withCrew = crewNames(stay);
              return (
                <li key={stay.id} className="rounded-xl border border-line bg-card p-4 text-sm">
                  <p className="font-medium">
                    {stay.vehicle.name} · {stay.vehicle.plate}
                  </p>
                  <p className="mt-1 text-ink-soft">
                    {stay.endedAt ? `${formatWhen(stay.startedAt)} – ${formatWhen(stay.endedAt)}` : `Since ${formatWhen(stay.startedAt)}`}
                  </p>
                  {withCrew.length > 0 ? <p className="mt-1 text-ink-soft">With {withCrew.join(", ")}</p> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
