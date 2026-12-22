import Link from "next/link";
import { endDay } from "@/actions/catalog";
import { progressJob } from "@/actions/jobs";
import { SubmitButton } from "@/components/submit-button";
import { JOB_KIND_LABEL, JOB_PRIORITY_LABEL, JOB_STATUS_LABEL } from "@/lib/labels";
import type { JobKind, JobPriority, JobStatus } from "@prisma/client";

export type DayTask = {
  id: string;
  title: string;
  detail: string;
  time: string;
  dayLabel: string;
  when: string;
  kind: JobKind;
  priority: JobPriority;
  status: JobStatus;
  otherCrew: boolean;
  short: number;
  navigate: string;
};

export type DayCrew = {
  id: string;
  name: string;
  initials: string;
  since: string;
  you: boolean;
};

export type DayStock = {
  id: string;
  name: string;
  detail: string;
  amount: string;
};

export type DayDone = {
  id: string;
  title: string;
  detail: string;
};

const PRIORITY_PILL: Record<JobPriority, string> = {
  URGENT: "bg-danger/15 text-danger",
  HIGH: "bg-amber/15 text-amber",
  NORMAL: "bg-pine/15 text-pine",
  LOW: "bg-ink/10 text-ink-soft",
};

export function TechnicianDay({
  name,
  dateLabel,
  openTasks,
  finished,
  productsOnBoard,
  crewCount,
  vehicleName,
  plate,
  available,
  crew,
  stock,
  focus,
  tasks,
  recent,
  locked,
}: {
  name: string;
  dateLabel: string;
  openTasks: number;
  finished: number;
  productsOnBoard: number;
  crewCount: number;
  vehicleName: string;
  plate: string;
  available: boolean;
  crew: DayCrew[];
  stock: DayStock[];
  focus: DayTask | null;
  tasks: DayTask[];
  recent: DayDone[];
  locked: boolean;
}) {
  const next = focus ? <NextUp job={focus} locked={locked} /> : <EmptyNext />;
  const todayTasks = <TodayTasks tasks={tasks} />;
  const finishedJobs = <RecentlyFinished recent={recent} finished={finished} />;
  const van = (
    <VanCard
      vehicleName={vehicleName}
      plate={plate}
      productsOnBoard={productsOnBoard}
      available={available}
      crewCount={crewCount}
      crew={crew}
      locked={locked}
    />
  );
  const carStock = <CarStock stock={stock} />;
  const end = <EndDay locked={locked} />;

  return (
    <div className="grid gap-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Hi, {name}</h1>
        <p className="mt-1 text-sm text-ink-soft">{dateLabel} · your day</p>
      </header>

      <div className="lg:hidden">{next}</div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open tasks" value={String(openTasks)} hint="open for other crews" tone="text-pine" />
        <Stat label="Finished" value={String(finished)} hint="jobs in History" tone="text-pine" href="/installed" />
        <Stat label="On the car" value={String(productsOnBoard)} hint="products on board" />
        <Stat label="Crew today" value={`${crewCount} of 4`} hint={vehicleName || "No car"} />
      </section>

      <div className="grid gap-4 lg:hidden">
        {todayTasks}
        {van}
        {carStock}
        {finishedJobs}
        {end}
      </div>

      <div className="hidden gap-4 lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.8fr)] lg:items-start">
        <div className="grid gap-4">
          {next}
          {todayTasks}
          {finishedJobs}
        </div>
        <div className="grid gap-4">
          {van}
          {carStock}
          {end}
        </div>
      </div>
    </div>
  );
}

