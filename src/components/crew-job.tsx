import type { ReactNode } from "react";
import { addJobCharges, completeJob, removeJobEquipment, saveJobNote } from "@/actions/jobs";
import { ChargePicker } from "@/components/charge-picker";
import { CrewReschedule } from "@/components/crew-reschedule";
import { JobEquipmentPick } from "@/components/job-equipment-pick";
import { SubmitButton } from "@/components/submit-button";
import { inputClass } from "@/components/ui";
import type { ServiceArea, WorkPriceItem } from "@/lib/prices";

export function CrewJob({
  header,
  job,
  options,
  equipment,
  prices,
  area = "local",
  completed = false,
}: {
  prices: WorkPriceItem[];
  area?: ServiceArea;
  header: ReactNode;
  job: {
    id: string;
    day: string;
    startMinute: number;
    note: string;
  };
  options: { value: string; name: string; detail: string; quantity: boolean }[];
  equipment: { id: string; name: string; detail: string }[];
  completed?: boolean;
}) {
  return (
    <div className={`grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start ${completed ? "" : "pb-24 lg:pb-0"}`}>
      <div className="grid gap-4">
        {header}
        <section className="rounded-xl border border-line bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-base font-semibold">Equipment</h2>
            <p className="text-sm text-ink-soft">{equipment.length === 1 ? "1 on this job" : `${equipment.length} on this job`}</p>
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            Quantity items are used up and come off the car. Serial items stay on the car until they are installed at a site.
          </p>
          {equipment.length === 0 ? <p className="mt-3 text-sm text-ink-soft">Nothing assigned yet.</p> : null}
          <ul className="mt-3 grid gap-2">
            {equipment.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 border-t border-line pt-3">
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{item.name}</span>
                  {item.detail ? <span className="block break-all text-sm text-ink-soft">{item.detail}</span> : null}
                </span>
                {completed ? null : (
                  <form action={removeJobEquipment}>
                    <input type="hidden" name="returnTo" value="/schedule" />
                    <input type="hidden" name="keep_job" value={job.id} />
                    <input type="hidden" name="jobId" value={job.id} />
                    <input type="hidden" name="equipmentId" value={item.id} />
                    <SubmitButton tone="ghost">Remove</SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {completed ? null : options.length === 0 ? (
            <p className="mt-3 text-sm text-ink-soft">No equipment is on this car yet.</p>
          ) : (
            <JobEquipmentPick jobId={job.id} options={options} />
          )}
        </section>

        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="text-base font-semibold">Note</h2>
          {completed ? (
            <p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{job.note || "No note on this visit."}</p>
          ) : (
            <form action={saveJobNote} className="mt-3 grid gap-3">
              <input type="hidden" name="returnTo" value="/schedule" />
              <input type="hidden" name="keep_job" value={job.id} />
              <input type="hidden" name="jobId" value={job.id} />
              <textarea name="note" defaultValue={job.note} rows={3} placeholder="What happened on this visit" className={inputClass} />
              <div>
                <SubmitButton tone="ghost">Save note</SubmitButton>
              </div>
            </form>
          )}
        </section>
      </div>

      <div className="grid gap-3">
        {completed || prices.length === 0 ? null : (
          <section className="rounded-xl border border-line bg-card p-4">
            <form action={addJobCharges} className="grid min-w-0 gap-3">
              <input type="hidden" name="returnTo" value="/schedule" />
              <input type="hidden" name="keep_job" value={job.id} />
              <input type="hidden" name="jobId" value={job.id} />
              <ChargePicker prices={prices} initial={{ area, lines: [] }} label="Add a charge" />
              <p className="text-sm text-ink-soft">The office is notified and can invoice the client.</p>
              <SubmitButton className="w-full">Add charges</SubmitButton>
            </form>
          </section>
        )}
        <CrewReschedule jobId={job.id} day={job.day} startMinute={job.startMinute} allowCancel={!completed} />
        {completed ? (
          <p className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-pine px-4 text-sm font-medium text-white">
            Job completed ✓
          </p>
        ) : (
          <form action={completeJob} className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:static lg:border-0 lg:bg-transparent lg:p-0">
            <input type="hidden" name="returnTo" value="/schedule" />
            <input type="hidden" name="keep_job" value={job.id} />
            <input type="hidden" name="jobId" value={job.id} />
            <SubmitButton className="w-full">Complete job</SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}
