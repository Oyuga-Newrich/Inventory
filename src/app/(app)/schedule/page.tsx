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
    location: job.location,
    place: job.location || job.site?.name || job.hotspot?.name || "",
    assigneeId: job.assigneeId,
    assigneeName: job.assignee?.name || job.assigneeName,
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
