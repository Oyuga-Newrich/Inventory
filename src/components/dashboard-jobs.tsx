"use client";

import { useState } from "react";
import type { JobKind, JobPriority, JobStatus, TrackingMode } from "@prisma/client";
import Link from "next/link";
import { addCustomerNow } from "@/actions/catalog";
import { AccountPick, type PickHost } from "@/components/account-pick";
import { ChoiceField } from "@/components/choice-field";
import { completeJob, updateJob } from "@/actions/jobs";
import { CallCustomer, callPhone } from "@/components/call-customer";
import { JobMark, attentionClass } from "@/components/job-mark";
import { RescheduleForm } from "@/components/reschedule-form";
import { SubmitButton } from "@/components/submit-button";
import { TitleInput } from "@/components/title-input";
import { Field } from "@/components/ui";
import { dayFromKey, formatInvoiceAmount, formatMinute, isInvoiceJob } from "@/lib/jobs";
import { JOB_KIND_LABEL, JOB_PRIORITY_LABEL, JOB_STATUS_LABEL } from "@/lib/labels";

export type DashboardJob = {
  id: string;
  title: string;
  kind: JobKind;
  priority: JobPriority;
  status: JobStatus;
  day: string;
  startMinute: number;
  customerId: string | null;
  hotspotId: string | null;
  customerName: string;
  customerPhone: string;
  contactPhone: string;
  location: string;
  place: string;
  assigneeId: string | null;
  assigneeName: string;
  invoiceAmount: number;
  items: { id: string; productId: string; productName: string; quantity: number; tracking: TrackingMode; onHand: number }[];
};

type CustomerOption = { id: string; name: string; accountNumber: string; location: string };
type PersonOption = { id: string; name: string };
type ProductOption = { id: string; name: string };

const KINDS = ["INSTALLATION", "SUPPORT", "SURVEY", "PICKUP", "OUTAGE", "OTHER"] as const;

const SCHEDULE_PRIORITIES = [
  { value: "NORMAL", label: "Normal" },
  { value: "URGENT", label: "Urgent" },
];

function priorityChoices(current: JobPriority) {
  if (current === "NORMAL" || current === "URGENT") return SCHEDULE_PRIORITIES;
  return [{ value: current, label: JOB_PRIORITY_LABEL[current] }, ...SCHEDULE_PRIORITIES];
}

