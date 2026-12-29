"use client";

import { createJob } from "@/actions/jobs";
import { ChargePicker } from "@/components/charge-picker";
import { ChoiceField } from "@/components/choice-field";
import type { WorkPriceItem } from "@/lib/prices";
import { SubmitButton } from "@/components/submit-button";
import { TitleInput } from "@/components/title-input";
import { Field, inputClass } from "@/components/ui";
import { JOB_KINDS } from "@/lib/jobs";
import { JOB_KIND_LABEL } from "@/lib/labels";

export function ScheduleJobForm({
  hidden,
  people,
  location,
  contactPhone,
  prices,
  onCancel,
}: {
  prices: WorkPriceItem[];
  hidden: React.ReactNode;
  people: { id: string; name: string }[];
  location: string;
  contactPhone: string;
  onCancel: () => void;
}) {
  return (
    <form action={createJob} className="mt-3 grid gap-3">
      {hidden}
      <Field label="Title">
        <TitleInput placeholder="What needs doing" className={inputClass} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type">
          <ChoiceField name="kind" label="Type" defaultValue="SUPPORT" options={JOB_KINDS.map((kind) => ({ value: kind, label: JOB_KIND_LABEL[kind] }))} />
        </Field>
        <Field label="Priority">
          <ChoiceField
            name="priority"
            label="Priority"
            defaultValue="NORMAL"
            options={[
              { value: "NORMAL", label: "Normal" },
              { value: "URGENT", label: "Urgent" },
            ]}
          />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date">
          <input type="date" name="scheduledOn" required defaultValue={nairobiToday()} className={inputClass} />
        </Field>
        <Field label="Time">
          <input type="time" name="startTime" required defaultValue={nairobiClock()} className={inputClass} />
        </Field>
      </div>
      <Field label="Technician">
        <ChoiceField name="assigneeId" label="Technician" defaultValue="" options={[{ value: "", label: "Unassigned" }, ...people.map((person) => ({ value: person.id, label: person.name }))]} />
      </Field>
      <Field label="Location">
        <input name="location" required defaultValue={location} className={inputClass} placeholder="Place Maps can find" />
      </Field>
      <Field label="Contact number">
        <input name="contactPhone" defaultValue={contactPhone} className={inputClass} placeholder="07..." />
      </Field>
      <ChargePicker prices={prices} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-md border border-line bg-card px-3 py-2 text-sm text-ink">
          Cancel
        </button>
        <SubmitButton>Save</SubmitButton>
      </div>
    </form>
  );
}

function nairobiToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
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
