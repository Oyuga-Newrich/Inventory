"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { JobKind, JobStatus, TrackingMode } from "@prisma/client";
import { addCustomerNow } from "@/actions/catalog";
import { CallCustomer } from "@/components/call-customer";
import { completeJob, createJob, progressJob, updateJob } from "@/actions/jobs";
import { SubmitButton } from "@/components/submit-button";
import { Field } from "@/components/ui";
import { dayFromKey, formatMinute, shiftDayKey } from "@/lib/jobs";
import { JOB_KIND_LABEL, JOB_STATUS_LABEL } from "@/lib/labels";

export type BoardJob = {
  id: string;
  title: string;
  kind: JobKind;
  status: JobStatus;
  day: string;
  startMinute: number;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  location: string;
  place: string;
  assigneeId: string | null;
  assigneeName: string;
  vehicleId: string | null;
  items: {
    id: string;
    productId: string;
    productName: string;
    quantity: number;
    tracking: TrackingMode;
    onHand: number;
  }[];
};

const ACCENT: Record<JobKind, string> = {
  INSTALLATION: "border-l-pine",
  SUPPORT: "border-l-amber",
  SURVEY: "border-l-emerald-500",
  PICKUP: "border-l-kodi-orange",
  OUTAGE: "border-l-danger",
  OTHER: "border-l-ink-soft",
};

const KINDS = ["INSTALLATION", "SUPPORT", "SURVEY", "PICKUP", "OUTAGE", "OTHER"] as const;