function TodayTasks({ tasks }: { tasks: DayTask[] }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Today&apos;s tasks</h2>
        <Link href="/schedule" className="text-sm font-medium text-pine">
          See all
        </Link>
      </div>
      {tasks.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">No tasks left today.</p>
      ) : (
        <ul className="mt-2">
          {tasks.map((task) => (
            <li key={task.id} className="border-t border-line first:border-t-0">
              <Link href={`/schedule?job=${task.id}`} className="flex gap-3 py-3">
                <span className="w-14 shrink-0 pt-0.5 text-sm text-ink-soft">
                  {task.time}
                  {task.dayLabel ? <span className="mt-0.5 block text-xs">{task.dayLabel}</span> : null}
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 break-words font-medium">{task.title}</span>
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${PRIORITY_PILL[task.priority]}`}>
                      {JOB_PRIORITY_LABEL[task.priority]}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${task.otherCrew ? "bg-pine/15 text-pine" : "bg-ink/10 text-ink-soft"}`}>
                      {task.otherCrew ? "Another crew started" : JOB_STATUS_LABEL[task.status]}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecentlyFinished({ recent, finished }: { recent: DayDone[]; finished: number }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Recently finished</h2>
        <Link href="/installed" className="text-sm font-medium text-pine">
          {finished === 1 ? "All 1 job" : `All ${finished} jobs`}
        </Link>
      </div>
      {recent.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">No finished jobs yet.</p>
      ) : (
        <ul className="mt-2">
          {recent.map((job) => (
            <li key={job.id} className="border-t border-line first:border-t-0">
              <Link href={`/schedule?job=${job.id}`} className="flex items-start gap-3 py-3">
                <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-pine text-xs text-white">✓</span>
                <span className="min-w-0">
                  <span className="block break-words font-medium">{job.title}</span>
                  <span className="block text-sm text-ink-soft">{job.detail}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function VanCard({
  vehicleName,
  plate,
  productsOnBoard,
  available,
  crewCount,
  crew,
  locked,
}: {
  vehicleName: string;
  plate: string;
  productsOnBoard: number;
  available: boolean;
  crewCount: number;
  crew: DayCrew[];
  locked: boolean;
}) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">
            {vehicleName} · {plate}
          </p>
          <p className="text-sm text-ink-soft">
            {productsOnBoard === 1 ? "1 product on board" : `${productsOnBoard} products on board`}
          </p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${available ? "bg-pine/15 text-pine" : "bg-ink/10 text-ink-soft"}`}>
          {available ? "Available" : "On a job"}
        </span>
      </div>
      <p className="mt-3 text-xs font-medium tracking-wide text-ink-soft uppercase">Crew today · {crewCount} of 4</p>
      <ul className="mt-2 grid gap-2">
        {crew.map((person) => (
          <li key={person.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-pine/15 text-xs font-medium text-pine">
                {person.initials}
              </span>
              <span className="truncate">
                {person.name}
                {person.you ? " (you)" : ""}
              </span>
            </span>
            <span className="shrink-0 text-ink-soft">{person.since}</span>
          </li>
        ))}
      </ul>
      {locked ? (
        <p className="mt-3 text-sm text-ink-soft">Finish the job on this car before changing crew.</p>
      ) : (
        <Link href="/vehicles?change=1" className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line text-sm font-medium">
          Change car or crew
        </Link>
      )}
    </section>
  );
}

function CarStock({ stock }: { stock: DayStock[] }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">On the car</h2>
        <Link href="/vehicles" className="text-sm font-medium text-pine">
          Equipment
        </Link>
      </div>
      {stock.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">Nothing on the car yet.</p>
      ) : (
        <ul className="mt-2">
          {stock.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 border-t border-line py-3 first:border-t-0">
              <span>
                <span className="block font-medium">{item.name}</span>
                <span className="block text-sm text-ink-soft">{item.detail}</span>
              </span>
              <span className="shrink-0 text-sm font-medium">{item.amount}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function EndDay({ locked }: { locked: boolean }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4">
      {locked ? (
        <p className="text-sm text-ink-soft">Finish the job on this car before ending the day.</p>
      ) : (
        <form action={endDay}>
          <SubmitButton tone="ghost" className="w-full !border-danger/40 !text-danger">
            End day and return car
          </SubmitButton>
        </form>
      )}
      <p className="mt-2 text-sm text-ink-soft">Signing out leaves you in this car. End day and return car checks you out.</p>
    </section>
  );
}

function Stat({
  label,
  value,
  hint,
  tone = "text-ink",
  href,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: string;
  href?: string;
}) {
  const body = (
    <>
      <p className="text-sm text-ink-soft">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${tone}`}>{value}</p>
      <p className="mt-1 text-sm text-ink-soft">{hint}</p>
    </>
  );
  const className = "rounded-2xl border border-line bg-card p-4";
  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

function EmptyNext() {
  return <p className="rounded-2xl border border-line bg-card p-4 text-sm text-ink-soft">Nothing is booked for your crew.</p>;
}

function NextUp({ job, locked }: { job: DayTask; locked: boolean }) {
  const started = job.status === "ON_SITE";
  return (
    <section className="rounded-2xl border border-pine bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium tracking-wide text-pine">{started ? "IN PROGRESS" : "NEXT UP"}</p>
        <p className="text-sm text-ink-soft">{job.when}</p>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <span className="rounded-full bg-pine/15 px-2 py-0.5 text-xs font-medium text-pine">{JOB_KIND_LABEL[job.kind]}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${PRIORITY_PILL[job.priority]}`}>
          {JOB_PRIORITY_LABEL[job.priority]} priority
        </span>
      </div>
      <Link href={`/schedule?job=${job.id}`} className="mt-2 block break-words text-lg font-semibold leading-snug">
        {job.title}
      </Link>
      {job.detail ? <p className="mt-1 text-sm text-ink-soft">{job.detail}</p> : null}
      <div className="mt-4 grid grid-cols-2 gap-2">
        {job.navigate ? (
          <a href={job.navigate} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line text-sm font-medium">
            Navigate
          </a>
        ) : (
          <span className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line text-sm text-ink-soft">Navigate</span>
        )}
        {started ? (
          <Link href={`/schedule?job=${job.id}`} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-pine text-sm font-medium text-white">
            Open job
          </Link>
        ) : job.short > 0 ? (
          <Link href={`/vehicles?take=${job.id}`} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-pine text-sm font-medium text-white">
            Take equipment
          </Link>
        ) : (
          <form action={progressJob}>
            <input type="hidden" name="returnTo" value="/schedule" />
            <input type="hidden" name="keep_job" value={job.id} />
            <input type="hidden" name="jobId" value={job.id} />
            <input type="hidden" name="status" value="ON_SITE" />
            <SubmitButton disabled={locked} className="w-full">
              Start job
            </SubmitButton>
          </form>
        )}
      </div>
    </section>
  );
}
