import Link from "next/link";
import { endDay } from "@/actions/catalog";
import { SubmitButton } from "@/components/submit-button";
import { JOB_PRIORITY_LABEL } from "@/lib/labels";
import type { JobPriority, JobStatus } from "@prisma/client";

export type DayTask = {
  id: string;
  title: string;
  time: string;
  customer: string;
  contact: string;
  place: string;
  short: number;
  priority: JobPriority;
  status: JobStatus;
  dayLabel: string;
  navigate: string;
};

export type TakeLine = {
  id: string;
  quantity: number;
  name: string;
  jobTitle: string;
  jobId: string;
};

const PRIORITY_DOT: Record<JobPriority, string> = {
  URGENT: "bg-danger",
  HIGH: "bg-amber",
  NORMAL: "bg-pine",
  LOW: "bg-ink-soft",
};

const PRIORITY_PILL: Record<JobPriority, string> = {
  URGENT: "bg-danger/15 text-danger",
  HIGH: "bg-amber/15 text-amber",
  NORMAL: "bg-pine/15 text-pine",
  LOW: "bg-ink/10 text-ink-soft",
};

export function TechnicianDay({
  greeting,
  dateLabel,
  tasksLeft,
  plate,
  crew,
  others,
  focus,
  takeLines,
  tasks,
  locked,
}: {
  greeting: string;
  dateLabel: string;
  tasksLeft: number;
  plate: string;
  crew: string;
  others: { id: string; title: string; who: string }[];
  focus: DayTask | null;
  takeLines: TakeLine[];
  tasks: DayTask[];
  locked: boolean;
}) {
  const left = tasksLeft === 1 ? "1 task left" : `${tasksLeft} tasks left`;
  const takeHref = takeLines.length > 0 && takeLines.every((line) => line.jobId === takeLines[0].jobId)
    ? `/vehicles?take=${takeLines[0].jobId}`
    : focus
      ? `/vehicles?take=${focus.id}`
      : "/vehicles?take=1";

  return (
    <div>
      {plate ? (
        <Link href="/vehicles" className="inline-flex max-w-full items-center rounded-full border border-line bg-card px-3 py-1.5 text-sm">
          <span className="truncate">
            {plate}
            {crew ? ` · ${crew}` : ""}
          </span>
        </Link>
      ) : null}

      <h1 className={`${plate ? "mt-4" : ""} text-2xl font-semibold tracking-tight`}>{greeting}</h1>
      <p className="mt-1 text-sm text-ink-soft">
        {dateLabel} · {left}
      </p>

      {others.length > 0 ? (
        <div className="mt-4 rounded-xl bg-amber/15 px-4 py-3 text-sm">
          <p className="font-medium text-amber">
            {others.length === 1 ? "1 task started by other crews" : `${others.length} tasks started by other crews`}
          </p>
          <p className="text-ink-soft">{others.map((job) => `${job.title} · ${job.who}`).join(" · ")}</p>
        </div>
      ) : null}

      {focus ? <FocusCard job={focus} /> : <p className="mt-5 text-sm text-ink-soft">Nothing is booked for your crew.</p>}

      <section className="mt-4 rounded-xl border border-line bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Equipment to take</h2>
          {takeLines.length > 0 ? (
            <span className="inline-flex size-6 items-center justify-center rounded-full bg-amber/15 text-xs font-medium text-amber">
              {takeLines.length}
            </span>
          ) : null}
        </div>
        {takeLines.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Everything for today&apos;s tasks is on the car.</p>
        ) : (
          <>
            <ul className="mt-2">
              {takeLines.map((line) => (
                <li key={line.id} className="border-b border-line py-3 last:border-b-0">
                  <p className="font-medium">
                    {line.quantity} × {line.name}
                  </p>
                  <p className="text-sm text-ink-soft">for {line.jobTitle}</p>
                </li>
              ))}
            </ul>
            <Link href={takeHref} className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line text-sm font-medium">
              Take equipment
            </Link>
          </>
        )}
      </section>

      <section className="mt-4">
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
              <li key={task.id} className="border-b border-line">
                <Link href={`/schedule?job=${task.id}`} className="flex items-center gap-3 py-3">
                  <span className={`size-2 shrink-0 rounded-full ${PRIORITY_DOT[task.priority]}`} />
                  <span className="w-12 shrink-0 text-sm text-ink-soft">{task.time}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-medium">{task.title}</span>
                    <span className="block truncate text-sm text-ink-soft">
                      {task.customer || "No customer"}
                      {task.contact ? ` · ${task.contact}` : ""}
                      {task.dayLabel ? ` · ${task.dayLabel}` : ""}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${PRIORITY_PILL[task.priority]}`}>
                    {JOB_PRIORITY_LABEL[task.priority]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-5 grid gap-3">
        {locked ? (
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
  );
}

function FocusCard({ job }: { job: DayTask }) {
  const inProgress = job.status === "ON_SITE";
  return (
    <section className={`mt-4 rounded-2xl border bg-card p-4 ${inProgress ? "border-pine" : "border-line"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-medium tracking-wide ${inProgress ? "text-pine" : "text-ink-soft"}`}>
            {inProgress ? "IN PROGRESS" : "NEXT"}
          </p>
          <p className="mt-2 text-sm text-ink-soft">{job.time}</p>
          <Link href={`/schedule?job=${job.id}`} className="mt-1 block text-lg font-semibold">
            {job.title} ›
          </Link>
          <p className="text-sm text-ink-soft">
            {job.customer || "No customer"}
            {job.place ? ` · ${job.place}` : ""}
          </p>
          {job.contact ? <p className="text-sm">Contact: {job.contact}</p> : null}
          {job.short > 0 ? (
            <span className="mt-2 inline-block rounded-full bg-amber/15 px-2 py-0.5 text-xs font-medium text-amber">
              {job.short === 1 ? "1 item to take" : `${job.short} items to take`}
            </span>
          ) : null}
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${PRIORITY_PILL[job.priority]}`}>
          {JOB_PRIORITY_LABEL[job.priority]}
        </span>
      </div>
      <div className="mt-4 grid gap-2">
        {job.navigate ? (
          <a href={job.navigate} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line px-4 text-sm font-medium">
            Navigate
          </a>
        ) : null}
        <Link
          href={`/vehicles?take=${job.id}`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-pine px-4 text-sm font-medium text-white"
        >
          Take equipment
        </Link>
        <Link
          href={`/schedule?job=${job.id}`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line px-4 text-sm font-medium"
        >
          {inProgress ? "Record installation" : "Open task"}
        </Link>
      </div>
    </section>
  );
}
