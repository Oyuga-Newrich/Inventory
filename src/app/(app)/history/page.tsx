import Link from "next/link";
import type { HolderType, MovementType } from "@prisma/client";
import { JobHistory, MovementHistory, type HistoryJobRow } from "@/components/history-board";
import { Card, Flash, PageHeader, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { dayFromKey, dayKeyFromDate, formatMinute, parseDayKey, shiftDayKey, todayKey } from "@/lib/jobs";
import { workDayKey } from "@/lib/workday";
import { JOB_KIND_LABEL, JOB_STATUS_LABEL, MOVEMENT_LABEL, actorLabel, assigneeLabel, formatWhen, holderName } from "@/lib/labels";
import { placeLabel } from "@/lib/maps";
import { requireUser } from "@/lib/session";

const FILTERS: { id: "ALL" | "JOBS" | MovementType; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "RECEIVE", label: "Receive" },
  { id: "ISSUE", label: "Dispatch" },
  { id: "JOBS", label: "Jobs" },
  { id: "USE", label: "Used up" },
  { id: "UPGRADE", label: "Upgrade" },
  { id: "TEST", label: "Testing" },
  { id: "RETRIEVE", label: "Retrieve" },
  { id: "RETURN", label: "Return" },
  { id: "TRANSFER", label: "Transfer" },
  { id: "ADJUST", label: "Adjust" },
  { id: "RETIRE", label: "Retire" },
  { id: "STOLEN", label: "Stolen" },
];

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; type?: string; day?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const selected = FILTERS.some((filter) => filter.id === params.type) ? params.type! : "ALL";
  const jobsMode = selected === "JOBS";
  const organizationId = user.organizationId;
  const today = todayKey();
  const day = params.day ? parseDayKey(params.day, "") : "";
  const range = day ? nairobiRange(day) : null;

  const [movements, jobs, warehouses, vehicles] = await Promise.all([
    jobsMode
      ? Promise.resolve([])
      : prisma.movement.findMany({
      where: {
        organizationId,
        ...(selected !== "ALL" ? { type: selected as MovementType } : {}),
        ...(range ? { createdAt: range } : {}),
        ...(user.role === "TECHNICIAN"
          ? {
              OR: [
                { fromHolderId: user.activeVehicleId ?? "" },
                { toHolderId: user.activeVehicleId ?? "" },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        product: true,
        serial: true,
        actor: true,
        site: { include: { customer: true } },
        hotspot: true,
      },
    }),
    jobsMode
      ? prisma.job.findMany({
          where: {
            organizationId,
            status: { in: ["DONE", "CANCELLED"] },
            ...(range ? { updatedAt: range } : {}),
            ...(user.role === "TECHNICIAN"
              ? { OR: [{ assigneeId: user.userId }, { vehicleId: user.activeVehicleId ?? "" }] }
              : {}),
          },
          orderBy: { updatedAt: "desc" },
          take: 200,
          include: {
            customer: true,
            assignee: true,
            site: { include: { customer: true } },
            items: { include: { product: true } },
          },
        })
      : Promise.resolve([]),
    prisma.warehouse.findMany({ where: { organizationId } }),
    prisma.vehicle.findMany({ where: { organizationId } }),
  ]);

  const warehouseNames = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse.name]));
  const vehicleNames = new Map(vehicles.map((vehicle) => [vehicle.id, `${vehicle.name} · ${vehicle.plate}`]));
  const batches = groupBatches(movements);

  return (
    <div>
      <PageHeader
        title="History"
        description={
          jobsMode
            ? "Closed jobs for this company, newest first."
            : user.role === "TECHNICIAN"
              ? user.activeVehicleLabel
                ? `Movements for ${user.activeVehicleLabel}. The By column is the person accountable for that movement.`
                : "Choose the car you are in to see its movements."
              : "Every stock change for this company. The By column is the person accountable for that movement."
        }
      />
      <Flash error={params.error} ok={params.ok} />
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {FILTERS.map((filter) => (
          <Link
            key={filter.id}
            href={historyHref(filter.id, day)}
            className={`shrink-0 rounded-full px-3 py-2 text-sm ${
              selected === filter.id ? "bg-pine text-white" : "border border-line bg-card text-ink"
            }`}
          >
            {filter.label}
          </Link>
        ))}
      </div>
      <form method="get" action="/history" className="mb-4 flex flex-wrap items-center gap-2">
        {selected !== "ALL" ? <input type="hidden" name="type" value={selected} /> : null}
        <label className="flex items-center gap-2 text-sm">
          <span className="font-medium">Date</span>
          <span className="w-40">
            <input type="date" name="day" defaultValue={day} max={today} className={inputClass} />
          </span>
        </label>
        <button type="submit" className="rounded-md bg-pine px-3 py-2 text-sm font-medium text-white">
          Show
        </button>
        {day ? (
          <Link href={historyHref(selected)} className="text-sm font-medium text-pine">
            All days
          </Link>
        ) : null}
      </form>
      <Card>
        {jobsMode ? (
          <JobHistory jobs={jobs.map((job) => toHistoryJob(job, today))} empty={day ? "Nothing recorded on this day." : undefined} />
        ) : (
          <MovementHistory
            batches={batches.map((batch) => toHistoryBatch(batch, warehouseNames, vehicleNames, today))}
            empty={day ? "Nothing recorded on this day." : undefined}
          />
        )}
      </Card>
    </div>
  );
}

