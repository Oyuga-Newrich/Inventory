import { progressJob, removeJobEquipment, rescheduleJob, saveJobNote } from "@/actions/jobs";
import { JobEquipmentPick } from "@/components/job-equipment-pick";
import { OfficeFollowUp } from "@/components/office-follow-up";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";
import { formatMinute } from "@/lib/jobs";

export function CrewJob({
  job,
  options,
  equipment,
  products,
  seeded,
  today,
  tomorrow,
  defaultTime,
}: {
  job: {
    id: string;
    day: string;
    startMinute: number;
    note: string;
  };
  options: { value: string; label: string; quantity: boolean }[];
  equipment: { id: string; label: string }[];
  products: { id: string; name: string }[];
  seeded: { productId: string; quantity: number }[];
  today: string;
  tomorrow: string;
  defaultTime: string;
}) {
  return (
    <div className="grid gap-4">
      <section className="rounded-xl border border-line bg-card p-4">
        <h2 className="text-base font-semibold">Note</h2>
        <form action={saveJobNote} className="mt-3 grid gap-3">
          <input type="hidden" name="returnTo" value="/schedule" />
                <input type="hidden" name="keep_job" value={job.id} />
          <input type="hidden" name="jobId" value={job.id} />
          <textarea name="note" defaultValue={job.note} rows={3} placeholder="What happened on this visit" className={inputClass} />
          <div>
            <SubmitButton tone="ghost">Save note</SubmitButton>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-line bg-card p-4">
        <h2 className="text-base font-semibold">Equipment</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Quantity items are used up and come off the car. Serial items stay on the car until they are installed at a site.
        </p>
        {equipment.length === 0 ? <p className="mt-2 text-sm text-ink-soft">Nothing assigned yet.</p> : null}
        <ul className="mt-3 grid gap-2">
          {equipment.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
              <span className="min-w-0 break-words text-sm">{item.label}</span>
              <form action={removeJobEquipment}>
                <input type="hidden" name="returnTo" value="/schedule" />
                <input type="hidden" name="keep_job" value={job.id} />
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
          <JobEquipmentPick jobId={job.id} options={options} />
        )}
      </section>

      <section className="rounded-xl border border-line bg-card p-4">
        <h2 className="text-base font-semibold">Reschedule or cancel</h2>
        <form className="mt-3 grid gap-3">
          <input type="hidden" name="returnTo" value="/schedule" />
          <input type="hidden" name="keep_job" value={job.id} />
          <input type="hidden" name="jobId" value={job.id} />
          <input type="hidden" name="status" value="CANCELLED" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <input name="scheduledOn" type="date" required defaultValue={job.day} className={inputClass} />
            </Field>
            <Field label="Time">
              <input name="startTime" type="time" required defaultValue={formatMinute(job.startMinute)} className={inputClass} />
            </Field>
          </div>
          <Field label="Reason">
            <textarea name="reason" required rows={2} placeholder="Why this job is moving or cancelled" className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <SubmitButton formAction={rescheduleJob} tone="ghost" className="w-full">
              Reschedule
            </SubmitButton>
            <SubmitButton formAction={progressJob} formNoValidate tone="danger" className="w-full">
              Cancel
            </SubmitButton>
          </div>
        </form>
      </section>

      <OfficeFollowUp jobId={job.id} products={products} seeded={seeded} today={today} tomorrow={tomorrow} defaultTime={defaultTime} />

      <form action={progressJob}>
        <input type="hidden" name="returnTo" value="/schedule" />
        <input type="hidden" name="keep_job" value={job.id} />
        <input type="hidden" name="jobId" value={job.id} />
        <input type="hidden" name="status" value="DONE" />
        <SubmitButton className="w-full">Complete job</SubmitButton>
      </form>
    </div>
  );
}
