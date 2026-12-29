import Link from "next/link";
import { progressJob, saveNavigationPlace } from "@/actions/jobs";
import { CrewJob } from "@/components/crew-job";
import { JobFold } from "@/components/job-fold";
import { JobSteps } from "@/components/job-steps";
import { RescheduleForm } from "@/components/reschedule-form";
import { SubmitButton } from "@/components/submit-button";
import { Flash, inputClass, JobFlash } from "@/components/ui";
import { mapsHref, navigationPlace, placeLabel } from "@/lib/maps";
import { prisma } from "@/lib/db";
import { loadWorkPrices } from "@/lib/price-list";
import { bothPrices, chargePickOf, toJobCharges } from "@/lib/prices";
import { JobCharges } from "@/components/job-charges";
import { callHref } from "@/lib/phone";
import { dayFromKey, dayKeyFromDate, formatMinute, isInvoiceJob, shiftDayKey, todayKey } from "@/lib/jobs";
import { startOfWorkDay } from "@/lib/workday";
import { JOB_KIND_LABEL, JOB_PRIORITY_LABEL } from "@/lib/labels";
import type { CurrentUser } from "@/lib/session";
import type { JobPriority, JobStatus } from "@prisma/client";

export async function TechnicianSchedule({
  user,
  error,
  ok,
  jobId,
  tab,
}: {
  user: CurrentUser;
  error?: string;
  ok?: string;
  jobId?: string;
  tab?: string;
}) {
  const organizationId = user.organizationId;
  const vehicleId = user.activeVehicleId ?? "";
  const today = todayKey();
  const crew = await prisma.user.findMany({
    where: { organizationId, activeVehicleId: vehicleId, role: "TECHNICIAN", deactivated: false },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const crewIds = new Set(crew.map((person) => person.id));

  if (jobId) {
    return (
      <div className="mx-auto max-w-5xl">
        <JobFlash error={error} ok={ok} />
        <Task user={user} jobId={jobId} vehicleId={vehicleId} crewIds={crewIds} />
      </div>
    );
  }

  const [jobs, closed] = await Promise.all([
    loadJobs(organizationId, vehicleId, today),
    loadClosedJobs(organizationId, vehicleId, today),
  ]);
  const mine = jobs.filter((job) => job.vehicleId === vehicleId || (job.assigneeId && crewIds.has(job.assigneeId)));
  const closedMine = closed.filter((job) => job.vehicleId === vehicleId || (job.assigneeId && crewIds.has(job.assigneeId)));
  const view = tab === "all" ? "all" : "mine";
  const others = jobs.filter((job) => job.status === "ON_SITE" && job.vehicleId && job.vehicleId !== vehicleId);

  return (
    <div>
      <Flash error={error} ok={ok} />
      <h1 className="text-2xl font-semibold tracking-tight">My jobs</h1>
      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-paper p-1">
        <TabLink href="/schedule?tab=mine" active={view === "mine"} label={`My crew (${mine.length})`} />
        <TabLink href="/schedule?tab=all" active={view === "all"} label={`All teams (${jobs.length})`} />
      </div>
      {others.length > 0 ? (
        <div className="mt-4 rounded-xl bg-amber/15 px-4 py-3 text-sm">
          <p className="font-medium text-amber">
            {others.length === 1 ? "1 task started by other crews" : `${others.length} tasks started by other crews`}
          </p>
          <p className="text-ink-soft">
            {others.map((job) => `${job.title} · ${job.assigneeName || "another crew"}`).join(" · ")}
          </p>
        </div>
      ) : null}
      {view === "mine" ? <Mine jobs={mine} closed={closedMine} today={today} /> : <Teams jobs={jobs} closed={closed} crewIds={crewIds} vehicleId={vehicleId} />}
    </div>
  );
}

function TabLink({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      className={`rounded-lg px-3 py-2 text-center text-sm font-medium ${active ? "bg-pine text-white" : "text-ink-soft"}`}
    >
      {label}
    </Link>
  );
}

function Mine({ jobs, closed, today }: { jobs: FieldJob[]; closed: FieldJob[]; today: string }) {
  const current = jobs.filter((job) => job.day <= today);
  const upcoming = jobs.filter((job) => job.day > today);
  if (jobs.length === 0 && closed.length === 0) return <p className="mt-6 text-sm text-ink-soft">Nothing is booked for your crew today.</p>;
  return (
    <div className="mt-5 grid gap-6">
      {current.length > 0 ? (
        <section>
          <h2 className="text-sm font-semibold">{current.some((job) => job.day < today) ? "Still to do" : "Today, by priority"}</h2>
          <ul className="mt-3 grid gap-3">
            {current.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </ul>
        </section>
      ) : null}
      {upcoming.length > 0 ? (
        <section>
          <h2 className="text-sm font-semibold">Upcoming</h2>
          <ul className="mt-3 grid gap-3">
            {upcoming.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </ul>
        </section>
      ) : null}
      <Closed jobs={closed} />
    </div>
  );
}

function Teams({ jobs, closed, crewIds, vehicleId }: { jobs: FieldJob[]; closed: FieldJob[]; crewIds: Set<string>; vehicleId: string }) {
  const progress = jobs.filter((job) => job.status === "ON_SITE");
  const waiting = jobs.filter((job) => job.status !== "ON_SITE");
  if (jobs.length === 0 && closed.length === 0) return <p className="mt-6 text-sm text-ink-soft">No jobs for today.</p>;
  return (
    <div className="mt-5 grid gap-6">
      {progress.length > 0 ? (
        <section>
          <h2 className="text-sm font-semibold">In progress</h2>
          <ul className="mt-3 grid gap-3">
            {progress.map((job) => (
              <JobCard key={job.id} job={job} foreign={job.vehicleId !== vehicleId} />
            ))}
          </ul>
        </section>
      ) : null}
      {waiting.length > 0 ? (
        <section>
          <h2 className="text-sm font-semibold">Not started</h2>
          <ul className="mt-3 grid gap-3">
            {waiting.map((job) => (
              <JobCard key={job.id} job={job} foreign={Boolean(job.assigneeId) && !crewIds.has(job.assigneeId!)} />
            ))}
          </ul>
        </section>
      ) : null}
      <Closed jobs={closed} crewIds={crewIds} />
    </div>
  );
}

function Closed({ jobs, crewIds }: { jobs: FieldJob[]; crewIds?: Set<string> }) {
  if (jobs.length === 0) return null;
  return (
    <section>
      <h2 className="text-sm font-semibold">Done today</h2>
      <ul className="mt-3 grid gap-3">
        {jobs.map((job) => (
          <JobCard key={job.id} job={job} foreign={Boolean(crewIds && job.assigneeId && !crewIds.has(job.assigneeId))} />
        ))}
      </ul>
    </section>
  );
}

function JobCard({ job, foreign = false }: { job: FieldJob; foreign?: boolean }) {
  const accent =
    job.priority === "URGENT" ? "border-l-4 border-l-danger bg-danger/15" : job.priority === "HIGH" ? "border-l-4 border-l-amber bg-amber/15" : "";
  return (
    <li>
      <Link href={`/schedule?job=${job.id}`} className={`block rounded-xl border border-line bg-card p-4 ${accent}`}>
        <span className="flex items-start justify-between gap-3">
          <span className="text-sm text-ink-soft">
            {formatMinute(job.startMinute)}
            {job.dayLabel ? ` · ${job.dayLabel}` : ""}
          </span>
          <span className="flex gap-2">
            <Pill tone={job.priority}>{JOB_PRIORITY_LABEL[job.priority]}</Pill>
            {job.status === "ON_SITE" ? <Pill tone="NORMAL">In progress</Pill> : null}
            {job.status === "DONE" ? <Pill tone="NORMAL">Done</Pill> : null}
            {job.status === "CANCELLED" ? <Pill tone="URGENT">Cancelled</Pill> : null}
          </span>
        </span>
        <span className="mt-1 block font-medium">{job.title}</span>
        <span className="mt-1 block text-sm text-ink-soft">
          {job.customer || "No customer"}
          {job.place ? ` · ${job.place}` : ""}
        </span>
        {job.contact ? <span className="mt-1 block text-sm text-ink-soft">Contact: {job.contact}</span> : null}
        {job.status === "ON_SITE" && (job.actorName || job.assigneeName) ? (
          <span className="mt-1 block text-sm text-ink-soft">
            Started by {(job.actorName || job.assigneeName).split(" ")[0]}
            {job.plate ? ` · ${job.plate}` : ""}
          </span>
        ) : null}
        {foreign && job.status !== "ON_SITE" && job.assigneeName ? (
          <span className="mt-1 block text-sm text-ink-soft">Assigned to {job.assigneeName}</span>
        ) : null}
        {job.short > 0 ? (
          <span className="mt-2 inline-block rounded-full bg-amber/15 px-2 py-0.5 text-xs font-medium text-amber">
            {job.short === 1 ? "1 item to take" : `${job.short} items to take`}
          </span>
        ) : job.itemCount > 0 ? (
          <span className="mt-2 inline-block rounded-full bg-pine/15 px-2 py-0.5 text-xs font-medium text-pine">Equipment on board</span>
        ) : null}
      </Link>
    </li>
  );
}

function Pill({ children, tone }: { children: React.ReactNode; tone: JobPriority }) {
  const tones: Record<JobPriority, string> = {
    URGENT: "bg-danger/15 text-danger",
    HIGH: "bg-amber/15 text-amber",
    NORMAL: "bg-pine/15 text-pine",
    LOW: "bg-ink/10 text-ink-soft",
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

async function Task({
  user,
  jobId,
  vehicleId,
  crewIds,
}: {
  user: CurrentUser;
  jobId: string;
  vehicleId: string;
  crewIds: Set<string>;
}) {
  const job = await prisma.job.findFirst({
    where: { id: jobId, organizationId: user.organizationId },
    include: {
      customer: true,
      site: { include: { customer: true } },
      hotspot: true,
      assignee: true,
      vehicle: true,
      items: { include: { product: true } },
      equipment: { include: { product: true, serial: true }, orderBy: { id: "asc" } },
      charges: { orderBy: { id: "asc" } },
    },
  });
  if (!job) return <p className="text-sm text-ink-soft">That job is not in your company.</p>;

  const [serials, balances, products, prices] = await Promise.all([
    prisma.serialUnit.findMany({
      where: { organizationId: user.organizationId, vehicleId, status: "ON_VEHICLE" },
      include: { product: true },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId: user.organizationId, holderType: "VEHICLE", holderId: vehicleId, quantity: { gt: 0 } },
      include: { product: true },
    }),
    prisma.product.findMany({
      where: { organizationId: user.organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    loadWorkPrices(user.organizationId),
  ]);
  const onSerial = new Map<string, number>();
  for (const serial of serials) onSerial.set(serial.productId, (onSerial.get(serial.productId) ?? 0) + 1);
  const onQty = new Map(balances.map((row) => [row.productId, row.quantity]));
  const lines = job.items.map((item) => {
    const on = item.product.tracking === "SERIAL" ? (onSerial.get(item.productId) ?? 0) : (onQty.get(item.productId) ?? 0);
    return { id: item.id, label: `${item.quantity} × ${item.product.name}`, on: on >= item.quantity };
  });
  const ready = lines.every((line) => line.on);
  const ours = job.vehicleId === vehicleId;
  const otherCrew = job.status === "ON_SITE" && Boolean(job.vehicleId) && !ours;
  const assignedAway = Boolean(job.assigneeId) && !crewIds.has(job.assigneeId!) && !ours;
  const contact = job.contactPhone;
  const phone = callHref(job.contactPhone) ? job.contactPhone : job.customer?.phone || job.site?.customer.phone || "";
  const place = placeLabel(job.location) || job.site?.name || job.hotspot?.name || "";
  const href = callHref(phone);
  const maps = mapsHref(
    navigationPlace({
      location: job.location,
      pin: job.customer?.pin,
      siteAddress: job.site?.address,
      hotspotAddress: job.hotspot?.address,
    }),
  );
  const savedPin = job.customer?.pin || job.site?.address || job.hotspot?.address || "";

  const usedSerials = new Set(job.equipment.map((item) => item.serialUnitId).filter((id): id is string => Boolean(id)));
  const options = [
    ...balances
      .filter((row) => row.product.tracking === "QUANTITY")
      .map((row) => ({
        value: `q:${row.productId}`,
        name: row.product.name,
        detail: `${row.quantity} ${row.product.unit} on the car`,
        quantity: true,
      })),
    ...serials
      .filter((serial) => !usedSerials.has(serial.id))
      .map((serial) => ({ value: `s:${serial.id}`, name: serial.product.name, detail: serial.serialNumber, quantity: false })),
  ];
  const account = job.customer?.accountNumber || job.site?.customer.accountNumber || "";
  const who = [account || "No customer", place].filter(Boolean).join(" · ");
  const currentStep =
    job.status === "DONE" ? "done" : job.status === "ON_SITE" || (lines.length > 0 && ready) ? "install" : "equipment";
  const working = ours && (job.status === "ON_SITE" || job.status === "DONE");
  const charges = toJobCharges(job.charges);
  const priceFold =
    prices.length > 0 ? (
      <JobFold title="Service charges" hint="Check what work costs before advising the client">
        <ul className="grid gap-2 text-sm">
          {prices.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-x-3">
              <span className="min-w-0 break-words">{item.name}</span>
              <span className="font-medium text-pine">{bothPrices(item)}</span>
            </li>
          ))}
        </ul>
        <Link href="/service-charges" className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-pine">
          Work out a quote
        </Link>
      </JobFold>
    ) : null;
  const header = (
    <section className="rounded-xl border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-ink-soft">
          {formatMinute(job.startMinute)} · {dayLabel(dayKeyFromDate(job.scheduledOn))}
        </p>
        {job.priority === "URGENT" || job.priority === "HIGH" ? <Pill tone={job.priority}>{JOB_PRIORITY_LABEL[job.priority]}</Pill> : null}
        <span className="rounded-full bg-ink/10 px-2 py-0.5 text-xs font-medium text-ink-soft">{JOB_KIND_LABEL[job.kind]}</span>
      </div>
      <h1 className="mt-2 text-2xl font-semibold leading-tight">{job.title || JOB_KIND_LABEL[job.kind]}</h1>
      <p className="mt-1 text-sm text-ink-soft">{who}</p>
      {contact && !account ? <p className="text-sm text-ink-soft">Contact: {contact}</p> : null}
      {job.status === "ON_SITE" || job.status === "DONE" ? (
        <p className="mt-1 text-sm text-ink-soft">
          Started by {((job.status === "ON_SITE" && job.actorName) || job.assignee?.name || job.assigneeName || "a technician").split(" ")[0]}
          {job.vehicle ? ` · ${job.vehicle.plate}` : ""}
        </p>
      ) : null}
      {!working && job.note ? <p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{job.note}</p> : null}
      {charges.length > 0 ? (
        <div className="mt-3 rounded-md border border-line bg-paper p-3">
          <JobCharges charges={charges} />
        </div>
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {maps ? (
          <a href={maps} className="inline-flex min-h-11 items-center justify-center rounded-md bg-pine px-4 text-sm font-medium text-white">
            Navigate
          </a>
        ) : (
          <span className="inline-flex min-h-11 items-center justify-center rounded-md bg-pine/40 px-4 text-sm font-medium text-white">Navigate</span>
        )}
        {href ? (
          <a href={href} className="inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-card text-sm font-medium">
            Call
          </a>
        ) : (
          <span className="inline-flex min-h-11 items-center justify-center rounded-md border border-line text-sm text-ink-soft">Call</span>
        )}
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer list-none text-sm font-medium text-pine [&::-webkit-details-marker]:hidden">+ Add location pin</summary>
        <form action={saveNavigationPlace} className="mt-3 grid gap-2">
          <input type="hidden" name="returnTo" value="/schedule" />
          <input type="hidden" name="keep_job" value={job.id} />
          <input type="hidden" name="jobId" value={job.id} />
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Pin or place</span>
            <input
              name="pin"
              defaultValue={savedPin}
              placeholder="Maps link, coordinates, or Kitengela, Acacia Road"
              className={inputClass}
            />
          </label>
          <p className="text-xs text-ink-soft">Paste a Google Maps link or coordinates, or write a place Maps can find.</p>
          <SubmitButton tone="ghost">Save pin</SubmitButton>
        </form>
      </details>
    </section>
  );

  return (
    <div className="grid gap-4">
      <Link href="/schedule" className="text-sm font-medium text-pine">
        ‹ Jobs
      </Link>
      <JobSteps current={currentStep} first={lines.length > 0 ? "Equipment" : "Scheduled"} />
      {working ? (
        <CrewJob
          header={header}
          completed={job.status === "DONE"}
          job={{
            id: job.id,
            day: dayKeyFromDate(job.scheduledOn),
            startMinute: job.startMinute,
            note: job.note,
          }}
          options={options}
          equipment={job.equipment.map((item) => ({
            id: item.id,
            name: item.product.name,
            detail: item.serial ? item.serial.serialNumber : `${item.quantity} × ${item.product.unit}`,
          }))}
          products={products}
          prices={prices}
          charges={chargePickOf(charges)}
          priceList={priceFold}
          seeded={billedLines(job.equipment)}
          today={todayKey()}
          tomorrow={shiftDayKey(todayKey(), 1)}
          defaultTime={nairobiClock()}
        />
      ) : (
        <>
          {header}
          {job.status === "SCHEDULED" && lines.length > 0 ? (
            <section className="rounded-xl border border-line bg-card p-4">
              <h2 className="font-semibold">Equipment for this task</h2>
              <ul className="mt-3 grid gap-2 text-sm">
                {lines.map((line) => (
                  <li key={line.id} className="flex items-center justify-between gap-3">
                    <span>{line.label}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${line.on ? "bg-pine/15 text-pine" : "bg-amber/15 text-amber"}`}>
                      {line.on ? "On board" : "Not on board"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {otherCrew ? (
            <Note>
              {(job.assignee?.name || job.assigneeName || "Another crew").split(" ")[0]}&apos;s crew
              {job.vehicle ? ` · ${job.vehicle.plate}` : ""}. You can see it here, but only that crew works on it.
            </Note>
          ) : assignedAway ? (
            <Note>
              Assigned to {job.assignee?.name || job.assigneeName}. You can see it here, but only that crew works on it.
            </Note>
          ) : job.status === "DONE" ? (
            <Note>This job is done.</Note>
          ) : job.status === "CANCELLED" ? (
            <Note>This job was cancelled. It stays on record with the reason.</Note>
          ) : isInvoiceJob(job.title) ? (
            <Note>The office completes this invoice. The equipment is already recorded.</Note>
          ) : job.status === "SCHEDULED" ? (
            <div className="grid gap-3">
              {!ready ? (
                <Link href={`/vehicles?take=${job.id}`} className="inline-flex min-h-11 items-center justify-center rounded-md bg-pine px-4 text-sm font-medium text-white">
                  Take equipment
                </Link>
              ) : null}
              <form action={progressJob}>
                <input type="hidden" name="returnTo" value="/schedule" />
                <input type="hidden" name="keep_job" value={job.id} />
                <input type="hidden" name="jobId" value={job.id} />
                <input type="hidden" name="status" value="ON_SITE" />
                <SubmitButton disabled={!ready && lines.length > 0} className="w-full">
                  Start task
                </SubmitButton>
              </form>
              {!ready && lines.length > 0 ? (
                <p className="text-sm text-ink-soft">Take the listed equipment onto the car before starting.</p>
              ) : null}
            </div>
          ) : null}

          {job.status === "SCHEDULED" || job.status === "DONE" || job.status === "CANCELLED" || isInvoiceJob(job.title) ? (
            <JobFold title="Reschedule" hint="Needs a reason">
              <RescheduleForm divided={false} jobId={job.id} day={dayKeyFromDate(job.scheduledOn)} startMinute={job.startMinute} fieldClass={inputClass} hidden={<input type="hidden" name="keep_job" value={job.id} />} />
            </JobFold>
          ) : null}
        </>
      )}
      {working ? null : priceFold}
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl bg-amber/15 px-4 py-3 text-sm">{children}</div>;
}

type FieldJob = {
  id: string;
  title: string;
  day: string;
  dayLabel: string;
  startMinute: number;
  priority: JobPriority;
  status: JobStatus;
  customer: string;
  contact: string;
  place: string;
  assigneeId: string | null;
  assigneeName: string;
  actorName: string;
  vehicleId: string | null;
  plate: string;
  itemCount: number;
  short: number;
};

async function loadJobs(organizationId: string, vehicleId: string, today: string): Promise<FieldJob[]> {
  const end = shiftDayKey(today, 14);
  const jobs = await prisma.job.findMany({
    where: {
      organizationId,
      status: { notIn: ["CANCELLED", "DONE"] },
      NOT: { title: { startsWith: "Invoice · " } },
      OR: [{ status: "SCHEDULED", scheduledOn: { lte: dayFromKey(end) } }, { status: "ON_SITE" }],
    },
    include: jobCardInclude,
    orderBy: [{ scheduledOn: "asc" }, { startMinute: "asc" }],
  });
  return toFieldJobs(jobs, organizationId, vehicleId, today);
}

async function loadClosedJobs(organizationId: string, vehicleId: string, today: string): Promise<FieldJob[]> {
  const start = startOfWorkDay();
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const jobs = await prisma.job.findMany({
    where: {
      organizationId,
      status: { in: ["DONE", "CANCELLED"] },
      NOT: { title: { startsWith: "Invoice · " } },
      updatedAt: { gte: start, lt: end },
    },
    include: jobCardInclude,
    orderBy: [{ updatedAt: "desc" }, { startMinute: "desc" }],
    take: 40,
  });
  return toFieldJobs(jobs, organizationId, vehicleId, today);
}

const jobCardInclude = {
  customer: true,
  site: true,
  hotspot: true,
  assignee: true,
  vehicle: true,
  items: { include: { product: true } },
} as const;

async function toFieldJobs(
  jobs: {
    id: string;
    title: string;
    scheduledOn: Date;
    startMinute: number;
    priority: JobPriority;
    status: JobStatus;
    contactPhone: string;
    location: string;
    assigneeId: string | null;
    assigneeName: string;
    actorName: string;
    vehicleId: string | null;
    kind: import("@prisma/client").JobKind;
    customer: { accountNumber: string } | null;
    site: { name: string } | null;
    hotspot: { name: string } | null;
    assignee: { name: string } | null;
    vehicle: { plate: string } | null;
    items: { quantity: number; productId: string; product: { tracking: "SERIAL" | "QUANTITY" } }[];
  }[],
  organizationId: string,
  vehicleId: string,
  today: string,
): Promise<FieldJob[]> {
  const [serials, balances] = await Promise.all([
    prisma.serialUnit.groupBy({
      by: ["productId"],
      where: { organizationId, vehicleId, status: "ON_VEHICLE" },
      _count: { _all: true },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId, holderType: "VEHICLE", holderId: vehicleId, quantity: { gt: 0 } },
      select: { productId: true, quantity: true },
    }),
  ]);
  const onSerial = new Map(serials.map((row) => [row.productId, row._count._all]));
  const onQty = new Map(balances.map((row) => [row.productId, row.quantity]));
  return jobs
    .map((job) => {
      const closed = job.status === "DONE" || job.status === "CANCELLED";
      const short = closed
        ? 0
        : job.items.filter((item) => {
            const on = item.product.tracking === "SERIAL" ? (onSerial.get(item.productId) ?? 0) : (onQty.get(item.productId) ?? 0);
            return on < item.quantity;
          }).length;
      return {
        id: job.id,
        title: job.title || JOB_KIND_LABEL[job.kind],
        day: dayKeyFromDate(job.scheduledOn),
        dayLabel: dayKeyFromDate(job.scheduledOn) === today ? "" : dayLabel(dayKeyFromDate(job.scheduledOn)),
        startMinute: job.startMinute,
        priority: job.priority,
        status: job.status,
        customer: job.customer?.accountNumber ?? "",
        contact: job.contactPhone,
        place: placeLabel(job.location) || job.site?.name || job.hotspot?.name || "",
        assigneeId: job.assigneeId,
        assigneeName: job.assignee?.name || job.assigneeName,
        actorName: job.actorName,
        vehicleId: job.vehicleId,
        plate: job.vehicle?.plate ?? "",
        itemCount: closed ? 0 : job.items.length,
        short,
      };
    })
    .sort((a, b) => a.day.localeCompare(b.day) || a.startMinute - b.startMinute || a.title.localeCompare(b.title));
}

function billedLines(equipment: { productId: string; quantity: number }[]) {
  const totals = new Map<string, number>();
  for (const item of equipment) totals.set(item.productId, (totals.get(item.productId) ?? 0) + item.quantity);
  return [...totals].map(([productId, quantity]) => ({ productId, quantity }));
}

function nairobiClock() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const hour = parts.find((part) => part.type === "hour")?.value ?? "09";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

function dayLabel(key: string) {
  return new Date(`${key}T12:00:00+03:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Nairobi",
  });
}