const BATCH_MS = 15000;

type BatchMovement = {
  id: string;
  type: MovementType;
  quantity: number;
  note: string;
  createdAt: Date;
  productId: string;
  fromHolderType: HolderType | null;
  fromHolderId: string | null;
  toHolderType: HolderType | null;
  toHolderId: string | null;
  siteId: string | null;
  hotspotId: string | null;
  actorId: string | null;
  actorName: string;
  jobId: string | null;
  product: { name: string };
  serial: { serialNumber: string } | null;
  actor: { name: string } | null;
  site: { name: string; customer: { name: string } } | null;
  hotspot: { name: string } | null;
};

type BatchLine = { productId: string; name: string; quantity: number; serials: string[] };

function groupBatches(movements: BatchMovement[]) {
  const batches: {
    id: string;
    at: Date;
    type: MovementType;
    note: string;
    fromHolderType: HolderType | null;
    fromHolderId: string | null;
    toHolderType: HolderType | null;
    toHolderId: string | null;
    siteId: string | null;
    hotspotId: string | null;
    actorId: string | null;
    actorName: string;
    jobId: string | null;
    by: string;
    place: string;
    lines: BatchLine[];
  }[] = [];
  for (const movement of movements) {
    const last = batches.at(-1);
    const same =
      last &&
      last.type === movement.type &&
      last.actorId === movement.actorId &&
      last.actorName === movement.actorName &&
      last.fromHolderType === movement.fromHolderType &&
      last.fromHolderId === movement.fromHolderId &&
      last.toHolderType === movement.toHolderType &&
      last.toHolderId === movement.toHolderId &&
      last.siteId === movement.siteId &&
      last.hotspotId === movement.hotspotId &&
      last.jobId === movement.jobId &&
      last.note === movement.note &&
      Math.abs(last.at.getTime() - movement.createdAt.getTime()) <= BATCH_MS;
    const batch = same
      ? last
      : {
          id: movement.id,
          at: movement.createdAt,
          type: movement.type,
          note: movement.note,
          fromHolderType: movement.fromHolderType,
          fromHolderId: movement.fromHolderId,
          toHolderType: movement.toHolderType,
          toHolderId: movement.toHolderId,
          siteId: movement.siteId,
          hotspotId: movement.hotspotId,
          actorId: movement.actorId,
          actorName: movement.actorName,
          jobId: movement.jobId,
          by: actorLabel(movement.actor, movement.actorName),
          place: movement.site ? `${movement.site.customer.name} — ${movement.site.name}` : movement.hotspot?.name || "",
          lines: [],
        };
    if (!same) batches.push(batch);
    const line = batch.lines.find((item) => item.productId === movement.productId);
    if (line) {
      line.quantity += movement.quantity;
      if (movement.serial) line.serials.push(movement.serial.serialNumber);
    } else {
      batch.lines.push({
        productId: movement.productId,
        name: movement.product.name,
        quantity: movement.quantity,
        serials: movement.serial ? [movement.serial.serialNumber] : [],
      });
    }
  }
  return batches;
}

