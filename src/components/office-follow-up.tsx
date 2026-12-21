"use client";

import { useState } from "react";
import { createOfficeFollowUp } from "@/actions/jobs";
import { ChoiceField } from "@/components/choice-field";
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
}: {
  jobId: string;
  products: Product[];
  seeded: Seed[];
  today: string;
  tomorrow: string;
  defaultTime: string;
}) {
  const [purpose, setPurpose] = useState("invoice");
  const [rows, setRows] = useState<{ key: string; productId: string; quantity: string }[]>(
    seeded.map((item, index) => ({ key: `used-${index}`, productId: item.productId, quantity: String(item.quantity) })),
  );

  return (
    <form action={createOfficeFollowUp} className="grid min-w-0 gap-3 rounded-xl border border-line bg-card p-4">
      <input type="hidden" name="returnTo" value="/schedule" />
      <input type="hidden" name="keep_job" value={jobId} />
      <input type="hidden" name="jobId" value={jobId} />
      <div>
        <h2 className="text-base font-semibold">For the office</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Invoice the client, book another visit, or send anything else from this job. Admin, NOC, and the store see it on Jobs. It is not added to your crew.
        </p>
      </div>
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
        <Field label="Amount to invoice (KES)">
          <input name="invoiceAmount" required inputMode="decimal" placeholder="1500" className={inputClass} />
        </Field>
      ) : null}
      {purpose === "visit" ? (
        <div className="grid grid-cols-2 gap-3">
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
      <div>
        <p className="mb-1.5 text-sm font-medium">Equipment</p>
        <p className="mb-2 text-xs text-ink-soft">
          {purpose === "invoice" ? "What the client should be billed for." : "What the next visit needs, if any."}
        </p>
        <div className="grid gap-2">
          {rows.map((row) => (
            <div key={row.key} className="grid min-w-0 grid-cols-[minmax(0,1fr)_4.5rem_auto] items-center gap-2">
              <ChoiceField
                name="itemProductId"
                label="Equipment"
                value={row.productId}
                onChange={(next) => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, productId: next } : item)))}
                className="min-w-0"
                options={[{ value: "", label: "Choose a product" }, ...products.map((product) => ({ value: product.id, label: product.name }))]}
              />
              <input
                name="itemQuantity"
                type="number"
                min={1}
                value={row.quantity}
                onChange={(event) => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, quantity: event.target.value } : item)))}
                className={inputClass}
                aria-label="Quantity"
              />
              <button type="button" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))} className="whitespace-nowrap text-sm text-ink-soft">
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
      <SubmitButton className="w-full">Send to the office</SubmitButton>
    </form>
  );
}
