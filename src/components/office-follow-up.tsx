"use client";

import { useState } from "react";
import { createOfficeFollowUp } from "@/actions/jobs";
import { ChoiceField } from "@/components/choice-field";
import { InvoiceAmount } from "@/components/invoice-amount";
import { JobFold } from "@/components/job-fold";
import type { ChargePick, WorkPriceItem } from "@/lib/prices";
import { SubmitButton } from "@/components/submit-button";
import { TitleInput } from "@/components/title-input";
import { Field, inputClass } from "@/components/ui";

type Product = { id: string; name: string };
type Seed = { productId: string; quantity: number };

export function OfficeFollowUp({
  jobId,
  products,
  seeded,
  today,
  tomorrow,
  defaultTime,
  prices,
  charges,
}: {
  prices: WorkPriceItem[];
  charges?: ChargePick;
  jobId: string;
  products: Product[];
  seeded: Seed[];
  today: string;
  tomorrow: string;
  defaultTime: string;
}) {
  const [purpose, setPurpose] = useState("invoice");
  const billed = seeded
    .map((item) => {
      const name = products.find((product) => product.id === item.productId)?.name ?? "Equipment";
      return `${item.quantity} × ${name}`;
    })
    .join(", ");

  return (
    <JobFold title="For the office" hint="Invoice the client, book another visit, or send a request">
      <form action={createOfficeFollowUp} className="grid min-w-0 gap-3">
        <input type="hidden" name="returnTo" value="/schedule" />
        <input type="hidden" name="keep_job" value={jobId} />
        <input type="hidden" name="jobId" value={jobId} />
        <p className="text-sm text-ink-soft">Admin, NOC and the store see it on Jobs. It is not added to your crew.</p>
        <Field label="What should they do">
          <ChoiceField
            name="purpose"
            label="What should they do"
            value={purpose}
            onChange={setPurpose}
            options={[
              { value: "invoice", label: "Invoice the client" },
              { value: "visit", label: "Book another visit" },
              { value: "other", label: "Something else" },
            ]}
          />
        </Field>
        {purpose === "other" ? (
          <Field label="Title">
            <TitleInput placeholder="What the office should handle" className={inputClass} />
          </Field>
        ) : null}
        {purpose === "invoice" ? (
          <>
            <InvoiceAmount prices={prices} charges={charges} />
            {billed ? <p className="rounded-md bg-paper px-3 py-2 text-sm text-ink-soft">Billed for: {billed}</p> : null}
            {seeded.map((item) => (
              <span key={item.productId}>
                <input type="hidden" name="itemProductId" value={item.productId} />
                <input type="hidden" name="itemQuantity" value={item.quantity} />
              </span>
            ))}
          </>
        ) : null}
        {purpose === "visit" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date">
              <input type="date" name="scheduledOn" required defaultValue={tomorrow} min={today} className={inputClass} />
            </Field>
            <Field label="Time">
              <input type="time" name="startTime" required defaultValue={defaultTime} className={inputClass} />
            </Field>
          </div>
        ) : null}
        <Field label="Note">
          <textarea name="note" maxLength={500} rows={3} placeholder="What was used, or when the client wants you back" className={inputClass} />
        </Field>
        <SubmitButton className="w-full">Send to the office</SubmitButton>
      </form>
    </JobFold>
  );
}