function historyHref(type: string, day = "") {
  const params = new URLSearchParams();
  if (type !== "ALL") params.set("type", type);
  if (day) params.set("day", day);
  const query = params.toString();
  return query ? `/history?${query}` : "/history";
}

function nairobiRange(day: string) {
  return { gte: new Date(`${day}T00:00:00+03:00`), lt: new Date(`${shiftDayKey(day, 1)}T00:00:00+03:00`) };
}

function dayTitle(key: string, today: string) {
  if (key === today) return "Today";
  if (key === shiftDayKey(today, -1)) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(dayFromKey(key));
}

function clock(date: Date) {
  return new Intl.DateTimeFormat("en", { timeStyle: "short", timeZone: "Africa/Nairobi" }).format(date);
}

function toHistoryBatch(
  batch: ReturnType<typeof groupBatches>[number],
  warehouses: Map<string, string>,
  vehicles: Map<string, string>,
  today: string,
) {
  const day = workDayKey(batch.at);
  return {
    id: batch.id,
    day,
    dayLabel: dayTitle(day, today),
    time: clock(batch.at),
    when: formatWhen(batch.at),
    type: MOVEMENT_LABEL[batch.type],
    item: batch.lines.map((line) => line.name).join(", "),
    qty: batch.lines.map((line) => String(line.quantity)).join(" · "),
    from: holderName(batch.fromHolderType, batch.fromHolderId, warehouses, vehicles),
    to: holderName(batch.toHolderType, batch.toHolderId, warehouses, vehicles),
    site: batch.place,
    by: batch.by,
    note: batch.note,
    lines: batch.lines.map((line) => ({
      id: line.productId,
      name: line.name,
      quantity: line.quantity,
      serials: line.serials,
    })),
  };
}

function toHistoryJob(job: {
  id: string;
  title: string;
  kind: keyof typeof JOB_KIND_LABEL;
  status: keyof typeof JOB_STATUS_LABEL;
  scheduledOn: Date;
  startMinute: number;
  note: string;
  location: string;
  contactPhone: string;
  actorName: string;
  assigneeName: string;
  assignee: { name: string } | null;
  customer: { accountNumber: string } | null;
  site: { name: string; customer: { accountNumber: string } } | null;
  items: { id: string; quantity: number; product: { name: string } }[];
  updatedAt: Date;
}, today: string): HistoryJobRow {
  const day = workDayKey(job.updatedAt);
  const account = job.customer?.accountNumber || job.site?.customer.accountNumber || "No customer";
  const place = placeLabel(job.location) || job.site?.name || "";
  const technician = job.assignee?.name || job.assigneeName || "Unassigned";
  const when = new Date(`${dayKeyFromDate(job.scheduledOn)}T12:00:00+03:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return {
    id: job.id,
    day,
    dayLabel: dayTitle(day, today),
    title: job.title || JOB_KIND_LABEL[job.kind],
    kind: JOB_KIND_LABEL[job.kind],
    when: `${when} · ${formatMinute(job.startMinute)}`,
    detailWhen: `${when} at ${formatMinute(job.startMinute)}`,
    account,
    customer: place ? `${account} · ${place}` : account,
    contact: job.contactPhone,
    technician,
    by: job.actorName || assigneeLabel(job.assignee, job.assigneeName),
    status: JOB_STATUS_LABEL[job.status],
    done: job.status === "DONE",
    cancelled: job.status === "CANCELLED",
    note: job.note,
    items: job.items.map((item) => ({ id: item.id, name: item.product.name, quantity: item.quantity })),
  };
}
