import type { ReactNode } from "react";
import { rescheduleJob } from "@/actions/jobs";
import { SubmitButton } from "@/components/submit-button";
import { Field } from "@/components/ui";
import { formatMinute } from "@/lib/jobs";

export function RescheduleForm({
  jobId,
  day,
  startMinute,
  fieldClass,
  hidden,
  returnTo = "/schedule",
  divided = true,
}: {
  jobId: string;
  day: string;
  startMinute: number;
  fieldClass: string;
  hidden?: ReactNode;
  returnTo?: "/schedule" | "/dashboard";
  divided?: boolean;
}) {
  return (
    <form action={rescheduleJob} className={`grid gap-2 ${divided ? "border-t border-line pt-3" : ""}`}>
      {hidden}
      <input type="hidden" name="returnTo" value={returnTo} />
      <input type="hidden" name="jobId" value={jobId} />
      <p className="text-sm font-medium">Reschedule</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date">
          <input type="date" name="scheduledOn" required defaultValue={day} className={fieldClass} />
        </Field>
        <Field label="Time">
          <input type="time" name="startTime" required defaultValue={formatMinute(startMinute)} className={fieldClass} />
        </Field>
      </div>
      <Field label="Reason">
        <textarea name="reason" required rows={2} placeholder="Why this job is moving" className={fieldClass} />
      </Field>
      <div className="flex justify-end">
        <SubmitButton tone="ghost">Reschedule</SubmitButton>
      </div>
    </form>
  );
}
