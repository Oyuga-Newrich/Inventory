import Link from "next/link";
import { endDay } from "@/actions/catalog";
import { WeekJobs, type DashboardJob } from "@/components/dashboard-jobs";
import { jobWindows } from "@/components/technician-installs";
import { SubmitButton } from "@/components/submit-button";
import { Card, Empty, Flash, PageHeader } from "@/components/ui";
import { prisma } from "@/lib/db";
import { TechnicianDay, type DayTask } from "@/components/technician-day";
import { dayFromKey, dayKeyFromDate, formatMinute, shiftDayKey, todayKey, weekStartKey } from "@/lib/jobs";
import { mapsHref, navigationPlace, placeLabel } from "@/lib/maps";
import { displayNickname } from "@/lib/names";
import { JOB_KIND_LABEL, JOB_PRIORITY_RANK, MOVEMENT_LABEL, actorLabel, formatWhen } from "@/lib/labels";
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
  const canEdit = user.role === "ADMIN" || user.role === "STOREKEEPER" || user.role === "NOC";
  const [products, serialGroups, balances, recent, schedule, customers, hotspots, people] = await Promise.all([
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
    prisma.customer.findMany({
      where: { organizationId },
      select: { id: true, name: true, accountNumber: true, location: true, sites: { select: { name: true, address: true }, take: 1 } },
      orderBy: { accountNumber: "asc" },
    }),
    prisma.hotspot.findMany({
      where: { organizationId },
      select: { id: true, name: true, address: true, hostName: true, hostPhone: true },
      orderBy: { name: "asc" },
    }),
    prisma.user.findMany({
      where: { organizationId, role: { not: "SYSTEM" }, deactivated: false },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const countStatus = (status: "IN_STOCK" | "ON_VEHICLE" | "TESTING" | "INSTALLED" | "HOTSPOT" | "RETIRED") =>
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
        description="Stock on hand, and the jobs that need attention."
      />
      <Flash error={params.error} ok={params.ok} />
      <WeekJobs
        today={schedule.today}
        earlierJobs={schedule.earlierJobs}
        todayJobs={schedule.todayJobs}
        laterJobs={schedule.laterJobs}
        canEdit={canEdit}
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
        products={products.map((product) => ({ id: product.id, name: product.name }))}
      />
      {products.length === 0 ? (
        <Card title="Start this company">
          <ol className="grid gap-2 text-sm text-ink-soft">
            <li>1. Add products such as ONTs, routers, and drop cable.</li>
            <li>2. Receive them into the main warehouse.</li>
            <li>3. Add a vehicle, then dispatch the equipment onto it. Your name is stored on that movement.</li>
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
          <Stat label="Used" value={countStatus("INSTALLED") + countStatus("RETIRED")} />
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
  const today = todayKey();
  const [vehicle, crew, stays, jobs, serials, balances, myStays, openJob] = await Promise.all([
    vehicleId ? prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } }) : Promise.resolve(null),
    vehicleId
      ? prisma.user.findMany({
          where: { organizationId, activeVehicleId: vehicleId, role: "TECHNICIAN", deactivated: false },
          select: { id: true, name: true, nickname: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
    vehicleId
      ? prisma.vehicleStay.findMany({
          where: { organizationId, vehicleId, endedAt: null },
          select: { userId: true, startedAt: true },
        })
      : Promise.resolve([]),
    prisma.job.findMany({
      where: {
        organizationId,
        status: { notIn: ["CANCELLED", "DONE"] },
        scheduledOn: { lte: dayFromKey(today) },
      },
      include: {
        assignee: { select: { name: true, nickname: true } },
        customer: { select: { accountNumber: true, pin: true } },
        site: { select: { name: true, address: true, customer: { select: { accountNumber: true, pin: true } } } },
        hotspot: { select: { name: true, address: true } },
        items: { include: { product: { select: { tracking: true, name: true } } } },
        vehicle: { select: { plate: true } },
      },
      orderBy: [{ priority: "asc" }, { startMinute: "asc" }],
    }),
    vehicleId
      ? prisma.serialUnit.groupBy({
          by: ["productId"],
          where: { organizationId, vehicleId, status: "ON_VEHICLE" },
          _count: { _all: true },
        })
      : Promise.resolve([]),
    vehicleId
      ? prisma.stockBalance.findMany({
          where: { organizationId, holderType: "VEHICLE", holderId: vehicleId, quantity: { gt: 0 } },
          include: { product: { select: { unit: true, name: true } } },
        })
      : Promise.resolve([]),
    prisma.vehicleStay.findMany({
      where: { organizationId, userId: user.userId },
      orderBy: { startedAt: "desc" },
      take: 40,
      select: { vehicleId: true, startedAt: true, endedAt: true },
    }),
    vehicleId
      ? prisma.job.findFirst({ where: { organizationId, vehicleId, status: "ON_SITE" }, select: { id: true } })
      : Promise.resolve(null),
  ]);
  const finished = await prisma.job.count({
    where: {
      organizationId,
      status: "DONE",
      OR: [{ assigneeId: user.userId }, { movements: { some: { actorId: user.userId } } }, ...jobWindows(myStays)],
    },
  });
  const crewIds = new Set(crew.map((person) => person.id));
  const mine = jobs
    .filter((job) => job.vehicleId === vehicleId || (job.assigneeId && crewIds.has(job.assigneeId)))
    .sort((a, b) => JOB_PRIORITY_RANK[a.priority] - JOB_PRIORITY_RANK[b.priority] || a.startMinute - b.startMinute);
  const onSerial = new Map(serials.map((row) => [row.productId, row._count._all]));
  const onQty = new Map(balances.map((row) => [row.productId, row.quantity]));
  const needing = mine.filter((job) =>
    job.items.some((item) => {
      const on = item.product.tracking === "SERIAL" ? (onSerial.get(item.productId) ?? 0) : (onQty.get(item.productId) ?? 0);
      return on < item.quantity;
    }),
  );
  const startedElsewhere = jobs.filter((job) => job.status === "ON_SITE" && job.vehicleId && job.vehicleId !== vehicleId).length;
  const top = mine[0];
  const since = new Map(stays.map((stay) => [stay.userId, stay.startedAt]));
  const aboard =
    serials.length + balances.length === 0
      ? "Nothing on board"
      : serials.length + balances.length === 1 && balances.length === 1
        ? `${balances[0].quantity} ${balances[0].product.unit} on board`
        : `${serials.length + balances.length} products on board`;
  const first = displayNickname(user);
  const dateLabel = new Date(`${today}T12:00:00+03:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Nairobi",
  });
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", hour: "numeric", hourCycle: "h23" }).format(new Date()),
  );
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const onHand = (item: { productId: string; product: { tracking: string } }) =>
    item.product.tracking === "SERIAL" ? (onSerial.get(item.productId) ?? 0) : (onQty.get(item.productId) ?? 0);
  const tasks = [...mine].sort((a, b) => a.startMinute - b.startMinute);
  const focusSource = mine.find((job) => job.status === "ON_SITE" && job.vehicleId === vehicleId) ?? tasks[0];
  const dayTasks = tasks.map((job) => toDayTask(job, today, onHand));
  const takeLines = tasks.flatMap((job) =>
    job.items.flatMap((item) => {
      const missing = item.quantity - onHand(item);
      if (missing < 1) return [];
      return [
        {
          id: item.id,
          quantity: missing,
          name: item.product.name,
          jobTitle: job.title || JOB_KIND_LABEL[job.kind],
          jobId: job.id,
        },
      ];
    }),
  );

  return (
    <div>
      <Flash error={error} ok={ok} />
      <div className="md:hidden">
        <TechnicianDay
          greeting={`${greeting}, ${first}`}
          dateLabel={dateLabel}
          tasksLeft={mine.length}
          plate={vehicle?.plate ?? ""}
          crew={crew.map((person) => displayNickname(person)).join(", ")}
          others={jobs
            .filter((job) => job.status === "ON_SITE" && job.vehicleId && job.vehicleId !== vehicleId)
            .map((job) => ({
              id: job.id,
              title: job.title || JOB_KIND_LABEL[job.kind],
              who: displayNickname({
                name: job.assignee?.name || job.assigneeName || "Another crew",
                nickname: job.assignee?.nickname,
              }),
            }))}
          focus={focusSource ? toDayTask(focusSource, today, onHand) : null}
          takeLines={takeLines}
          tasks={dayTasks}
          locked={Boolean(openJob)}
        />
      </div>
      <div className="hidden md:block">
      <h1 className="text-2xl font-semibold tracking-tight">Hi, {first}</h1>
      <p className="mt-1 text-sm text-ink-soft">{dateLabel} · your day</p>
      <div className="mt-5 grid gap-3">
        <DayCard
          n={1}
          title="Car and crew"
          href="/vehicles"
          text={vehicle ? `${vehicle.plate} · crew ${crew.map((person) => displayNickname(person)).join(", ")}` : "Choose a car"}
        />
        <DayCard
          n={2}
          title="Tasks"
          href="/schedule"
          text={
            mine.length === 0
              ? jobs.length === 0
                ? "Nothing booked today"
                : `${jobs.length} open for other crews`
              : `${mine.length} to do today${top ? ` · top priority ${top.title}` : ""}${startedElsewhere ? ` · ${startedElsewhere} started by other crews` : ""}`
          }
        />
        <DayCard
          n={3}
          title="Equipment"
          href="/vehicles"
          text={`${needing.length === 0 ? "Equipment covered" : `${needing.length} ${needing.length === 1 ? "task needs" : "tasks need"} equipment`} · ${aboard}`}
        />
        <DayCard
          n={4}
          title="History"
          href="/installed"
          text={finished === 0 ? "No finished jobs yet" : finished === 1 ? "1 job finished" : `${finished} jobs finished`}
        />
      </div>
      {vehicle ? (
        <section className="mt-4 rounded-xl border border-line bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium">
                {vehicle.name} · {vehicle.plate}
              </p>
              <p className="text-sm text-ink-soft">{aboard}</p>
            </div>
            <span className="rounded-full bg-pine/15 px-2 py-0.5 text-xs font-medium text-pine">
              {openJob ? "On a job" : "Available"}
            </span>
          </div>
          <p className="mt-3 text-sm text-ink-soft">Crew today ({crew.length} of 4)</p>
          <ul className="mt-2 grid gap-2 text-sm">
            {crew.map((person) => {
              const at = since.get(person.id);
              return (
                <li key={person.id} className="flex items-center justify-between gap-3">
                  <span>
                    <span className="mr-2 inline-flex size-8 items-center justify-center rounded-full bg-pine/15 text-xs font-medium text-pine">
                      {initials(person.name)}
                    </span>
                    {person.name}
                    {person.id === user.userId ? " (you)" : ""}
                  </span>
                  <span className="text-ink-soft">{at ? `since ${clock(at)}` : ""}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      <div className="mt-4 grid gap-3">
        <Link href="/schedule" className="inline-flex min-h-11 items-center justify-center rounded-md bg-pine px-4 text-sm font-medium text-white">
          See today&apos;s tasks
        </Link>
        {openJob ? (
          <p className="text-sm text-ink-soft">Finish the job on this car before changing crew or ending the day.</p>
        ) : (
          <>
            <Link href="/vehicles?change=1" className="inline-flex min-h-11 items-center justify-center rounded-md border border-line px-4 text-sm font-medium">
              Change car or crew
            </Link>
            <form action={endDay}>
              <SubmitButton tone="ghost" className="w-full">
                End day and return car
              </SubmitButton>
            </form>
            <p className="text-sm text-ink-soft">Signing out leaves you in this car. End day and return car checks you out.</p>
          </>
        )}
      </div>
      </div>
    </div>
  );
}

function toDayTask(
  job: {
    id: string;
    title: string;
    kind: keyof typeof JOB_KIND_LABEL;
    startMinute: number;
    priority: DayTask["priority"];
    status: DayTask["status"];
    scheduledOn: Date;
    location: string;
    contactPhone: string;
    customer: { accountNumber: string; pin: string } | null;
    site: { name: string; address: string; customer: { accountNumber: string; pin: string } } | null;
    hotspot: { name: string; address: string } | null;
    items: { productId: string; quantity: number; product: { tracking: string } }[];
  },
  today: string,
  onHand: (item: { productId: string; product: { tracking: string } }) => number,
): DayTask {
  const day = dayKeyFromDate(job.scheduledOn);
  return {
    id: job.id,
    title: job.title || JOB_KIND_LABEL[job.kind],
    time: formatMinute(job.startMinute),
    customer: job.customer?.accountNumber || job.site?.customer.accountNumber || "",
    contact: job.contactPhone,
    place: placeLabel(job.location) || job.site?.name || job.hotspot?.name || "",
    navigate:
      mapsHref(
        navigationPlace({
          location: job.location,
          pin: job.customer?.pin || job.site?.customer.pin,
          siteAddress: job.site?.address,
          hotspotAddress: job.hotspot?.address,
        }),
      ) ?? "",
    short: job.items.filter((item) => item.quantity > onHand(item)).length,
    priority: job.priority,
    status: job.status,
    dayLabel:
      day === today
        ? ""
        : new Date(`${day}T12:00:00+03:00`).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            timeZone: "Africa/Nairobi",
          }),
  };
}

function DayCard({ n, title, text, href }: { n: number; title: string; text: string; href: string }) {
  return (
    <Link href={href} className="flex items-start gap-3 rounded-xl border border-line bg-card p-4">
      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-pine/15 text-sm font-medium text-pine">{n}</span>
      <span>
        <span className="block font-medium">{title}</span>
        <span className="mt-0.5 block text-sm text-ink-soft">{text}</span>
      </span>
    </Link>
  );
}

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function clock(date: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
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
      customer: { select: { accountNumber: true, phone: true } },
      site: { select: { name: true } },
      hotspot: { select: { name: true, hostName: true } },
      assignee: { select: { name: true } },
      items: { select: { id: true, quantity: true, productId: true, product: { select: { name: true, tracking: true } } } },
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

  const mapped: DashboardJob[] = jobs.map((job) => ({
    id: job.id,
    title: job.title,
    kind: job.kind,
    priority: job.priority,
    status: job.status,
    day: dayKeyFromDate(job.scheduledOn),
    startMinute: job.startMinute,
    customerId: job.customerId,
    hotspotId: job.hotspotId,
    customerName: job.customer?.accountNumber ?? (job.hotspot ? job.hotspot.hostName || job.hotspot.name : ""),
    customerPhone: job.customer?.phone ?? "",
    contactPhone: job.contactPhone,
    location: job.location,
    place: job.location || job.site?.name || job.hotspot?.name || "",
    assigneeId: job.assigneeId,
    assigneeName: job.assignee?.name || job.assigneeName,
    invoiceAmount: job.invoiceAmount,
    items: job.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.product.name,
      quantity: item.quantity,
      tracking: item.product.tracking,
      onHand: item.product.tracking === "SERIAL" ? (serialOnHand.get(item.productId) ?? 0) : (quantityOnHand.get(item.productId) ?? 0),
    })),
  }));

  return {
    today,
    earlierJobs: mapped.filter((job) => job.day < today),
    todayJobs: mapped.filter((job) => job.day === today),
    laterJobs: mapped.filter((job) => job.day > today),
  };
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line bg-card px-4 py-4">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}
