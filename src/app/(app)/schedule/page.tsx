import { Flash } from "@/components/ui";
import { JobsBoard, type BoardJob } from "@/components/jobs-board";
import { TechnicianSchedule } from "@/components/technician-schedule";
import { prisma } from "@/lib/db";
import { dayFromKey, dayKeyFromDate, parseDayKey, shiftDayKey, todayKey, weekStartKey } from "@/lib/jobs";
import { placeLabel } from "@/lib/maps";
import { loadWorkPrices } from "@/lib/price-list";
import { chargePickFromQuery, toJobCharges } from "@/lib/prices";
import { requireUser } from "@/lib/session";

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; week?: string; day?: string; who?: string; view?: string; show?: string; job?: string; tab?: string; q?: string; charges?: string; area?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const organizationId = user.organizationId;
  if (user.role === "TECHNICIAN") {
    return <TechnicianSchedule user={user} error={params.error} ok={params.ok} jobId={params.job} tab={params.tab} />;
  }
  const focusedJob = params.job
    ? await prisma.job.findFirst({
        where: { id: params.job, organizationId },
        select: { scheduledOn: true },
      })
    : null;
  const focus = parseDayKey(params.week || params.day || (focusedJob ? dayKeyFromDate(focusedJob.scheduledOn) : undefined));
  const week = weekStartKey(focus);
  const view = params.view === "list" ? "list" : "week";
  const end = shiftDayKey(week, view === "list" ? 13 : 6);
  const q = (params.q ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80);
  const customerMatch = {
    OR: [{ name: { contains: q } }, { accountNumber: { contains: q } }, { phone: { contains: q } }],
  };

  const [customers, hotspots, people, jobs, balances, serials, warehouses, vehicles, holderBalances, holderSerials] = await Promise.all([
    prisma.customer.findMany({
      where: { organizationId },
      select: { id: true, name: true, accountNumber: true, location: true, sites: { take: 1, select: { name: true, address: true } } },
      orderBy: { accountNumber: "asc" },
    }),
    prisma.hotspot.findMany({
      where: { organizationId },
      select: { id: true, name: true, address: true, hostName: true, hostPhone: true },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.job.findMany({
      where: {
        organizationId,
        ...(q
          ? {
              OR: [
                { customer: customerMatch },
                { site: { customer: customerMatch } },
                { hotspot: { OR: [{ hostName: { contains: q } }, { name: { contains: q } }, { hostPhone: { contains: q } }] } },
              ],
            }
          : { scheduledOn: { gte: dayFromKey(week), lte: dayFromKey(end) } }),
      },
      include: {
        customer: true,
        site: { include: { customer: true } },
        hotspot: true,
        assignee: true,
        items: { include: { product: true } },
        charges: { orderBy: { id: "asc" } },
      },
      orderBy: [{ scheduledOn: q ? "desc" : "asc" }, { startMinute: "asc" }, { createdAt: "asc" }],
      ...(q ? { take: 200 } : {}),
    }),
    prisma.stockBalance.groupBy({
      by: ["productId"],
      where: { organizationId, holderType: "WAREHOUSE" },
      _sum: { quantity: true },
    }),
    prisma.serialUnit.groupBy({
      by: ["productId"],
      where: { organizationId, status: "IN_STOCK" },
      _count: { _all: true },
    }),
    prisma.warehouse.findMany({
      where: { organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.vehicle.findMany({
      where: { organizationId },
      select: { id: true, plate: true },
      orderBy: { plate: "asc" },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId, holderType: { in: ["WAREHOUSE", "VEHICLE"] }, quantity: { gt: 0 } },
      select: { productId: true, holderType: true, holderId: true, quantity: true },
    }),
    prisma.serialUnit.findMany({
      where: { organizationId, status: { in: ["IN_STOCK", "ON_VEHICLE"] } },
      select: { id: true, serialNumber: true, productId: true, warehouseId: true, vehicleId: true },
      orderBy: { serialNumber: "asc" },
    }),
  ]);

  const prices = await loadWorkPrices(organizationId);
  const quantityOnHand = new Map(balances.map((row) => [row.productId, row._sum.quantity ?? 0]));
  const serialOnHand = new Map(serials.map((row) => [row.productId, row._count._all]));
  const who = people.some((person) => person.id === params.who) ? params.who! : "all";
  const boardJobs: BoardJob[] = jobs.map((job) => ({
    id: job.id,
    title: job.title,
    kind: job.kind,
    priority: job.priority,
    status: job.status,
    day: dayKeyFromDate(job.scheduledOn),
    startMinute: job.startMinute,
    customerId: job.customerId,
    hotspotId: job.hotspotId,
    customerName: job.customer?.accountNumber ?? job.site?.customer.accountNumber ?? (job.hotspot ? job.hotspot.hostName || job.hotspot.name : ""),
    customerPhone: job.customer?.phone || job.site?.customer.phone || "",
    contactPhone: job.contactPhone,
    location: job.location,
    place: placeLabel(job.location) || job.site?.name || job.hotspot?.name || "",
    assigneeId: job.assigneeId,
    assigneeName: job.assignee?.name || job.assigneeName,
    vehicleId: job.vehicleId,
    invoiceAmount: job.invoiceAmount,
    note: job.note,
    charges: toJobCharges(job.charges),
    items: job.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.product.name,
      quantity: item.quantity,
      tracking: item.product.tracking,
      onHand: item.product.tracking === "SERIAL" ? (serialOnHand.get(item.productId) ?? 0) : (quantityOnHand.get(item.productId) ?? 0),
    })),
  }));

  return (
    <div>
      <Flash error={params.error} ok={params.ok} />
      <JobsBoard
        prices={prices}
        jobs={boardJobs}
        week={week}
        view={view}
        who={who}
        show={params.show ?? "all"}
        q={q}
        today={todayKey()}
        canPlan={user.role === "ADMIN" || user.role === "STOREKEEPER" || user.role === "NOC"}
        userId={user.userId}
        openJobId={params.job}
        customers={customers.map((customer) => ({
          id: customer.id,
          name: customer.name,
          accountNumber: customer.accountNumber,
          location: customer.location || customer.sites[0]?.address || customer.sites[0]?.name || "",
        }))}
        hosts={hotspots.map((hotspot) => ({
          id: hotspot.id,
          name: hotspot.name,
          hostName: hotspot.hostName,
          phone: hotspot.hostPhone,
          location: hotspot.address || hotspot.name,
        }))}
        people={people}
        startCharges={chargePickFromQuery(params.charges, params.area)}        sources={{ warehouses, vehicles, balances: holderBalances, serials: holderSerials }}
      />
    </div>
  );
}
