import Link from "next/link";
import { Card, Empty, Flash, PageHeader } from "@/components/ui";
import { prisma } from "@/lib/db";
import { dayFromKey, dayKeyFromDate, formatMinute, shiftDayKey, todayKey, weekStartKey } from "@/lib/jobs";
import { JOB_KIND_LABEL, JOB_STATUS_LABEL, MOVEMENT_LABEL, actorLabel, formatWhen } from "@/lib/labels";
import type { CurrentUser } from "@/lib/session";
import { requireUser } from "@/lib/session";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  if (user.role === "TECHNICIAN") {
    return <TechnicianDashboard user={user} error={params.error} ok={params.ok} />;
  }

  const organizationId = user.organizationId;
  const [products, serialGroups, balances, recent, schedule] = await Promise.all([
    prisma.product.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.serialUnit.groupBy({
      by: ["productId", "status"],
      where: { organizationId },
      _count: true,
    }),
    prisma.stockBalance.findMany({ where: { organizationId }, include: { product: true } }),
    prisma.movement.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { product: true, actor: true, serial: true },
    }),
    loadWeekJobs(organizationId),
  ]);

  const countStatus = (status: "IN_STOCK" | "ON_VEHICLE" | "TESTING" | "INSTALLED" | "HOTSPOT") =>
    serialGroups.filter((row) => row.status === status).reduce((sum, row) => sum + row._count, 0);

  const low = products.flatMap((product) => {
    const onHand =
      product.tracking === "SERIAL"
        ? serialGroups
            .filter((row) => row.productId === product.id && row.status === "IN_STOCK")
            .reduce((sum, row) => sum + row._count, 0)
        : balances
            .filter((balance) => balance.productId === product.id && balance.holderType === "WAREHOUSE")
            .reduce((sum, balance) => sum + balance.quantity, 0);
    if (onHand > product.reorderLevel) return [];
    return [{ id: product.id, sku: product.sku, name: product.name, onHand, reorderLevel: product.reorderLevel }];
  });

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Stock on hand, and the jobs from this week and the week before."
      />
      <Flash error={params.error} ok={params.ok} />
      <WeekJobs schedule={schedule} />
      {products.length === 0 ? (
        <Card title="Start this company">
          <ol className="grid gap-2 text-sm text-ink-soft">
            <li>1. Add products such as ONTs, routers, and drop cable.</li>
            <li>2. Receive them into the main warehouse.</li>
            <li>3. Add a vehicle, then issue the equipment onto it. Your name is stored on that movement.</li>
            <li>4. Record the install at a customer site. Add the customer first if they are not in the system yet.</li>
          </ol>
          {user.role === "ADMIN" ? (
            <Link href="/products" className="mt-4 inline-block text-sm font-medium text-pine">
              Add a product
            </Link>
          ) : null}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Stat label="In warehouse" value={countStatus("IN_STOCK")} />
          <Stat label="On vehicles" value={countStatus("ON_VEHICLE")} />
          <Stat label="Out for testing" value={countStatus("TESTING")} />
          <Stat label="Installed" value={countStatus("INSTALLED")} />
          <Stat label="At hotspots" value={countStatus("HOTSPOT")} />
          <Stat label="Low stock" value={low.length} />
        </div>
      )}

      {products.length > 0 ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Card title="Low stock">
            {low.length === 0 ? (
              <Empty>No products are at or below their reorder level.</Empty>
            ) : (
              <>
                <ul className="grid gap-3 text-sm md:hidden">
                  {low.map((item) => (
                    <li key={item.id} className="flex items-start justify-between gap-3 border-t border-line pt-3">
                      <div className="min-w-0">
                        <p className="font-medium">{item.name}</p>
                        {item.sku ? <p className="font-mono text-xs text-ink-soft">{item.sku}</p> : null}
                      </div>
                      <p className="shrink-0 text-right text-ink-soft">
                        {item.onHand} on hand
                        <span className="block">reorder {item.reorderLevel}</span>
                      </p>
                    </li>
                  ))}
                </ul>
                <table className="hidden w-full text-left text-sm md:table">
                  <thead className="text-xs uppercase tracking-wide text-ink-soft">
                    <tr>
                      <th className="py-2 font-medium">Product</th>
                      <th className="py-2 font-medium">On hand</th>
                      <th className="py-2 font-medium">Reorder</th>
                    </tr>
                  </thead>
                  <tbody>
                    {low.map((item) => (
                      <tr key={item.id} className="border-t border-line">
                        <td className="py-2">
                          {item.sku ? <span className="font-mono text-xs">{item.sku}</span> : null}
                          <span className="mt-0.5 block">{item.name}</span>
                        </td>
                        <td className="py-2">{item.onHand}</td>
                        <td className="py-2">{item.reorderLevel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </Card>
          <Card title="Recent movements">
            {recent.length === 0 ? (
              <Empty>No movements yet.</Empty>
            ) : (
              <ul className="grid gap-3 text-sm">
                {recent.map((movement) => (
                  <li key={movement.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                    <p>
                      <span className="font-medium">{MOVEMENT_LABEL[movement.type]}</span> {movement.product.name}
                      {movement.serial ? (
                        <span className="font-mono text-xs"> {movement.serial.serialNumber}</span>
                      ) : (
                        <span> · {movement.quantity}</span>
                      )}
                    </p>
                    <p className="text-xs text-ink-soft">
                      {formatWhen(movement.createdAt)} · {actorLabel(movement.actor, movement.actorName)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}

async function TechnicianDashboard({
  user,
  error,
  ok,
}: {
  user: CurrentUser;
  error?: string;
  ok?: string;
}) {
  const organizationId = user.organizationId;
  const vehicleId = user.activeVehicleId ?? "";
  const [usage, recent, carSerials, testingSerials, carBalances, productCount, schedule] = await Promise.all([
    prisma.movement.groupBy({
      by: ["productId"],
      where: { organizationId, actorId: user.userId, type: { in: ["INSTALL", "UPGRADE"] } },
      _sum: { quantity: true },
    }),
    prisma.movement.findMany({
      where: { organizationId, actorId: user.userId, type: { in: ["INSTALL", "UPGRADE"] } },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { product: true, serial: true, site: { include: { customer: true } }, hotspot: true },
    }),
    vehicleId
      ? prisma.serialUnit.findMany({
          where: { organizationId, status: "ON_VEHICLE", vehicleId },
          include: { product: true },
          orderBy: { serialNumber: "asc" },
        })
      : Promise.resolve([]),
    vehicleId
      ? prisma.serialUnit.findMany({
          where: { organizationId, status: "TESTING", vehicleId },
          include: { product: true },
          orderBy: { serialNumber: "asc" },
        })
      : Promise.resolve([]),
    vehicleId
      ? prisma.stockBalance.findMany({
          where: { organizationId, holderType: "VEHICLE", holderId: vehicleId, quantity: { gt: 0 } },
          include: { product: true },
        })
      : Promise.resolve([]),
    prisma.product.count({ where: { organizationId } }),
    loadWeekJobs(organizationId, user.userId),
  ]);

  const products = await prisma.product.findMany({
    where: { id: { in: usage.map((row) => row.productId) } },
  });
  const byId = new Map(products.map((product) => [product.id, product]));
  const rows = usage
    .map((row) => {
      const product = byId.get(row.productId);
      return {
        id: row.productId,
        sku: product?.sku ?? "",
        name: product?.name ?? "Removed product",
        used: row._sum.quantity ?? 0,
      };
    })
    .sort((a, b) => b.used - a.used || a.name.localeCompare(b.name));
  const available = new Map<string, { id: string; name: string; sku: string | null }>();
  for (const serial of carSerials) {
    available.set(serial.productId, { id: serial.product.id, name: serial.product.name, sku: serial.product.sku });
  }
  for (const balance of carBalances) {
    available.set(balance.productId, { id: balance.product.id, name: balance.product.name, sku: balance.product.sku });
  }
  const onCar = [...available.values()].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={
          user.activeVehicleLabel
            ? `You are in ${user.activeVehicleLabel}. These are the products available on that car, and the ones you install most often.`
            : "Choose your car to see the products available on it. Below that are the products you install most often."
        }
      />
      <Flash error={error} ok={ok} />
      <WeekJobs schedule={schedule} />
      {!user.activeVehicleId ? (
        <p className="mb-4 text-sm text-ink-soft">
          <Link href="/vehicles" className="font-medium text-pine">
            Choose the car you are in today
          </Link>{" "}
          to see what you are carrying.
        </p>
      ) : null}
      {productCount === 0 ? (
        <Card title="Nothing to install yet">
          <p className="text-sm text-ink-soft">No products have been added for this company yet.</p>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Available on your car">
              {onCar.length === 0 ? (
                <Empty>Nothing is available on your car.</Empty>
              ) : (
                <ul className="grid gap-3 text-sm">
                  {onCar.map((product) => (
                    <li key={product.id}>
                      <p className="font-medium">{product.name}</p>
                      {product.sku ? <p className="font-mono text-xs text-ink-soft">{product.sku}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Out for testing">
              {testingSerials.length === 0 ? (
                <Empty>Nothing on your car is out for testing.</Empty>
              ) : (
                <ul className="grid gap-3 text-sm">
                  {testingSerials.map((serial) => (
                    <li key={serial.id}>
                      <p className="font-medium">{serial.product.name}</p>
                      <p className="font-mono text-xs text-ink-soft">{serial.serialNumber}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="What you use most">
              {rows.length === 0 ? (
                <Empty>You have not recorded an install yet.</Empty>
              ) : (
                <ul className="grid gap-3 text-sm">
                  {rows.map((row) => (
                    <li key={row.id}>
                      <p className="font-medium">{row.name}</p>
                      {row.sku ? <p className="font-mono text-xs text-ink-soft">{row.sku}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Recent use">
              {recent.length === 0 ? (
                <Empty>No installs yet.</Empty>
              ) : (
                <ul className="grid gap-3 text-sm">
                  {recent.map((movement) => (
                    <li key={movement.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                      <p>
                        <span className="font-medium">{movement.product.name}</span>
                        {movement.serial ? (
                          <span className="font-mono text-xs"> {movement.serial.serialNumber}</span>
                        ) : null}
                      </p>
                      <p className="text-xs text-ink-soft">
                        {formatWhen(movement.createdAt)}
                        {movement.site
                          ? ` · ${movement.site.customer.name} — ${movement.site.name}`
                          : movement.hotspot
                            ? ` · ${movement.hotspot.name}`
                            : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

async function loadWeekJobs(organizationId: string, assigneeId?: string) {
  const today = todayKey();
  const start = shiftDayKey(weekStartKey(today), -7);
  const end = shiftDayKey(weekStartKey(today), 6);
  const jobs = await prisma.job.findMany({
    where: {
      organizationId,
      status: { not: "CANCELLED" },
      scheduledOn: { gte: dayFromKey(start), lte: dayFromKey(end) },
      ...(assigneeId ? { OR: [{ assigneeId: null }, { assigneeId }] } : {}),
    },
    include: {
      customer: { select: { name: true } },
      site: { select: { name: true } },
      hotspot: { select: { name: true } },
      assignee: { select: { name: true } },
      items: { select: { quantity: true, productId: true, product: { select: { tracking: true } } } },
    },
    orderBy: [{ scheduledOn: "asc" }, { startMinute: "asc" }, { createdAt: "asc" }],
  });

  const productIds = [...new Set(jobs.flatMap((job) => job.items.map((item) => item.productId)))];
  const quantityOnHand = new Map<string, number>();
  const serialOnHand = new Map<string, number>();
  if (productIds.length > 0) {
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
    for (const row of balances) quantityOnHand.set(row.productId, row._sum.quantity ?? 0);
    for (const row of serials) serialOnHand.set(row.productId, row._count._all);
  }

  const mapped = jobs.map((job) => ({
    id: job.id,
    title: job.title,
    kind: job.kind,
    status: job.status,
    day: dayKeyFromDate(job.scheduledOn),
    startMinute: job.startMinute,
    customerName: job.customer?.name ?? "",
    place: job.location || job.site?.name || job.hotspot?.name || "",
    assigneeName: job.assignee?.name || job.assigneeName,
    short: job.items.some((item) => {
      const onHand = item.product.tracking === "SERIAL" ? (serialOnHand.get(item.productId) ?? 0) : (quantityOnHand.get(item.productId) ?? 0);
      return item.quantity > onHand;
    }),
  }));

  return {
    today,
    earlierJobs: mapped.filter((job) => job.day < today),
    todayJobs: mapped.filter((job) => job.day === today),
    laterJobs: mapped.filter((job) => job.day > today),
  };
}

function WeekJobs({ schedule }: { schedule: Awaited<ReturnType<typeof loadWeekJobs>> }) {
  return (
    <section className="mb-6 overflow-hidden rounded-xl border border-line bg-card">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <h2 className="font-semibold">Jobs</h2>
        <Link href={`/schedule?week=${schedule.today}`} className="text-sm font-medium text-pine">
          Open week
        </Link>
      </div>
      <div className="grid border-t border-line lg:grid-cols-3">
        <JobColumn title="Earlier" empty="No earlier jobs." jobs={schedule.earlierJobs} showDay />
        <JobColumn title="Today" empty="Nothing scheduled today." jobs={schedule.todayJobs} showDay className="border-t border-line lg:border-t-0 lg:border-l" />
        <JobColumn title="Later this week" empty="Nothing else this week." jobs={schedule.laterJobs} showDay className="border-t border-line lg:border-t-0 lg:border-l" />
      </div>
    </section>
  );
}

function JobColumn({
  title,
  empty,
  jobs,
  showDay = false,
  className = "",
}: {
  title: string;
  empty: string;
  jobs: Awaited<ReturnType<typeof loadWeekJobs>>["todayJobs"];
  showDay?: boolean;
  className?: string;
}) {
  return (
    <div className={`px-4 py-3 ${className}`}>
      <h3 className="text-sm text-ink-soft">{title}</h3>
      {jobs.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">{empty}</p>
      ) : (
        <ul className="mt-2 grid gap-1">
          {jobs.map((job) => {
            const detail = [job.customerName || "No customer", job.place, job.assigneeName || "Unassigned"].filter(Boolean).join(" · ");
            return (
              <li key={job.id}>
                <Link href={`/schedule?week=${job.day}`} className="block rounded-md px-2 py-2 hover:bg-paper">
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {showDay ? `${weekdayLabel(job.day)} ` : ""}
                        {formatMinute(job.startMinute)} {job.title || JOB_KIND_LABEL[job.kind]}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-soft">
                        {JOB_KIND_LABEL[job.kind]} · {detail}
                      </span>
                    </span>
                    <JobStatus status={job.status} short={job.short} />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function JobStatus({ status, short }: { status: keyof typeof JOB_STATUS_LABEL; short: boolean }) {
  const shortOnStock = short && status !== "DONE" && status !== "CANCELLED";
  const label = shortOnStock ? "Short on stock" : JOB_STATUS_LABEL[status];
  const tone = shortOnStock ? "border-amber/40 text-amber" : status === "DONE" || status === "ON_SITE" ? "border-pine/40 text-pine" : "border-line text-ink-soft";
  return <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs ${tone}`}>{label}</span>;
}

function weekdayLabel(key: string) {
  const date = dayFromKey(key);
  const name = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(date);
  return `${name} ${date.getUTCDate()}`;
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-4">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}
