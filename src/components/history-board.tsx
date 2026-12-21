"use client";

import { useState } from "react";
import { Empty } from "@/components/ui";

export type HistoryBatch = {
  id: string;
  day: string;
  dayLabel: string;
  time: string;
  when: string;
  type: string;
  item: string;
  qty: string;
  from: string;
  to: string;
  site: string;
  by: string;
  note: string;
  lines: { id: string; name: string; quantity: number; serials: string[] }[];
};

export type HistoryJobRow = {
  id: string;
  day: string;
  dayLabel: string;
  title: string;
  kind: string;
  when: string;
  detailWhen: string;
  account: string;
  customer: string;
  contact: string;
  technician: string;
  by: string;
  status: string;
  done: boolean;
  cancelled: boolean;
  note: string;
  items: { id: string; name: string; quantity: number }[];
};

export function MovementHistory({ batches, empty = "No movements match this filter." }: { batches: HistoryBatch[]; empty?: string }) {
  const [open, setOpen] = useState<HistoryBatch | null>(null);
  const days = byDay(batches);
  if (batches.length === 0) return <Empty>{empty}</Empty>;
  return (
    <>
      <div className="grid gap-5 md:hidden">
        {days.map((group) => (
          <section key={group.day}>
            <h2 className="mb-2 text-sm font-semibold">{group.label}</h2>
            <ul className="grid gap-3">
              {group.rows.map((batch) => (
                <li key={batch.id}>
                  <button type="button" onClick={() => setOpen(batch)} className="w-full rounded-lg border border-line px-3 py-3 text-left text-sm hover:bg-paper">
                    <p className="truncate font-medium">
                      {batch.type} · {batch.item}
                    </p>
                    <p className="mt-1 truncate text-ink-soft">
                      {batch.time} · {batch.by}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="hidden md:block">
        {days.map((group) => (
          <section key={group.day} className="mt-5 first:mt-0">
            <h2 className="mb-2 text-sm font-semibold">{group.label}</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th className="py-2 font-medium">Time</th>
                    <th className="py-2 font-medium">Type</th>
                    <th className="py-2 font-medium">Item</th>
                    <th className="py-2 font-medium">Qty</th>
                    <th className="py-2 font-medium">From</th>
                    <th className="py-2 font-medium">To</th>
                    <th className="py-2 font-medium">Site</th>
                    <th className="py-2 font-medium">By</th>
                  </tr>
                </thead>
                <tbody>
                  {group.rows.map((batch) => (
                    <tr key={batch.id} className="cursor-pointer border-t border-line hover:bg-paper" onClick={() => setOpen(batch)}>
                      <td className="py-2 whitespace-nowrap">{batch.time}</td>
                      <td className="py-2 whitespace-nowrap">{batch.type}</td>
                      <td className="max-w-[16rem] truncate py-2">{batch.item}</td>
                      <td className="py-2 whitespace-nowrap">{batch.qty}</td>
                      <td className="max-w-[10rem] truncate py-2">{batch.from}</td>
                      <td className="max-w-[10rem] truncate py-2">{batch.to}</td>
                      <td className="max-w-[10rem] truncate py-2">{batch.site || "—"}</td>
                      <td className="py-2 whitespace-nowrap">{batch.by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
      {open ? (
        <Dialog title={open.type} onClose={() => setOpen(null)}>
          <div className="grid gap-3 text-sm">
            <p className="text-ink-soft">{open.when}</p>
            <p>
              <span className="text-ink-soft">From: </span>
              {open.from}
            </p>
            <p>
              <span className="text-ink-soft">To: </span>
              {open.to}
            </p>
            {open.site ? (
              <p>
                <span className="text-ink-soft">Site: </span>
                {open.site}
              </p>
            ) : null}
            <p>
              <span className="text-ink-soft">By: </span>
              {open.by}
            </p>
            {open.note ? <p>{open.note}</p> : null}
            <div>
              <p className="font-medium">Equipment</p>
              <ul className="mt-2 grid gap-2">
                {open.lines.map((line) => (
                  <li key={line.id}>
                    <p>
                      {line.quantity} × {line.name}
                    </p>
                    {line.serials.map((serial) => (
                      <p key={serial} className="font-mono text-xs text-ink-soft">
                        {serial}
                      </p>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setOpen(null)} className={quietButton}>
                Close
              </button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

export function JobHistory({ jobs, empty = "No closed jobs yet." }: { jobs: HistoryJobRow[]; empty?: string }) {
  const [open, setOpen] = useState<HistoryJobRow | null>(null);
  const days = byDay(jobs);
  if (jobs.length === 0) return <Empty>{empty}</Empty>;
  return (
    <>
      <div className="grid gap-5 md:hidden">
        {days.map((group) => (
          <section key={group.day}>
            <h2 className="mb-2 text-sm font-semibold">{group.label}</h2>
            <ul className="grid gap-3">
              {group.rows.map((job) => (
                <li key={job.id}>
                  <button type="button" onClick={() => setOpen(job)} className="w-full rounded-lg border border-line px-3 py-3 text-left text-sm hover:bg-paper">
                    <p className="break-words font-medium">{job.title}</p>
                    <p className="mt-1 truncate text-ink-soft">
                      {job.kind} · {job.status} · {job.account}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="hidden md:block">
        {days.map((group) => (
          <section key={group.day} className="mt-5 first:mt-0">
            <h2 className="mb-2 text-sm font-semibold">{group.label}</h2>
            <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-ink-soft">
            <tr>
              <th className="py-2 font-medium">When</th>
              <th className="py-2 font-medium">Job</th>
              <th className="py-2 font-medium">Account</th>
              <th className="py-2 font-medium">Status</th>
              <th className="py-2 font-medium">By</th>
            </tr>
          </thead>
          <tbody>
            {group.rows.map((job) => (
              <tr key={job.id} className="cursor-pointer border-t border-line hover:bg-paper" onClick={() => setOpen(job)}>
                <td className="py-2 whitespace-nowrap">{job.when}</td>
                <td className="max-w-[18rem] break-words py-2">{job.title}</td>
                <td className="py-2 font-mono whitespace-nowrap">{job.account}</td>
                <td className="py-2 whitespace-nowrap">{job.status}</td>
                <td className="py-2 whitespace-nowrap">{job.by}</td>
              </tr>
            ))}
          </tbody>
        </table>
            </div>
          </section>
        ))}
      </div>
      {open ? (
        <Dialog title={open.title} onClose={() => setOpen(null)}>
          <div className="grid gap-3 text-sm">
            <p className="text-ink-soft">
              {open.kind} · {open.detailWhen}
            </p>
            <p>
              <span className="text-ink-soft">Customer: </span>
              {open.customer}
            </p>
            {open.contact ? (
              <p>
                <span className="text-ink-soft">Contact: </span>
                {open.contact}
              </p>
            ) : null}
            <p>
              <span className="text-ink-soft">Technician: </span>
              {open.technician}
            </p>
            <p>
              <span className="text-ink-soft">Status: </span>
              <span className={open.done ? "font-medium text-emerald-500" : open.cancelled ? "font-medium text-danger" : ""}>{open.status}</span>
            </p>
            {open.by !== open.technician ? (
              <p>
                <span className="text-ink-soft">By: </span>
                {open.by}
              </p>
            ) : null}
            {open.note ? <p className="whitespace-pre-wrap">{open.note}</p> : null}
            <div>
              <p className="font-medium">Equipment</p>
              {open.items.length === 0 ? (
                <p className="mt-1 text-ink-soft">None required</p>
              ) : (
                <ul className="mt-2 grid gap-2">
                  {open.items.map((item) => (
                    <li key={item.id}>
                      {item.quantity} × {item.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setOpen(null)} className={quietButton}>
                Close
              </button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-5 text-ink shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

const quietButton = "inline-flex items-center justify-center rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink";

function byDay<T extends { day: string; dayLabel: string }>(rows: T[]) {
  const groups: { day: string; label: string; rows: T[] }[] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last?.day === row.day) last.rows.push(row);
    else groups.push({ day: row.day, label: row.dayLabel, rows: [row] });
  }
  return groups;
}
