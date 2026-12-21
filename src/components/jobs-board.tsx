"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { JobKind, JobPriority, JobStatus, TrackingMode } from "@prisma/client";
import { addCustomerNow } from "@/actions/catalog";
import { AccountPick, type PickHost } from "@/components/account-pick";
import { ChoiceField } from "@/components/choice-field";
import { CallCustomer, callPhone } from "@/components/call-customer";
import { JobMark, attentionClass } from "@/components/job-mark";
import { completeJob, createJob, progressJob, updateJob } from "@/actions/jobs";
import { SubmitButton } from "@/components/submit-button";
import { TitleInput } from "@/components/title-input";
import { Field } from "@/components/ui";
import { dayFromKey, formatInvoiceAmount, formatMinute, isInvoiceJob, shiftDayKey } from "@/lib/jobs";
import { JOB_KIND_LABEL, JOB_PRIORITY_LABEL, JOB_STATUS_LABEL } from "@/lib/labels";

export type BoardJob = {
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
  vehicleId: string | null;
  invoiceAmount: number;
  items: {
    id: string;
    productId: string;
    productName: string;
    quantity: number;
    tracking: TrackingMode;
    onHand: number;
  }[];
};

export type EquipmentSources = {
  warehouses: { id: string; name: string }[];
  vehicles: { id: string; plate: string }[];
  balances: { productId: string; holderType: "WAREHOUSE" | "VEHICLE"; holderId: string; quantity: number }[];
  serials: { id: string; serialNumber: string; productId: string; warehouseId: string | null; vehicleId: string | null }[];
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

const SCHEDULE_PRIORITIES = [
  { value: "NORMAL", label: "Normal" },
  { value: "URGENT", label: "Urgent" },
];

function priorityChoices(current: JobPriority) {
  if (current === "NORMAL" || current === "URGENT") return SCHEDULE_PRIORITIES;
  return [{ value: current, label: JOB_PRIORITY_LABEL[current] }, ...SCHEDULE_PRIORITIES];
}

const JOB_FILTERS = [
  { value: "all", label: "All jobs" },
  { value: "invoice", label: "Invoices" },
  { value: "urgent", label: "Urgent" },
  { value: "ON_SITE", label: "In progress" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "DONE", label: "Done" },
  ...KINDS.map((kind) => ({ value: kind, label: JOB_KIND_LABEL[kind] })),
];

export function JobsBoard({
  jobs,
  week,
  view,
  who,
  show,
  q,
  today,
  canPlan,
  userId,
  customers,
  hosts,
  people,
  products,
  sources,
}: {
  jobs: BoardJob[];
  week: string;
  view: "week" | "list";
  who: string;
  show: string;
  q: string;
  today: string;
  canPlan: boolean;
  userId: string;
  customers: { id: string; name: string; accountNumber: string; location: string }[];
  hosts: PickHost[];
  people: { id: string; name: string }[];
  products: { id: string; name: string }[];
  sources: EquipmentSources;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<BoardJob | null>(null);
  const [draft, setDraft] = useState<BoardJob | "new" | null>(null);
  const [rows, setRows] = useState<{ key: string; productId: string; quantity: string }[]>([]);
  const [customerOptions, setCustomerOptions] = useState(customers);
  const [customerId, setCustomerId] = useState("");
  const [hotspotId, setHotspotId] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerError, setCustomerError] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [location, setLocation] = useState("");
  const days = Array.from({ length: 7 }, (_, index) => shiftDayKey(week, index));
  const end = shiftDayKey(week, view === "list" ? 13 : 6);

  const filter = JOB_FILTERS.some((item) => item.value === show) ? show : "all";

  function href(next: { week?: string; view?: "week" | "list"; who?: string; show?: string; q?: string }) {
    const params = new URLSearchParams();
    params.set("week", next.week ?? week);
    params.set("view", next.view ?? view);
    const person = next.who ?? who;
    if (person !== "all") params.set("who", person);
    const shown = next.show ?? filter;
    if (shown !== "all") params.set("show", shown);
    const customer = next.q !== undefined ? next.q : q;
    if (customer) params.set("q", customer);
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

  function openEdit(job: BoardJob) {
    setOpen(null);
    setCustomerId(job.customerId ?? "");
    setHotspotId(job.hotspotId ?? "");
    setContactPhone(job.contactPhone);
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
          : [...current, result].sort((a, b) => a.accountNumber.localeCompare(b.accountNumber)),
      );
      setCustomerId(result.id);
      setHotspotId("");
      if (result.location) setLocation(result.location);
      resetCustomerForm();
    } finally {
      setSavingCustomer(false);
    }
  }

  const forPerson = jobs.filter((job) => (who === "all" ? true : job.assigneeId === who));
  const visible = forPerson.filter((job) => matchesJobFilter(job, filter));
  const listed = [...visible].sort((a, b) => a.day.localeCompare(b.day) || a.startMinute - b.startMinute);
  const layout = q ? "list" : view;
  const emptyCopy = q && forPerson.length === 0 ? "No jobs for this customer." : filter === "all" && who === "all" && !q ? "Nothing scheduled." : "Nothing matches this filter.";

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
              setHotspotId("");
              setContactPhone("");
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
          <ChoiceField
            label="Technician"
            value={who}
            onChange={(next) => router.push(href({ who: next }))}
            className="w-full sm:w-48"
            options={[{ value: "all", label: "All technicians" }, ...people.map((person) => ({ value: person.id, label: person.name }))]}
          />
          <ChoiceField
            label="Show"
            value={filter}
            onChange={(next) => router.push(href({ show: next }))}
            className="w-full sm:w-44"
            options={JOB_FILTERS}
          />
          <form action="/schedule" method="get" className="flex w-full items-center gap-2 sm:w-auto">
            <input type="hidden" name="week" value={week} />
            <input type="hidden" name="view" value={view} />
            {who !== "all" ? <input type="hidden" name="who" value={who} /> : null}
            {filter !== "all" ? <input type="hidden" name="show" value={filter} /> : null}
            <input
              name="q"
              defaultValue={q}
              placeholder="Search customer"
              aria-label="Search by customer"
              autoComplete="off"
              className="w-full rounded-md border border-line bg-card px-3 py-2.5 text-base text-ink outline-none placeholder:text-ink-soft focus:border-pine sm:w-52 md:py-2 md:text-sm"
            />
            {q ? (
              <a href={href({ q: "" })} className="shrink-0 text-sm text-pine">
                Clear
              </a>
            ) : null}
          </form>
        </div>
        <div className="flex items-center gap-2 text-sm">
          {q ? (
            <span className="text-ink-soft">
              {listed.length === 1 ? "1 job" : `${listed.length} jobs`} · any date
            </span>
          ) : (
            <>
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
            </>
          )}
        </div>
      </div>

      {layout === "week" && visible.length === 0 ? <p className="mb-3 text-sm text-ink-soft">{emptyCopy}</p> : null}

      {layout === "week" ? (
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
              <li className="px-4 py-8 text-sm text-ink-soft">{emptyCopy}</li>
            ) : (
              listed.map((job) => (
                <li key={job.id} className="border-t border-line first:border-t-0">
                  <button type="button" onClick={() => setOpen(job)} className={`flex w-full items-start justify-between gap-3 border-l-4 px-4 py-3 text-left ${attentionClass(job) || "border-l-transparent"}`}>
                    <span className="min-w-0">
                      <span className="block text-xs text-ink-soft">
                        {whenLabel(job.day)} {formatMinute(job.startMinute)}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-2 break-words font-medium">
                        <JobMark title={job.title} priority={job.priority} status={job.status} />
                        {job.invoiceAmount > 0 ? <span className="font-semibold">{formatInvoiceAmount(job.invoiceAmount)}</span> : null}
                        {job.title || JOB_KIND_LABEL[job.kind]}
                      </span>
                      <span className="mt-0.5 block break-words text-xs text-ink-soft">
                        {JOB_KIND_LABEL[job.kind]} · {job.customerName || "No customer"}
                      </span>
                    </span>
                    <StatusPill status={job.status} short={stockShort(job)} />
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
                    {emptyCopy}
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
                    <td className={`border-l-4 px-4 py-3 ${attentionClass(job) || "border-l-transparent"}`}>
                      <span className="inline-flex flex-wrap items-center gap-2 font-medium">
                        <JobMark title={job.title} priority={job.priority} status={job.status} />
                        {job.invoiceAmount > 0 ? <span className="font-semibold">{formatInvoiceAmount(job.invoiceAmount)}</span> : null}
                        {job.title || JOB_KIND_LABEL[job.kind]}
                      </span>
                      <span className="ml-2 text-ink-soft">{JOB_KIND_LABEL[job.kind]}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block">{job.customerName || "No customer"}</span>
                      {job.contactPhone ? <span className="block text-ink-soft">Contact: {job.contactPhone}</span> : null}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <StatusPill status={job.status} short={stockShort(job)} />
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
            show={filter}
            q={q}
            canPlan={canPlan}
            canAct={canPlan || !open.assigneeId || open.assigneeId === userId}
            sources={sources}
            onEdit={() => openEdit(open)}
            onClose={() => setOpen(null)}
          />
        </Dialog>
      ) : null}

      {draft ? (
        <Dialog title={draft === "new" ? "Schedule job" : "Edit job"} onClose={() => { resetCustomerForm(); setDraft(null); }}>
          <form action={draft === "new" ? createJob : updateJob} className="grid gap-3">
            <Keep week={week} who={who} view={view} show={filter} q={q} />
            {draft !== "new" ? <input type="hidden" name="jobId" value={draft.id} /> : null}
            <Field label="Title">
              <TitleInput defaultValue={draft === "new" ? "" : draft.title} placeholder="e.g. Client requesting extra router" className={fieldClass} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <ChoiceField
                  name="kind"
                  label="Type"
                  defaultValue={draft === "new" ? "INSTALLATION" : draft.kind}
                  options={KINDS.map((kind) => ({ value: kind, label: JOB_KIND_LABEL[kind] }))}
                />
              </Field>
              <Field label="Customer">
                <AccountPick customers={customerOptions} hosts={hosts} customerId={customerId} hotspotId={hotspotId} onChange={chooseParty} className={fieldClass} />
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
                placeholder="Kitengela, Acacia Road, opposite Naivas"
                className={fieldClass}
              />
            </Field>
            <Field label="Contact number">
              <input
                name="contactPhone"
                value={contactPhone}
                onChange={(event) => setContactPhone(event.target.value)}
                placeholder="07..."
                className={fieldClass}
              />
            </Field>
            <p className="-mt-1 text-xs text-ink-soft">Optional. A number to reach when the customer is not available.</p>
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
                <input type="time" name="startTime" required defaultValue={draft === "new" ? nairobiClock() : formatMinute(draft.startMinute)} className={fieldClass} />
              </Field>
            </div>
            <Field label="Priority">
              <ChoiceField
                name="priority"
                label="Priority"
                defaultValue={draft === "new" ? "NORMAL" : draft.priority}
                options={priorityChoices(draft === "new" ? "NORMAL" : draft.priority)}
              />
            </Field>
            <Field label="Technician">
              <ChoiceField
                name="assigneeId"
                label="Technician"
                defaultValue={draft === "new" ? "" : (draft.assigneeId ?? "")}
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
  const short = stockShort(job);
  const who = firstName(job.assigneeName) || "Unassigned";
  return (
    <button type="button" onClick={onOpen} className={`flex w-full min-w-0 flex-col rounded-md border border-line border-l-4 bg-card px-2 py-2 text-left ${attentionClass(job) || ACCENT[job.kind]}`}>
      <p className="flex flex-wrap items-center gap-1.5 break-words text-sm font-medium">
        <JobMark title={job.title} priority={job.priority} status={job.status} />
        <span>
          {formatMinute(job.startMinute)} {job.title || JOB_KIND_LABEL[job.kind]}
        </span>
        {job.invoiceAmount > 0 ? <span className="font-semibold">{formatInvoiceAmount(job.invoiceAmount)}</span> : null}
      </p>
      <p className="mt-0.5 break-words text-xs text-ink-soft">
        {job.customerName || "No customer"}
        {job.place ? ` · ${job.place}` : ""} · {who}
      </p>
      {job.contactPhone ? <p className="mt-0.5 break-words text-xs text-ink-soft">Contact: {job.contactPhone}</p> : null}
      {short ? <p className="mt-1 text-xs font-medium text-amber">Short on stock</p> : null}
    </button>
  );
}

function JobDetail({
  job,
  week,
  who,
  view,
  show,
  q,
  canPlan,
  canAct,
  sources,
  onEdit,
  onClose,
}: {
  job: BoardJob;
  week: string;
  who: string;
  view: "week" | "list";
  show: string;
  q: string;
  canPlan: boolean;
  canAct: boolean;
  sources: EquipmentSources;
  onEdit: () => void;
  onClose: () => void;
}) {
  const invoice = isInvoiceJob(job.title);
  const shortItem = invoice ? undefined : job.items.find((item) => item.quantity > item.onHand);
  const openJob = job.status === "SCHEDULED" || job.status === "ON_SITE";
  const needsSource = !invoice && canAct && job.status === "ON_SITE" && !job.vehicleId && job.items.length > 0;
  const customerLine = job.place ? `${job.customerName || "No customer"} · ${job.place}` : job.customerName || "No customer";
  return (
    <div className="grid gap-3 text-sm">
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
        {invoice && job.items.length > 0 ? <p className="mt-2 text-ink-soft">Recorded on the visit. Completing this does not take stock again.</p> : null}
      </div>
      {shortItem && job.vehicleId ? (
        <p className="rounded-md bg-amber/15 px-3 py-2 text-amber">Not enough stock for {shortItem.productName}. Receive more before completing.</p>
      ) : null}
      {needsSource ? <EquipmentFrom job={job} week={week} who={who} view={view} show={show} q={q} sources={sources} /> : null}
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
            <Keep week={week} who={who} view={view} show={show} q={q} />
            <input type="hidden" name="jobId" value={job.id} />
            <input type="hidden" name="status" value="CANCELLED" />
            <input type="hidden" name="confirm" value="yes" />
            <SubmitButton tone="danger">Cancel job</SubmitButton>
          </form>
        ) : null}
        {canAct && invoice && openJob ? (
          <form action={completeJob}>
            <Keep week={week} who={who} view={view} show={show} q={q} />
            <input type="hidden" name="jobId" value={job.id} />
            <SubmitButton>Complete</SubmitButton>
          </form>
        ) : null}
        {canAct && !invoice && job.status === "SCHEDULED" ? (
          <form action={progressJob}>
            <Keep week={week} who={who} view={view} show={show} q={q} />
            <input type="hidden" name="jobId" value={job.id} />
            <input type="hidden" name="status" value="ON_SITE" />
            <SubmitButton>Start job</SubmitButton>
          </form>
        ) : null}
        {canAct && !invoice && job.status === "ON_SITE" && (job.vehicleId || job.items.length === 0) ? (
          <form action={completeJob}>
            <Keep week={week} who={who} view={view} show={show} q={q} />
            <input type="hidden" name="jobId" value={job.id} />
            <SubmitButton>Complete job</SubmitButton>
          </form>
        ) : null}
      </div>
    </div>
  );
}

function EquipmentFrom({
  job,
  week,
  who,
  view,
  show,
  q,
  sources,
}: {
  job: BoardJob;
  week: string;
  who: string;
  view: "week" | "list";
  show: string;
  q: string;
  sources: EquipmentSources;
}) {
  const [source, setSource] = useState<"warehouse" | "vehicle" | "">("");
  const [holderId, setHolderId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const holders = source === "warehouse" ? sources.warehouses : source === "vehicle" ? sources.vehicles : [];
  const holderType = source === "warehouse" ? "WAREHOUSE" : "VEHICLE";

  function chooseSource(next: "warehouse" | "vehicle") {
    setSource(next);
    setHolderId("");
    setPicked([]);
  }

  function atHolder(productId: string) {
    if (!holderId) return [] as EquipmentSources["serials"];
    return sources.serials.filter((serial) => serial.productId === productId && (source === "warehouse" ? serial.warehouseId === holderId : serial.vehicleId === holderId));
  }

  function onHand(productId: string) {
    if (!holderId) return 0;
    return sources.balances.find((row) => row.productId === productId && row.holderType === holderType && row.holderId === holderId)?.quantity ?? 0;
  }

  const lines = [...job.items.reduce((map, item) => {
    const row = map.get(item.productId) ?? { ...item, quantity: 0 };
    row.quantity += item.quantity;
    map.set(item.productId, row);
    return map;
  }, new Map<string, BoardJob["items"][number]>()).values()];
  const ready =
    Boolean(source && holderId) &&
    lines.every((item) => {
      if (item.tracking === "SERIAL") return picked.filter((id) => atHolder(item.productId).some((serial) => serial.id === id)).length === item.quantity;
      return onHand(item.productId) >= item.quantity;
    });

  return (
    <form action={completeJob} className="grid gap-3 rounded-lg border border-line p-3">
      <Keep week={week} who={who} view={view} show={show} q={q} />
      <input type="hidden" name="jobId" value={job.id} />
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="holderId" value={holderId} />
      <p className="font-medium">Equipment came from</p>
      <div className="flex gap-2">
        <button type="button" onClick={() => chooseSource("warehouse")} className={`rounded-md border px-3 py-1.5 ${source === "warehouse" ? "border-pine bg-pine text-white" : "border-line"}`}>
          Store
        </button>
        <button type="button" onClick={() => chooseSource("vehicle")} className={`rounded-md border px-3 py-1.5 ${source === "vehicle" ? "border-pine bg-pine text-white" : "border-line"}`}>
          Vehicle
        </button>
      </div>
      {source ? (
        holders.length === 0 ? (
          <p className="text-sm text-ink-soft">{source === "warehouse" ? "No stores yet." : "No vehicles yet."}</p>
        ) : (
          <ChoiceField
            label={source === "warehouse" ? "Store" : "Vehicle"}
            value={holderId}
            onChange={(next) => {
              setHolderId(next);
              setPicked([]);
            }}
            options={
              source === "warehouse"
                ? [{ value: "", label: "Choose a store" }, ...sources.warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))]
                : [{ value: "", label: "Choose a vehicle" }, ...sources.vehicles.map((vehicle) => ({ value: vehicle.id, label: vehicle.plate }))]
            }
          />
        )
      ) : null}
      {holderId
        ? lines.map((item) =>
            item.tracking === "SERIAL" ? (
              <div key={item.id}>
                <p className="text-sm font-medium">
                  {item.productName} · pick {item.quantity} serial {item.quantity === 1 ? "number" : "numbers"}
                </p>
                {atHolder(item.productId).length === 0 ? (
                  <p className="mt-1 text-sm text-ink-soft">None of these are there.</p>
                ) : (
                  <ul className="mt-1 max-h-40 overflow-y-auto rounded-md border border-line">
                    {atHolder(item.productId).map((serial) => (
                      <li key={serial.id}>
                        <label className="flex items-center gap-2 px-3 py-2 text-sm">
                          <input
                            type="checkbox"
                            name="serialId"
                            value={serial.id}
                            checked={picked.includes(serial.id)}
                            onChange={(event) =>
                              setPicked((current) => (event.target.checked ? [...current, serial.id] : current.filter((id) => id !== serial.id)))
                            }
                          />
                          <span className="font-mono">{serial.serialNumber}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p key={item.id} className={`text-sm ${onHand(item.productId) < item.quantity ? "text-amber" : "text-ink-soft"}`}>
                {item.quantity} × {item.productName} · {onHand(item.productId)} here
              </p>
            ),
          )
        : null}
      <div className="flex justify-end">
        <SubmitButton disabled={!ready}>Complete job</SubmitButton>
      </div>
    </form>
  );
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

function stockShort(job: BoardJob) {
  if (isInvoiceJob(job.title)) return false;
  return job.items.some((item) => item.quantity > item.onHand);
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

function matchesJobFilter(job: BoardJob, filter: string) {
  if (filter === "invoice") return isInvoiceJob(job.title);
  if (filter === "urgent") return job.priority === "URGENT";
  if (filter === "ON_SITE" || filter === "SCHEDULED" || filter === "DONE") return job.status === filter;
  if (KINDS.includes(filter as (typeof KINDS)[number])) return job.kind === filter;
  return true;
}

function Keep({ week, who, view, show, q }: { week: string; who: string; view: string; show: string; q: string }) {
  return (
    <>
      <input type="hidden" name="returnTo" value="/schedule" />
      <input type="hidden" name="keep_week" value={week} />
      <input type="hidden" name="keep_who" value={who} />
      <input type="hidden" name="keep_view" value={view} />
      <input type="hidden" name="keep_show" value={show} />
      {q ? <input type="hidden" name="keep_q" value={q} /> : null}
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
        <h2 className="break-words text-base font-semibold">{title}</h2>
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
