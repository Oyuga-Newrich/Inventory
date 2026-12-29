"use client";

import { useState, type ReactNode } from "react";
import { completeJob, createInvoiceFromCharges, progressJob, rescheduleJob, updateInvoiceAmount } from "@/actions/jobs";
import { InvoiceAmount } from "@/components/invoice-amount";
import { JobCharges } from "@/components/job-charges";
import type { WorkPriceItem } from "@/lib/prices";
import { callPhone } from "@/components/call-customer";
import { JobMark } from "@/components/job-mark";
import { SubmitButton } from "@/components/submit-button";
import { Field } from "@/components/ui";
import { callHref } from "@/lib/phone";
import { formatInvoiceAmount, formatMinute, isInvoiceJob } from "@/lib/jobs";
import { JOB_KIND_LABEL, JOB_STATUS_LABEL } from "@/lib/labels";
import type { BoardJob } from "@/components/jobs-board";

export type JobSheetMode = "details" | "cancel" | "move" | "edit" | "amount";

export function JobSheet({
  job,
  week,
  who,
  view,
  show,
  q,
  returnTo = "/schedule",
  canPlan,
  canAct,
  mode,
  onMode,
  onEdit,
  onClose,
  extra,
  edit,
  prices = [],
}: {
  prices?: WorkPriceItem[];
  job: BoardJob;
  week: string;
  who: string;
  view: "week" | "list";
  show: string;
  q: string;
  returnTo?: "/schedule" | "/dashboard";
  canPlan: boolean;
  canAct: boolean;
  mode: JobSheetMode;
  onMode: (mode: JobSheetMode) => void;
  onEdit: () => void;
  onClose: () => void;
  extra?: ReactNode;
  edit?: ReactNode;
}) {
  const invoice = isInvoiceJob(job.title);
  const openJob = job.status === "SCHEDULED" || job.status === "ON_SITE";
  const phone = callPhone(job);
  const href = callHref(phone);
  const title = job.title || JOB_KIND_LABEL[job.kind];
  const customer = job.customerName || "No customer";
  const when = `${whenLabel(job.day)} at ${formatMinute(job.startMinute)}`;
  const equipment = job.items.length === 0 ? "None required" : job.items.map((item) => `${item.quantity} × ${item.productName}`).join(", ");

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-3 sm:px-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-pine/15 px-2.5 py-0.5 text-xs font-medium text-pine">{JOB_KIND_LABEL[job.kind]}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusTone(job.status)}`}>{JOB_STATUS_LABEL[job.status]}</span>
            <JobMark title={job.title} priority={job.priority} status={job.status} />
            {job.invoiceAmount > 0 ? <span className="text-xs font-semibold">{formatInvoiceAmount(job.invoiceAmount)}</span> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-line text-ink-soft">
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <path d="M5 5l10 10M15 5 5 15" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <h2 className="break-words px-4 pt-3 text-lg font-semibold leading-snug sm:px-5">{title}</h2>

        {mode === "edit" ? (
          <div className="min-h-0 overflow-y-auto px-4 sm:px-5 py-4">{edit}</div>
        ) : mode === "cancel" ? (
          <form action={progressJob} className="flex min-h-0 flex-1 flex-col">
            <Keep returnTo={returnTo} week={week} who={who} view={view} show={show} q={q} />
            <input type="hidden" name="jobId" value={job.id} />
            <input type="hidden" name="status" value="CANCELLED" />
            <div className="min-h-0 overflow-y-auto px-4 sm:px-5 py-4">
              <div className="rounded-xl bg-danger/10 px-4 py-3">
                <p className="font-medium text-danger">Cancel this job?</p>
                <p className="mt-1 text-sm text-danger">The customer is not notified automatically. Booked stock goes back to the warehouse.</p>
                <div className="mt-3">
                  <Field label="Reason for cancelling (required)">
                    <textarea name="reason" required rows={3} placeholder="Why this job is cancelled" className={fieldClass} />
                  </Field>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-line bg-paper px-4 sm:px-5 py-3">
              <button type="button" onClick={() => onMode("details")} className={quietButton}>
                Keep job
              </button>
              <SubmitButton tone="danger">Cancel job</SubmitButton>
            </div>
          </form>
        ) : mode === "amount" ? (
          <form action={updateInvoiceAmount} className="flex min-h-0 flex-1 flex-col">
            <Keep returnTo={returnTo} week={week} who={who} view={view} show={show} q={q} />
            {returnTo === "/schedule" ? <input type="hidden" name="keep_job" value={job.id} /> : null}
            <input type="hidden" name="jobId" value={job.id} />
            <div className="grid min-h-0 gap-3 overflow-y-auto px-4 py-4 sm:px-5">
              <InvoiceAmount prices={prices} initial={job.invoiceAmount} />
              <Field label="Reason for the change (optional)">
                <textarea name="reason" rows={2} maxLength={300} placeholder="Why the amount is changing" className={fieldClass} />
              </Field>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-line bg-paper px-4 py-3 sm:px-5">
              <button type="button" onClick={() => onMode("details")} className={quietButton}>
                Back
              </button>
              <SubmitButton>Save amount</SubmitButton>
            </div>
          </form>
        ) : mode === "move" ? (
          <MoveJob job={job} returnTo={returnTo} week={week} who={who} view={view} show={show} q={q} onBack={() => onMode("details")} />
        ) : (
          <>
            <div className="min-h-0 overflow-y-auto px-4 sm:px-5 py-4">
              <dl className="grid gap-2 text-sm">
                <Row label="When" value={when} />
                <Row label="Customer" value={job.place ? `${customer} · ${job.place}` : customer} />
                <Row label="Technician" value={job.assigneeName || "Unassigned"} />
                {job.items.length > 0 || invoice ? <Row label="Equipment" value={equipment} /> : null}
              </dl>
              {job.charges.length > 0 ? (
                <div className="mt-3 rounded-md border border-line bg-paper p-3">
                  <JobCharges charges={job.charges} />
                </div>
              ) : null}
              {job.contactPhone ? <p className="mt-3 text-sm text-ink-soft">Contact: {job.contactPhone}</p> : null}
              {job.note ? <p className="mt-3 whitespace-pre-wrap text-sm text-ink-soft">{job.note}</p> : null}
              {invoice && job.items.length > 0 ? <p className="mt-3 text-sm text-ink-soft">Recorded on the visit. Completing this does not take stock again.</p> : null}
              {job.items.some((item) => item.quantity > item.onHand) && !invoice && job.status !== "DONE" && job.status !== "CANCELLED" ? (
                <p className="mt-3 rounded-md bg-amber/15 px-3 py-2 text-sm text-amber">Not enough stock for this job. Receive more before completing.</p>
              ) : null}
              {href ? (
                <a href={href} className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-pine px-4 text-sm font-medium text-pine">
                  <PhoneIcon />
                  Call {phone.trim()}
                </a>
              ) : null}
              {extra ? <div className="mt-4">{extra}</div> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-line bg-paper px-4 sm:px-5 py-3">
              {canPlan && openJob ? (
                <button type="button" onClick={() => onMode("cancel")} className="mr-auto text-sm font-medium text-danger">
                  Cancel job
                </button>
              ) : (
                <span className="mr-auto" />
              )}
              {canPlan ? (
                <button type="button" onClick={() => onMode("move")} className={quietButton}>
                  Reschedule
                </button>
              ) : null}
              {canPlan && openJob ? (
                <button type="button" onClick={onEdit} className={quietButton}>
                  Edit
                </button>
              ) : null}
              {canPlan && !invoice && job.status !== "CANCELLED" && job.charges.length > 0 ? (
                <form action={createInvoiceFromCharges}>
                  <Keep returnTo={returnTo} week={week} who={who} view={view} show={show} q={q} />
                  <input type="hidden" name="jobId" value={job.id} />
                  <SubmitButton>Create invoice</SubmitButton>
                </form>
              ) : null}
              {canPlan && invoice && openJob ? (
                <button type="button" onClick={() => onMode("amount")} className={quietButton}>
                  Change amount
                </button>
              ) : null}
              {canAct && invoice && openJob ? (
                <form action={completeJob}>
                  <Keep returnTo={returnTo} week={week} who={who} view={view} show={show} q={q} />
                  <input type="hidden" name="jobId" value={job.id} />
                  <SubmitButton>Complete</SubmitButton>
                </form>
              ) : null}
              {canAct && !invoice && job.status === "SCHEDULED" ? (
                <form action={progressJob}>
                  <Keep returnTo={returnTo} week={week} who={who} view={view} show={show} q={q} />
                  <input type="hidden" name="jobId" value={job.id} />
                  <input type="hidden" name="status" value="ON_SITE" />
                  <SubmitButton>Start job</SubmitButton>
                </form>
              ) : null}
              {canAct && !invoice && job.status === "ON_SITE" && !extra && (job.vehicleId || job.items.length === 0) ? (
                <form action={completeJob}>
                  <Keep returnTo={returnTo} week={week} who={who} view={view} show={show} q={q} />
                  <input type="hidden" name="jobId" value={job.id} />
                  <SubmitButton>Mark done</SubmitButton>
                </form>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function MoveJob({
  job,
  returnTo,
  week,
  who,
  view,
  show,
  q,
  onBack,
}: {
  job: BoardJob;
  returnTo: "/schedule" | "/dashboard";
  week: string;
  who: string;
  view: "week" | "list";
  show: string;
  q: string;
  onBack: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <form action={rescheduleJob} className="flex min-h-0 flex-1 flex-col">
      <Keep returnTo={returnTo} week={week} who={who} view={view} show={show} q={q} />
      <input type="hidden" name="jobId" value={job.id} />
      <div className="grid min-h-0 gap-3 overflow-y-auto px-4 sm:px-5 py-4">
        <p className="text-sm font-medium">Move this job</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date">
            <input type="date" name="scheduledOn" required defaultValue={job.day} className={fieldClass} />
          </Field>
          <Field label="Time">
            <input type="time" name="startTime" required defaultValue={formatMinute(job.startMinute)} className={fieldClass} />
          </Field>
        </div>
        <Field label="Reason (required)">
          <textarea name="reason" required rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why this job is moving" className={fieldClass} />
        </Field>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-line bg-paper px-4 sm:px-5 py-3">
        <button type="button" onClick={onBack} className={quietButton}>
          Back
        </button>
        <SubmitButton disabled={!reason.trim()}>Confirm new time</SubmitButton>
      </div>
    </form>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-3">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="font-medium break-words">{value}</dd>
    </div>
  );
}

function Keep({ returnTo, week, who, view, show, q }: { returnTo: "/schedule" | "/dashboard"; week: string; who: string; view: string; show: string; q: string }) {
  return (
    <>
      <input type="hidden" name="returnTo" value={returnTo} />
      <input type="hidden" name="keep_week" value={week} />
      <input type="hidden" name="keep_who" value={who} />
      <input type="hidden" name="keep_view" value={view} />
      <input type="hidden" name="keep_show" value={show} />
      {q ? <input type="hidden" name="keep_q" value={q} /> : null}
    </>
  );
}

function statusTone(status: BoardJob["status"]) {
  if (status === "ON_SITE") return "bg-pine/10 text-pine";
  if (status === "DONE") return "bg-pine/15 text-pine";
  if (status === "CANCELLED") return "bg-danger/10 text-danger";
  return "bg-paper text-ink-soft";
}

function whenLabel(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M4.5 3.5h3l1 3-1.5 1a9 9 0 0 0 5.5 5.5l1-1.5 3 1v3c0 .6-.4 1-1 1A12.5 12.5 0 0 1 3.5 4.5c0-.6.4-1 1-1Z" strokeLinejoin="round" />
    </svg>
  );
}

const fieldClass = "w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-pine";
const quietButton = "inline-flex items-center justify-center rounded-md border border-line bg-card px-3 py-2 text-sm text-ink";
