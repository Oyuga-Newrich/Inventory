import { assignJobEquipment, progressJob, removeJobEquipment, rescheduleJob, saveJobNote } from "@/actions/jobs";
import { CallCustomer } from "@/components/call-customer";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";
import { formatMinute } from "@/lib/jobs";
import { JOB_KIND_LABEL } from "@/lib/labels";
import type { JobKind } from "@prisma/client";

export function CrewJob({
  job,
  crew,
  options,
  equipment,
}: {
  job: {
    id: string;
    title: string;
    kind: JobKind;
    day: string;
    startMinute: number;
    customerName: string;
    customerPhone: string;
    place: string;
    note: string;
    vehicleLabel: string;
  };
  crew: string[];
  options: { value: string; label: string; quantity: boolean }[];
  equipment: { id: string; label: string }[];
}) {
  const others = crew.filter((name) => name);
  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{job.title || JOB_KIND_LABEL[job.kind]}</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {JOB_KIND_LABEL[job.kind]} · {job.day} at {formatMinute(job.startMinute)}
        </p>
        <p className="mt-1 text-sm">
          {job.customerName || "No customer"}
          {job.place ? ` · ${job.place}` : ""}
        </p>
        {job.customerPhone ? (
          <div className="mt-3">
            <CallCustomer phone={job.customerPhone} />
          </div>
        ) : null}
        <p className="mt-2 text-sm text-ink-soft">
          {job.vehicleLabel}. {others.length > 1 ? `Everyone in this car is on this job: ${others.join(", ")}.` : "You are on this job with this car."} Complete,
          cancel, or reschedule it before the next one.
        </p>
      </div>

      <section className="rounded-xl border border-line bg-card p-4">
        <h2 className="text-base font-semibold">Note</h2>
        <form action={saveJobNote} className="mt-3 grid gap-3">
          <input type="hidden" name="returnTo" value="/schedule" />
          <input type="hidden" name="jobId" value={job.id} />
          <textarea name="note" defaultValue={job.note} rows={3} placeholder="What happened on this visit" className={inputClass} />
          <div>
            <SubmitButton tone="ghost">Save note</SubmitButton>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-line bg-card p-4">
        <h2 className="text-base font-semibold">Equipment used</h2>
        {equipment.length === 0 ? <p className="mt-2 text-sm text-ink-soft">Nothing assigned yet.</p> : null}
        <ul className="mt-3 grid gap-2">
          {equipment.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
              <span className="min-w-0 break-words text-sm">{item.label}</span>
              <form action={removeJobEquipment}>
                <input type="hidden" name="returnTo" value="/schedule" />
                <input type="hidden" name="jobId" value={job.id} />
                <input type="hidden" name="equipmentId" value={item.id} />
                <SubmitButton tone="ghost">Remove</SubmitButton>
              </form>
            </li>
          ))}
        </ul>
        {options.length === 0 ? (
          <p className="mt-3 text-sm text-ink-soft">No equipment is on this car yet.</p>
        ) : (
          <form action={assignJobEquipment} className="mt-4 grid gap-3">
            <input type="hidden" name="returnTo" value="/schedule" />
            <input type="hidden" name="jobId" value={job.id} />
            <Field label="From the car">
              <select name="stock" required defaultValue="" className={inputClass}>
                <option value="" disabled>
                  Choose equipment
                </option>
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Quantity">
              <input name="quantity" type="number" min={1} defaultValue={1} className={inputClass} />
            </Field>
            <p className="text-sm text-ink-soft">Quantity applies to items counted in bulk. A serial unit is always one.</p>
            <div>
              <SubmitButton>Assign to job</SubmitButton>
            </div>
          </form>
        )}
      </section>

      <section className="rounded-xl border border-line bg-card p-4">
        <h2 className="text-base font-semibold">Reschedule</h2>
        <form action={rescheduleJob} className="mt-3 grid gap-3">
          <input type="hidden" name="returnTo" value="/schedule" />
          <input type="hidden" name="jobId" value={job.id} />
          <Field label="Date">
            <input name="scheduledOn" type="date" required defaultValue={job.day} className={inputClass} />
          </Field>
          <Field label="Time">
            <input name="startTime" type="time" required defaultValue={formatMinute(job.startMinute)} className={inputClass} />
          </Field>
          <div>
            <SubmitButton tone="ghost">Reschedule</SubmitButton>
          </div>
        </form>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <form action={progressJob}>
          <input type="hidden" name="returnTo" value="/schedule" />
          <input type="hidden" name="jobId" value={job.id} />
          <input type="hidden" name="status" value="DONE" />
          <SubmitButton>Complete job</SubmitButton>
        </form>
        <form action={progressJob} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="returnTo" value="/schedule" />
          <input type="hidden" name="jobId" value={job.id} />
          <input type="hidden" name="status" value="CANCELLED" />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="confirm" value="yes" required className="size-4" />
            Cancel this job
          </label>
          <SubmitButton tone="danger">Cancel</SubmitButton>
        </form>
      </div>
    </div>
  );
}