export function WeekJobs({
  today,
  earlierJobs,
  todayJobs,
  laterJobs,
  canEdit = false,
  customers = [],
  hosts = [],
  people = [],
  products = [],
}: {
  today: string;
  earlierJobs: DashboardJob[];
  todayJobs: DashboardJob[];
  laterJobs: DashboardJob[];
  canEdit?: boolean;
  customers?: CustomerOption[];
  hosts?: PickHost[];
  people?: PersonOption[];
  products?: ProductOption[];
}) {
  const [open, setOpen] = useState<DashboardJob | null>(null);
  const [editing, setEditing] = useState<DashboardJob | null>(null);
  const hasOpen = [...earlierJobs, ...todayJobs, ...laterJobs].some((job) => job.status !== "DONE");
  const earlier = highlightJobs(earlierJobs, hasOpen);
  const todayList = highlightJobs(todayJobs, hasOpen);
  const later = highlightJobs(laterJobs, hasOpen);
  return (
    <section className="mb-6 overflow-hidden rounded-xl border border-line bg-card">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <h2 className="font-semibold">Jobs</h2>
        <Link href={`/schedule?week=${today}`} className="text-sm font-medium text-pine">
          Open week
        </Link>
      </div>
      <div className="grid border-t border-line lg:grid-cols-3">
        <JobColumn title="Earlier" empty="No earlier jobs." jobs={earlier.shown} note={earlier.note} resting={earlier.resting} showDay onOpen={setOpen} />
        <JobColumn
          title="Today"
          empty="Nothing scheduled today."
          jobs={todayList.shown}
          note={todayList.note}
          resting={todayList.resting}
          showDay
          onOpen={setOpen}
          className="border-t border-line lg:border-t-0 lg:border-l"
        />
        <JobColumn
          title="Later this week"
          empty="Nothing else this week."
          jobs={later.shown}
          note={later.note}
          resting={later.resting}
          showDay
          onOpen={setOpen}
          className="border-t border-line lg:border-t-0 lg:border-l"
        />
      </div>
      {open ? (
        <JobDialog
          job={open}
          canEdit={canEdit}
          onClose={() => setOpen(null)}
          onEdit={() => {
            setEditing(open);
            setOpen(null);
          }}
        />
      ) : null}
      {editing ? (
        <EditJobDialog
          job={editing}
          customers={customers}
          hosts={hosts}
          people={people}
          products={products}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </section>
  );
}

function JobColumn({
  title,
  empty,
  jobs,
  note = "",
  resting = "",
  showDay = false,
  className = "",
  onOpen,
}: {
  title: string;
  empty: string;
  jobs: DashboardJob[];
  note?: string;
  resting?: string;
  showDay?: boolean;
  className?: string;
  onOpen: (job: DashboardJob) => void;
}) {
  return (
    <div className={`px-4 py-3 ${className}`}>
      <h3 className="text-sm text-ink-soft">{title}</h3>
      {jobs.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">{resting || empty}</p>
      ) : (
        <ul className="mt-2 grid gap-1">
          {jobs.map((job) => {
            const detail = [job.customerName || "No customer", job.place, job.assigneeName || "Unassigned"].filter(Boolean).join(" · ");
            const short = !isInvoiceJob(job.title) && job.items.some((item) => item.quantity > item.onHand);
            return (
              <li key={job.id}>
                <button type="button" onClick={() => onOpen(job)} className={`block w-full rounded-md border-l-4 px-2 py-2 text-left hover:bg-paper ${attentionClass(job) || "border-l-transparent"}`}>
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 font-medium">
                        <JobMark title={job.title} priority={job.priority} status={job.status} />
                        {job.invoiceAmount > 0 ? <span className="font-semibold">{formatInvoiceAmount(job.invoiceAmount)}</span> : null}
                        <span>
                          {showDay ? `${weekdayLabel(job.day)} ` : ""}
                          {formatMinute(job.startMinute)} {job.title || JOB_KIND_LABEL[job.kind]}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-soft">
                        {JOB_KIND_LABEL[job.kind]} · {detail}
                      </span>
                    </span>
                    <StatusPill status={job.status} short={short} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {note ? <p className="mt-2 text-xs text-ink-soft">{note}</p> : null}
    </div>
  );
}

const HIGHLIGHT_LIMIT = 3;

function highlightJobs(jobs: DashboardJob[], hasOpen: boolean) {
  const open = jobs.filter((job) => job.status !== "DONE");
  const finished = jobs.length - open.length;
  const pool = hasOpen ? open : jobs;
  const shown = [...pool].sort(hasOpen ? compareOpen : compareDone).slice(0, HIGHLIGHT_LIMIT);
  const moreOpen = Math.max(0, open.length - shown.filter((job) => job.status !== "DONE").length);
  const resting = shown.length === 0 && finished > 0 ? finishedLine(finished) : "";
  const notes: string[] = [];
  if (moreOpen > 0) notes.push(moreOpen === 1 ? "1 more that needs attention" : `${moreOpen} more that need attention`);
  if (shown.length > 0 && hasOpen && finished > 0) notes.push(finishedLine(finished).replace(/\.$/, ""));
  if (!hasOpen && jobs.length > shown.length) {
    const more = jobs.length - shown.length;
    notes.push(more === 1 ? "1 more on the week" : `${more} more on the week`);
  }
  return { shown, note: notes.join(" · "), resting };
}

function finishedLine(count: number) {
  return count === 1 ? "1 finished job is on the week." : `${count} finished jobs are on the week.`;
}

function attentionRank(job: DashboardJob) {
  if (job.priority === "URGENT") return 0;
  if (isInvoiceJob(job.title)) return 1;
  return 2;
}

function compareOpen(a: DashboardJob, b: DashboardJob) {
  return attentionRank(a) - attentionRank(b) || a.day.localeCompare(b.day) || a.startMinute - b.startMinute;
}

function compareDone(a: DashboardJob, b: DashboardJob) {
  return attentionRank(a) - attentionRank(b) || b.day.localeCompare(a.day) || b.startMinute - a.startMinute;
}

function JobDialog({
  job,
  canEdit,
  onClose,
  onEdit,
}: {
  job: DashboardJob;
  canEdit: boolean;
  onClose: () => void;
  onEdit: () => void;
}) {
  const invoice = isInvoiceJob(job.title);
  const shortItem = invoice ? undefined : job.items.find((item) => item.quantity > item.onHand);
  const serialItem = job.items.find((item) => item.tracking === "SERIAL");
  const customerLine = job.place ? `${job.customerName || "No customer"} · ${job.place}` : job.customerName || "No customer";
  const title = job.title || JOB_KIND_LABEL[job.kind];
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-5 text-ink shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 className="break-words text-base font-semibold">{title}</h2>
        <div className="mt-4 grid gap-3 text-sm">
          <p className="flex flex-wrap items-center gap-2 text-ink-soft">
            <JobMark title={job.title} priority={job.priority} status={job.status} />
            <span>
              {JOB_KIND_LABEL[job.kind]} · {whenLabel(job.day)} at {formatMinute(job.startMinute)}
            </span>
            {job.invoiceAmount > 0 ? <span className="font-semibold text-ink">{formatInvoiceAmount(job.invoiceAmount)}</span> : null}
          </p>
          <p>
            <span className="text-ink-soft">Customer: </span>
            {customerLine}
          </p>
          {job.contactPhone ? (
            <p>
              <span className="text-ink-soft">Contact: </span>
              {job.contactPhone}
            </p>
          ) : null}
          {callPhone(job) ? <CallCustomer phone={callPhone(job)} /> : null}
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
                    {invoice ? null : <span className="shrink-0 rounded-full bg-pine/10 px-2 py-0.5 text-xs text-pine">{item.onHand} in stock</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {invoice && job.items.length > 0 ? <p className="text-ink-soft">Recorded on the visit. Completing this does not take stock again.</p> : null}
          {shortItem ? (
            <p className="rounded-md bg-amber/15 px-3 py-2 text-amber">Not enough stock for {shortItem.productName}. Receive more before completing.</p>
          ) : null}
          {serialItem && !shortItem && !invoice ? (
            <p className="text-ink-soft">{serialItem.productName} is tracked by serial number and is dispatched from the Dispatch page.</p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={quietButton}>
              Close
            </button>
            {canEdit && invoice && (job.status === "SCHEDULED" || job.status === "ON_SITE") ? (
              <form action={completeJob}>
                <input type="hidden" name="returnTo" value="/dashboard" />
                <input type="hidden" name="jobId" value={job.id} />
                <SubmitButton>Complete</SubmitButton>
              </form>
            ) : null}
            {canEdit && (job.status === "SCHEDULED" || job.status === "ON_SITE") ? (
              <button type="button" onClick={onEdit} className={quietButton}>
                Edit
              </button>
            ) : null}
          </div>
          {canEdit ? (
            <RescheduleForm
              jobId={job.id}
              day={job.day}
              startMinute={job.startMinute}
              fieldClass={fieldClass}
              returnTo="/dashboard"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function EditJobDialog({
  job,
  customers,
  hosts,
  people,
  products,
  onClose,
}: {
  job: DashboardJob;
  customers: CustomerOption[];
  hosts: PickHost[];
  people: PersonOption[];
  products: ProductOption[];
  onClose: () => void;
}) {
  const [customerOptions, setCustomerOptions] = useState(customers);
  const [customerId, setCustomerId] = useState(job.customerId ?? "");
  const [hotspotId, setHotspotId] = useState(job.hotspotId ?? "");
  const [contactPhone, setContactPhone] = useState(job.contactPhone);
  const [location, setLocation] = useState(job.location || job.place);
  const [rows, setRows] = useState(job.items.map((item) => ({ key: item.id, productId: item.productId, quantity: String(item.quantity) })));
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerError, setCustomerError] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  function chooseParty(next: { customerId: string; hotspotId: string }) {
    const previousCustomer = customerOptions.find((customer) => customer.id === customerId);
    const previousHost = hosts.find((host) => host.id === hotspotId);
    const previousLocation = previousCustomer?.location ?? previousHost?.location ?? "";
    const previousPhone = previousHost?.phone ?? "";
    const customer = customerOptions.find((item) => item.id === next.customerId);
    const host = hosts.find((item) => item.id === next.hotspotId);
    setCustomerId(next.customerId);
    setHotspotId(next.hotspotId);
    setLocation((current) => {
      if (!current || current === previousLocation) return customer?.location || host?.location || "";
      return current;
    });
    setContactPhone((current) => {
      if (host && (!current || current === previousPhone)) return host.phone;
      if (!host && previousPhone && current === previousPhone) return "";
      return current;
    });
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
          : [...current, result].sort((a, b) => a.accountNumber.localeCompare(b.accountNumber)),
      );
      setCustomerId(result.id);
      setHotspotId("");
      if (result.location) setLocation(result.location);
      setAddingCustomer(false);
      setCustomerName("");
      setAccountNumber("");
      setCustomerPhone("");
    } finally {
      setSavingCustomer(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit job"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-5 text-ink shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 className="text-base font-semibold">Edit job</h2>
        <form action={updateJob} className="mt-4 grid gap-3">
          <input type="hidden" name="returnTo" value="/dashboard" />
          <input type="hidden" name="jobId" value={job.id} />
          <Field label="Title">
            <TitleInput defaultValue={job.title} placeholder="e.g. Client requesting extra router" className={fieldClass} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <ChoiceField name="kind" label="Type" defaultValue={job.kind} options={KINDS.map((kind) => ({ value: kind, label: JOB_KIND_LABEL[kind] }))} />
            </Field>
            <Field label="Customer">
              <AccountPick customers={customerOptions} hosts={hosts} customerId={customerId} hotspotId={hotspotId} onChange={chooseParty} className={fieldClass} />
              <button type="button" onClick={() => { setAddingCustomer((current) => !current); setCustomerError(""); }} className="mt-1.5 text-sm text-pine">
                {addingCustomer ? "Cancel" : "+ New customer"}
              </button>
            </Field>
          </div>
          <Field label="Location">
            <input name="location" required value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Kitengela, Acacia Road, opposite Naivas" className={fieldClass} />
          </Field>
          <Field label="Contact number">
            <input name="contactPhone" value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} placeholder="07..." className={fieldClass} />
          </Field>
          <p className="-mt-1 text-xs text-ink-soft">Optional. A number to reach when the customer is not available.</p>
          {addingCustomer ? (
            <div className="grid gap-2 rounded-md border border-line bg-paper p-3">
              <p className="text-sm font-medium">New customer</p>
              <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Name" aria-label="Customer name" className={fieldClass} autoFocus />
              <div className="grid grid-cols-2 gap-2">
                <input value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} placeholder="Account number" aria-label="Account number" className={fieldClass} />
                <input value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="Phone" aria-label="Phone" className={fieldClass} />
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
              <input type="date" name="scheduledOn" required defaultValue={job.day} className={fieldClass} />
            </Field>
            <Field label="Time">
              <input type="time" name="startTime" required defaultValue={formatMinute(job.startMinute)} className={fieldClass} />
            </Field>
          </div>
          <Field label="Priority">
            <ChoiceField name="priority" label="Priority" defaultValue={job.priority} options={priorityChoices(job.priority)} />
          </Field>
          <Field label="Technician">
            <ChoiceField
              name="assigneeId"
              label="Technician"
              defaultValue={job.assigneeId ?? ""}
              options={[{ value: "", label: "Unassigned" }, ...people.map((person) => ({ value: person.id, label: person.name }))]}
            />
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">Equipment needed</p>
            <div className="grid gap-2">
              {rows.map((row) => (
                <div key={row.key} className="flex items-center gap-2">
                  <ChoiceField
                    name="itemProductId"
                    label="Equipment"
                    value={row.productId}
                    onChange={(next) => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, productId: next } : item)))}
                    className="min-w-0 flex-1"
                    options={[{ value: "", label: "Choose a product" }, ...products.map((product) => ({ value: product.id, label: product.name }))]}
                  />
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
            <button type="button" onClick={onClose} className={quietButton}>
              Cancel
            </button>
            <SubmitButton>Save</SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );
}

function StatusPill({ status, short }: { status: keyof typeof JOB_STATUS_LABEL; short: boolean }) {
  const shortOnStock = short && status !== "DONE" && status !== "CANCELLED";
  const label = shortOnStock ? "Short on stock" : JOB_STATUS_LABEL[status];
  const tone = shortOnStock ? "border-amber/40 text-amber" : status === "DONE" || status === "ON_SITE" ? "border-pine/40 text-pine" : "border-line text-ink-soft";
  return <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs ${tone}`}>{label}</span>;
}

function StatusText({ status, short }: { status: JobStatus; short: boolean }) {
  if (short && status !== "DONE" && status !== "CANCELLED") return <span className="font-medium text-amber">Short on stock</span>;
  if (status === "DONE") return <span className="font-medium text-emerald-500">Done</span>;
  if (status === "ON_SITE") return <span className="font-medium text-pine">In progress</span>;
  return <span className="text-ink-soft">{JOB_STATUS_LABEL[status]}</span>;
}

function weekdayLabel(key: string) {
  const date = dayFromKey(key);
  const name = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(date);
  return `${name} ${date.getUTCDate()}`;
}

function whenLabel(key: string) {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(dayFromKey(key));
}

const controlClass = "rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-pine";
const fieldClass = `w-full ${controlClass}`;
const quietButton = "inline-flex items-center justify-center rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink";
