"use client";

import { useState } from "react";
import { assignJobEquipment } from "@/actions/jobs";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";

export function JobEquipmentPick({
  jobId,
  options,
}: {
  jobId: string;
  options: { value: string; name: string; detail: string; quantity: boolean }[];
}) {
  const [stock, setStock] = useState("");
  const picked = options.find((option) => option.value === stock);

  return (
    <form action={assignJobEquipment} className="mt-4 grid gap-3">
      <input type="hidden" name="returnTo" value="/schedule" />
      <input type="hidden" name="keep_job" value={jobId} />
      <input type="hidden" name="jobId" value={jobId} />
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">From the car</legend>
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${stock === option.value ? "border-pine bg-pine/10" : "border-line"}`}
          >
            <input
              type="radio"
              name="stock"
              value={option.value}
              required
              checked={stock === option.value}
              onChange={() => setStock(option.value)}
              className="size-5 shrink-0 accent-pine"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{option.name}</span>
              <span className="block text-sm text-ink-soft">{option.detail}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {picked?.quantity ? (
        <Field label="Quantity">
          <input name="quantity" type="number" min={1} defaultValue={1} required className={inputClass} />
        </Field>
      ) : (
        <input type="hidden" name="quantity" value="1" />
      )}
      <SubmitButton disabled={!stock} className={`w-full ${stock ? "" : "bg-ink/25 text-white hover:bg-ink/25"}`}>
        Use on this job
      </SubmitButton>
    </form>
  );
}