export function JobsBoard({
  jobs,
  week,
  view,
  who,
  today,
  canPlan,
  userId,
  customers,
  people,
  products,
}: {
  jobs: BoardJob[];
  week: string;
  view: "week" | "list";
  who: string;
  today: string;
  canPlan: boolean;
  userId: string;
  customers: { id: string; name: string; location: string }[];
  people: { id: string; name: string }[];
  products: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState<BoardJob | null>(null);
  const [draft, setDraft] = useState<BoardJob | "new" | null>(null);
  const [rows, setRows] = useState<{ key: string; productId: string; quantity: string }[]>([]);
  const [customerOptions, setCustomerOptions] = useState(customers);
  const [customerId, setCustomerId] = useState("");
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerError, setCustomerError] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [location, setLocation] = useState("");
  const days = Array.from({ length: 7 }, (_, index) => shiftDayKey(week, index));
  const end = shiftDayKey(week, view === "list" ? 13 : 6);

  function href(next: { week?: string; view?: "week" | "list"; who?: string }) {
    const params = new URLSearchParams();
    params.set("week", next.week ?? week);
    params.set("view", next.view ?? view);
    const person = next.who ?? who;
    if (person !== "all") params.set("who", person);
    return `/schedule?${params.toString()}`;
  }

  function resetCustomerForm() {
    setAddingCustomer(false);
    setSavingCustomer(false);
    setCustomerError("");
    setCustomerName("");
    setAccountNumber("");
    setCustomerPhone("");
  }

  function chooseCustomer(id: string) {
    const previous = customerOptions.find((customer) => customer.id === customerId);
    const next = customerOptions.find((customer) => customer.id === id);
    setCustomerId(id);
    setLocation((current) => {
      if (!current || (previous && current === previous.location)) return next?.location ?? "";
      return current;
    });
  }

  function openEdit(job: BoardJob) {
    setOpen(null);
    setCustomerId(job.customerId ?? "");
    setLocation(job.location || job.place);
    resetCustomerForm();
    setRows(job.items.map((item) => ({ key: item.id, productId: item.productId, quantity: String(item.quantity) })));
    setDraft(job);
  }

  async function saveCustomer() {
    setCustomerError("");
    if (!accountNumber.trim()) {
      setCustomerError("Account number is required");
      return;
    }
    if (!customerPhone.trim()) {
      setCustomerError("Phone is required");
      return;
    }
    setSavingCustomer(true);
    const data = new FormData();
    data.set("name", customerName);
    data.set("accountNumber", accountNumber);
    data.set("phone", customerPhone);
    data.set("location", location);
    try {
      const result = await addCustomerNow(data);
      if (!result.ok) {
        setCustomerError(result.error);
        return;
      }
      setCustomerOptions((current) =>
        current.some((customer) => customer.id === result.id)
          ? current
          : [...current, result].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setCustomerId(result.id);
      if (result.location) setLocation(result.location);
      resetCustomerForm();
    } finally {
      setSavingCustomer(false);
    }
  }

  const visible = jobs.filter((job) => (who === "all" ? true : job.assigneeId === who));
  const listed = [...visible].sort((a, b) => a.day.localeCompare(b.day) || a.startMinute - b.startMinute);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Jobs</h1>
          <p className="mt-1 text-sm text-ink-soft">Schedule installs, repairs and pickups, and book the stock they need.</p>
        </div>
        {canPlan ? (
          <button
            type="button"
            onClick={() => {
              setRows([]);
              setCustomerId("");
              setLocation("");
              resetCustomerForm();
              setDraft("new");
            }}
            className="rounded-lg bg-pine px-4 py-2 text-sm font-medium text-white"
          >
            + Schedule job
          </button>
        ) : null}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-line bg-card p-0.5 text-sm">
            <ViewLink href={href({ view: "week" })} on={view === "week"}>
              Week
            </ViewLink>
            <ViewLink href={href({ view: "list" })} on={view === "list"}>
              List
            </ViewLink>
          </div>
          <select
            aria-label="Technician"
            value={who}
            onChange={(event) => router.push(href({ who: event.target.value }))}
            className="rounded-md border border-line bg-card px-3 py-1.5 text-sm text-ink"
          >
            <option value="all">All technicians</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <NavButton href={href({ week: shiftDayKey(week, -7) })} label="Previous week">
            ‹
          </NavButton>
          <span className="min-w-32 text-center font-medium">{rangeLabel(week, end)}</span>
          <NavButton href={href({ week: shiftDayKey(week, 7) })} label="Next week">
            ›
          </NavButton>
          <NavButton href={href({ week: today })} label="Today">
            Today
          </NavButton>
        </div>
      </div>

      {view === "week" ? (
        <div>
          <div className="flex flex-col gap-2 md:flex-row">
            {days.map((day) => (
              <section key={day} className={`flex min-w-0 flex-col rounded-lg border p-2 md:min-h-72 md:flex-1 ${day === today ? "border-pine" : "border-line"}`}>
                <h2 className={`px-1 text-sm ${day === today ? "font-medium text-pine" : "text-ink-soft"}`}>{weekdayLabel(day)}</h2>
                <div className="mt-2 flex min-w-0 flex-col gap-2">
                  {visible
                    .filter((job) => job.day === day)
                    .map((job) => (
                      <JobCard key={job.id} job={job} onOpen={() => setOpen(job)} />
                    ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line">
          <ul className="md:hidden">
            {listed.length === 0 ? (
              <li className="px-4 py-8 text-sm text-ink-soft">Nothing scheduled.</li>
            ) : (
              listed.map((job) => (
                <li key={job.id} className="border-t border-line first:border-t-0">
                  <button type="button" onClick={() => setOpen(job)} className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left">
                    <span className="min-w-0">
                      <span className="block text-xs text-ink-soft">
                        {whenLabel(job.day)} {formatMinute(job.startMinute)}
                      </span>
                      <span className="mt-0.5 block break-words font-medium">{job.title || JOB_KIND_LABEL[job.kind]}</span>
                      <span className="mt-0.5 block break-words text-xs text-ink-soft">
                        {JOB_KIND_LABEL[job.kind]} · {job.customerName || "No customer"}
                      </span>
                    </span>
                    <StatusPill status={job.status} short={job.items.some((item) => item.quantity > item.onHand)} />
                  </button>
                </li>
              ))
            )}
          </ul>
          <table className="hidden w-full min-w-[40rem] text-left text-sm md:table">
            <thead className="text-xs uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Job</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {listed.length === 0 ? (
                <tr className="border-t border-line">
                  <td colSpan={4} className="px-4 py-8 text-ink-soft">
                    Nothing scheduled.
                  </td>
                </tr>
              ) : (
                listed.map((job) => (
                  <tr
                    key={job.id}
                    className="cursor-pointer border-t border-line hover:bg-card"
                    onClick={() => setOpen(job)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setOpen(job);
                      }
                    }}
                    tabIndex={0}
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-ink-soft">
                      {whenLabel(job.day)} {formatMinute(job.startMinute)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium">{job.title || JOB_KIND_LABEL[job.kind]}</span>
                      <span className="ml-2 text-ink-soft">{JOB_KIND_LABEL[job.kind]}</span>
                    </td>
                    <td className="px-4 py-3">{job.customerName || "No customer"}</td>
                    <td className="px-4 py-3 text-right">
                      <StatusPill status={job.status} short={job.items.some((item) => item.quantity > item.onHand)} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {open ? (
        <Dialog title={open.title || JOB_KIND_LABEL[open.kind]} onClose={() => setOpen(null)}>
          <JobDetail
            job={open}
            week={week}
            who={who}
            view={view}
            canPlan={canPlan}
            canAct={canPlan || !open.assigneeId || open.assigneeId === userId}
            onEdit={() => openEdit(open)}
            onClose={() => setOpen(null)}
          />
        </Dialog>
      ) : null}

      {draft ? (
        <Dialog title={draft === "new" ? "Schedule job" : "Edit job"} onClose={() => { resetCustomerForm(); setDraft(null); }}>
          <form action={draft === "new" ? createJob : updateJob} className="grid gap-3">
            <Keep week={week} who={who} view={view} />
            {draft !== "new" ? <input type="hidden" name="jobId" value={draft.id} /> : null}
            <Field label="Title">
              <input name="title" required defaultValue={draft === "new" ? "" : draft.title} placeholder="e.g. Client requesting extra router" className={fieldClass} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <select name="kind" defaultValue={draft === "new" ? "INSTALLATION" : draft.kind} className={fieldClass}>
                  {KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {JOB_KIND_LABEL[kind]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Customer">
                <select name="customerId" value={customerId} onChange={(event) => chooseCustomer(event.target.value)} className={fieldClass}>
                  <option value="">No customer</option>
                  {customerOptions.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => { setAddingCustomer((open) => !open); setCustomerError(""); }} className="mt-1.5 text-sm text-pine">
                  {addingCustomer ? "Cancel" : "+ New customer"}
                </button>
              </Field>
            </div>
            <Field label="Location">
              <input
                name="location"
                required
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder="e.g. Syokimau"
                className={fieldClass}
              />
            </Field>
            {addingCustomer ? (
              <div
                className="grid gap-2 rounded-md border border-line bg-paper p-3"
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void saveCustomer();
                  }
                }}
              >
                <p className="text-sm font-medium">New customer</p>
                <input
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Name"
                  aria-label="Customer name"
                  className={fieldClass}
                  autoFocus
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={accountNumber}
                    onChange={(event) => setAccountNumber(event.target.value)}
                    placeholder="Account number"
                    aria-label="Account number"
                    className={fieldClass}
                  />
                  <input
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    placeholder="Phone"
                    aria-label="Phone"
                    className={fieldClass}
                  />
                </div>
                {customerError ? <p className="text-sm text-danger">{customerError}</p> : null}
                <div className="flex justify-end">
                  <button type="button" onClick={saveCustomer} disabled={savingCustomer} className="rounded-md bg-pine px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60">
                    {savingCustomer ? "Adding..." : "Add customer"}
                  </button>
                </div>
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date">
                <input type="date" name="scheduledOn" required defaultValue={draft === "new" ? today : draft.day} className={fieldClass} />
              </Field>
              <Field label="Time">
                <input type="time" name="startTime" required defaultValue={draft === "new" ? "09:00" : formatMinute(draft.startMinute)} className={fieldClass} />
              </Field>
            </div>
            <Field label="Technician">
              <select name="assigneeId" defaultValue={draft === "new" ? "" : (draft.assigneeId ?? "")} className={fieldClass}>
                <option value="">Unassigned</option>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-medium">Equipment needed</p>
              <div className="grid gap-2">
                {rows.map((row) => (
                  <div key={row.key} className="flex items-center gap-2">
                    <select
                      name="itemProductId"
                      value={row.productId}
                      onChange={(event) => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, productId: event.target.value } : item)))}
                      className={`${controlClass} min-w-0 flex-1`}
                    >
                      <option value="">Choose a product</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                    <input
                      name="itemQuantity"
                      type="number"
                      min={1}
                      value={row.quantity}
                      onChange={(event) => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, quantity: event.target.value } : item)))}
                      className={`${controlClass} w-16 shrink-0`}
                      aria-label="Quantity"
                    />
                    <button type="button" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))} className="text-sm text-ink-soft">
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setRows((current) => [...current, { key: `row-${current.length}-${Date.now()}`, productId: "", quantity: "1" }])}
                className="mt-2 text-sm text-pine"
              >
                + Add item
              </button>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDraft(null)} className={quietButton}>
                Cancel
              </button>
              <SubmitButton>Save</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}
    </div>
  );
}

function JobCard({ job, onOpen }: { job: BoardJob; onOpen: () => void }) {
  const short = job.items.some((item) => item.quantity > item.onHand);
  const who = firstName(job.assigneeName) || "Unassigned";
  return (
    <button type="button" onClick={onOpen} className={`flex w-full min-w-0 flex-col rounded-md border border-line border-l-4 bg-card px-2 py-2 text-left ${ACCENT[job.kind]}`}>
      <p className="break-words text-sm font-medium">
        {formatMinute(job.startMinute)} {job.title || JOB_KIND_LABEL[job.kind]}
      </p>
      <p className="mt-0.5 break-words text-xs text-ink-soft">
        {job.customerName || "No customer"}
        {job.place ? ` · ${job.place}` : ""} · {who}
      </p>
      {short ? <p className="mt-1 text-xs font-medium text-amber">Short on stock</p> : null}
    </button>
  );
}

function JobDetail({
  job,
  week,
  who,
  view,
  canPlan,
  canAct,
  onEdit,
  onClose,
}: {
  job: BoardJob;
  week: string;
  who: string;
  view: "week" | "list";
  canPlan: boolean;
  canAct: boolean;
  onEdit: () => void;
  onClose: () => void;
}) {
  const shortItem = job.items.find((item) => item.quantity > item.onHand);
  const serialItem = job.items.find((item) => item.tracking === "SERIAL");
  const openJob = job.status === "SCHEDULED" || job.status === "ON_SITE";
  const customerLine = job.place ? `${job.customerName || "No customer"} · ${job.place}` : job.customerName || "No customer";
  return (
    <div className="grid gap-3 text-sm">
      <p className="text-ink-soft">
        {JOB_KIND_LABEL[job.kind]} · {whenLabel(job.day)} at {formatMinute(job.startMinute)}
      </p>
      <p>
        <span className="text-ink-soft">Customer: </span>
        {customerLine}
      </p>
      {job.customerPhone ? <CallCustomer phone={job.customerPhone} /> : null}
      <p>
        <span className="text-ink-soft">Technician: </span>
        {job.assigneeName || "Unassigned"}
      </p>
      <p>
        <span className="text-ink-soft">Status: </span>
        <StatusText status={job.status} short={Boolean(shortItem)} />
      </p>
      <div>
        <p className="font-medium">Equipment</p>
        {job.items.length === 0 ? (
          <p className="mt-1 text-ink-soft">None required</p>
        ) : (
          <ul className="mt-2 grid gap-2">
            {job.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3">
                <span>
                  {item.quantity} × {item.productName}
                </span>
                <span className="shrink-0 rounded-full bg-pine/10 px-2 py-0.5 text-xs text-pine">{item.onHand} in stock</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {shortItem ? (
        <p className="rounded-md bg-amber/15 px-3 py-2 text-amber">Not enough stock for {shortItem.productName}. Receive more before completing.</p>
      ) : null}
      {serialItem && !shortItem ? (
        <p className="text-ink-soft">{serialItem.productName} is tracked by serial number and is issued from the Issue page.</p>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" className={quietButton} onClick={onClose}>
          Close
        </button>
        {canPlan && openJob ? (
          <button type="button" className={quietButton} onClick={onEdit}>
            Edit
          </button>
        ) : null}
        {canPlan && openJob ? (
          <form action={progressJob}>
            <Keep week={week} who={who} view={view} />
            <input type="hidden" name="jobId" value={job.id} />
            <input type="hidden" name="status" value="CANCELLED" />
            <input type="hidden" name="confirm" value="yes" />
            <SubmitButton tone="danger">Cancel job</SubmitButton>
          </form>
        ) : null}
        {canAct && job.status === "SCHEDULED" ? (
          <form action={progressJob}>
            <Keep week={week} who={who} view={view} />
            <input type="hidden" name="jobId" value={job.id} />
            <input type="hidden" name="status" value="ON_SITE" />
            <SubmitButton>Start job</SubmitButton>
          </form>
        ) : null}
        {canAct && job.status === "ON_SITE" ? (
          <form action={completeJob}>
            <Keep week={week} who={who} view={view} />
            <input type="hidden" name="jobId" value={job.id} />
            <SubmitButton disabled={!job.vehicleId && (Boolean(shortItem) || Boolean(serialItem))}>
              {job.vehicleId ? "Complete job" : "Complete and issue stock"}
            </SubmitButton>
          </form>
        ) : null}
      </div>
    </div>
  );
}

function StatusPill({ status, short }: { status: JobStatus; short: boolean }) {
  const shortOnStock = short && status !== "DONE" && status !== "CANCELLED";
  const label = shortOnStock ? "Short on stock" : JOB_STATUS_LABEL[status];
  const tone = shortOnStock
    ? "border-amber/40 text-amber"
    : status === "DONE" || status === "ON_SITE"
      ? "border-pine/40 text-pine"
      : "border-line text-ink-soft";
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs ${tone}`}>{label}</span>;
}

function StatusText({ status, short }: { status: JobStatus; short: boolean }) {
  if (short && status !== "DONE" && status !== "CANCELLED") return <span className="font-medium text-amber">Short on stock</span>;
  if (status === "DONE") return <span className="font-medium text-emerald-500">Done</span>;
  if (status === "ON_SITE") return <span className="font-medium text-pine">In progress</span>;
  return <span className="text-ink-soft">{JOB_STATUS_LABEL[status]}</span>;
}

function Keep({ week, who, view }: { week: string; who: string; view: string }) {
  return (
    <>
      <input type="hidden" name="returnTo" value="/schedule" />
      <input type="hidden" name="keep_week" value={week} />
      <input type="hidden" name="keep_who" value={who} />
      <input type="hidden" name="keep_view" value={view} />
    </>
  );
}

function ViewLink({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <a href={href} className={`rounded-md px-3 py-1.5 ${on ? "bg-pine text-white" : "text-ink-soft"}`}>
      {children}
    </a>
  );
}

function NavButton({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <a href={href} aria-label={label} className="rounded-md border border-line bg-card px-3 py-1.5 text-ink">
      {children}
    </a>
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

function weekdayLabel(key: string) {
  const date = dayFromKey(key);
  const name = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(date);
  return `${name} ${date.getUTCDate()}`;
}

function rangeLabel(start: string, end: string) {
  const format = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${format.format(dayFromKey(start))} – ${format.format(dayFromKey(end))}`;
}

function whenLabel(key: string) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(dayFromKey(key));
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? "";
}

const controlClass = "rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-pine";
const fieldClass = `w-full ${controlClass}`;
const quietButton = "inline-flex items-center justify-center rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink";
