import { CrewJob } from "@/components/crew-job";
import { Flash } from "@/components/ui";
import { JobsBoard, type BoardJob } from "@/components/jobs-board";
import { prisma } from "@/lib/db";
import { dayFromKey, dayKeyFromDate, parseDayKey, shiftDayKey, todayKey, weekStartKey } from "@/lib/jobs";
import { requireUser } from "@/lib/session";

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; week?: string; day?: string; who?: string; view?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const organizationId = user.organizationId;
  if (user.role === "TECHNICIAN" && user.activeVehicleId) {
    const active = await prisma.job.findFirst({
      where: { organizationId, vehicleId: user.activeVehicleId, status: "ON_SITE" },
      include: {
        customer: true,
        site: true,
        hotspot: true,
        vehicle: true,
        equipment: { include: { product: true, serial: true }, orderBy: { id: "asc" } },
      },
    });
    if (active) {
      const [crew, serials, balances] = await Promise.all([
        prisma.user.findMany({
          where: { organizationId, activeVehicleId: user.activeVehicleId, role: "TECHNICIAN" },
          select: { name: true },
          orderBy: { name: "asc" },
        }),
        prisma.serialUnit.findMany({
          where: { organizationId, vehicleId: user.activeVehicleId, status: "ON_VEHICLE" },
          include: { product: true },
          orderBy: { serialNumber: "asc" },
        }),
        prisma.stockBalance.findMany({
          where: { organizationId, holderType: "VEHICLE", holderId: user.activeVehicleId, quantity: { gt: 0 } },
          include: { product: true },
          orderBy: { product: { name: "asc" } },
        }),
      ]);
      const usedSerials = new Set(active.equipment.map((item) => item.serialUnitId).filter((id): id is string => Boolean(id)));
      const usedQuantity = new Map<string, number>();
      for (const item of active.equipment) {
        if (!item.serialUnitId) usedQuantity.set(item.productId, (usedQuantity.get(item.productId) ?? 0) + item.quantity);
      }
      const options = [
        ...balances
          .filter((row) => row.product.tracking === "QUANTITY" && row.quantity - (usedQuantity.get(row.productId) ?? 0) > 0)
          .map((row) => ({
            value: `q:${row.productId}`,
            label: `${row.product.name} · ${row.quantity - (usedQuantity.get(row.productId) ?? 0)} on the car`,
            quantity: true,
          })),
        ...serials
          .filter((serial) => !usedSerials.has(serial.id))
          .map((serial) => ({
            value: `s:${serial.id}`,
            label: `${serial.product.name} · ${serial.serialNumber}`,
            quantity: false,
          })),
      ];
      return (
        <div>
          <Flash error={params.error} ok={params.ok} />
          <CrewJob
            job={{
              id: active.id,
              title: active.title,
              kind: active.kind,
              day: dayKeyFromDate(active.scheduledOn),
              startMinute: active.startMinute,
              customerName: active.customer?.name ?? "",
              customerPhone: active.customer?.phone ?? "",
              place: active.location || active.site?.name || active.hotspot?.name || "",
              note: active.note,
              vehicleLabel: active.vehicle ? `${active.vehicle.name} · ${active.vehicle.plate}` : "This car",
            }}
            crew={crew.map((person) => person.name)}
            options={options}
            equipment={active.equipment.map((item) => ({
              id: item.id,
              label: item.serial ? `${item.product.name} · ${item.serial.serialNumber}` : `${item.quantity} × ${item.product.name}`,
            }))}
          />
        </div>
      );
    }
  }
  const focus = parseDayKey(params.week || params.day);
  const week = weekStartKey(focus);
  const view = params.view === "list" ? "list" : "week";
  const end = shiftDayKey(week, view === "list" ? 13 : 6);

  const [customers, people, products, jobs, balances, serials] = await Promise.all([
    prisma.customer.findMany({
      where: { organizationId },
      select: { id: true, name: true, location: true, sites: { take: 1, select: { name: true, address: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.product.findMany({
      where: { organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.job.findMany({
      where: {
        organizationId,
        status: { not: "CANCELLED" },
        scheduledOn: { gte: dayFromKey(week), lte: dayFromKey(end) },
      },
      include: {
        customer: true,
        site: { include: { customer: true } },
        hotspot: true,
        assignee: true,
        items: { include: { product: true } },
      },
      orderBy: [{ scheduledOn: "asc" }, { startMinute: "asc" }, { createdAt: "asc" }],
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
  ]);

  const quantityOnHand = new Map(balances.map((row) => [row.productId, row._sum.quantity ?? 0]));
  const serialOnHand = new Map(serials.map((row) => [row.productId, row._count._all]));
  const who = people.some((person) => person.id === params.who) ? params.who! : "all";
  const boardJobs: BoardJob[] = jobs.map((job) => ({
    id: job.id,
    title: job.title,
    kind: job.kind,
    status: job.status,
    day: dayKeyFromDate(job.scheduledOn),
    startMinute: job.startMinute,
    customerId: job.customerId,
    customerName: job.customer?.name ?? job.site?.customer.name ?? "",
    customerPhone: job.customer?.phone || job.site?.customer.phone || "",
    location: job.location,
    place: job.location || job.site?.name || job.hotspot?.name || "",
    assigneeId: job.assigneeId,
    assigneeName: job.assignee?.name || job.assigneeName,
    vehicleId: job.vehicleId,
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
        jobs={boardJobs}
        week={week}
        view={view}
        who={who}
        today={todayKey()}
        canPlan={user.role === "ADMIN" || user.role === "STOREKEEPER"}
        userId={user.userId}
        customers={customers.map((customer) => ({
          id: customer.id,
          name: customer.name,
          location: customer.location || customer.sites[0]?.address || customer.sites[0]?.name || "",
        }))}
        people={people}
        products={products}
      />
    </div>
  );
}
