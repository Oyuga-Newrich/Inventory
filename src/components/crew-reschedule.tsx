"use client";

import { useState } from "react";
import { progressJob, rescheduleJob } from "@/actions/jobs";
import { JobFold } from "@/components/job-fold";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";
import { formatMinute } from "@/lib/jobs";

export function CrewReschedule({
  jobId,
  day,
  startMinute,
  allowCancel = true,
}: {
  jobId: string;
  day: string;
  startMinute: number;
  allowCancel?: boolean;
}) {
  const [reason, setReason] = useState("");
  const ready = reason.trim().length > 0;

  return (
    <JobFold title={allowCancel ? "Reschedule or cancel" : "Reschedule"} hint="Needs a reason">
      <form className="grid gap-3">
        <input type="hidden" name="returnTo" value="/schedule" />
        <input type="hidden" name="keep_job" value={jobId} />
        <input type="hidden" name="jobId" value={jobId} />
        {allowCancel ? <input type="hidden" name="status" value="CANCELLED" /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date">
            <input name="scheduledOn" type="date" required defaultValue={day} className={inputClass} />
          </Field>
          <Field label="Time">
            <input name="startTime" type="time" required defaultValue={formatMinute(startMinute)} className={inputClass} />
          </Field>
        </div>
        <Field label="Reason (required)">
          <textarea
            name="reason"
            required
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Why this job is moving or cancelled"
            className={inputClass}
          />
        </Field>
        <div className={`grid gap-2 ${allowCancel ? "grid-cols-2" : ""}`}>
          <SubmitButton formAction={rescheduleJob} tone="ghost" disabled={!ready} className="w-full">
            Reschedule
          </SubmitButton>
          {allowCancel ? (
            <SubmitButton formAction={progressJob} tone="softDanger" disabled={!ready} className="w-full">
              Cancel job
            </SubmitButton>
          ) : null}
        </div>
      </form>
    </JobFold>
  );
}
