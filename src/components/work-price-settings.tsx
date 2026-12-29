"use client";

import { useState } from "react";
import { addWorkPrice, removeWorkPrice, updateWorkPrice } from "@/actions/prices";
import { SubmitButton } from "@/components/submit-button";
import { Empty, Field, inputClass } from "@/components/ui";
import { bothPrices, priceInput, type WorkPriceItem } from "@/lib/prices";

export function WorkPriceSettings({ prices }: { prices: WorkPriceItem[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div>
      <p className="mb-4 text-sm text-ink-soft">
        Add each type of work and its price. If the work costs more away from your local area, add an away price. Leave it empty when the price is the same everywhere. Everyone in the company can look these up on Service charges and use them to work out an invoice.
      </p>
      <form action={addWorkPrice} className="grid gap-3">
        <PriceFields />
        <div>
          <SubmitButton>Add service charge</SubmitButton>
        </div>
      </form>
      {prices.length === 0 ? (
        <div className="mt-4">
          <Empty>No service charges yet. Add work such as installation, an extra router, or cable per meter.</Empty>
        </div>
      ) : (
        <ul className="mt-4 grid gap-3">
          {prices.map((item) => (
            <li key={item.id} className="border-t border-line pt-3">
              {editing === item.id ? (
                <form action={updateWorkPrice} className="grid gap-3">
                  <input type="hidden" name="priceId" value={item.id} />
                  <PriceFields item={item} />
                  <div className="flex flex-wrap gap-2">
                    <SubmitButton>Save</SubmitButton>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-card px-4 py-2 text-base font-medium md:min-h-0 md:text-sm"
                    >
                      Cancel
                    </button>
                    <SubmitButton formAction={removeWorkPrice} formNoValidate tone="softDanger" className="sm:ml-auto">
                      Remove
                    </SubmitButton>
                  </div>
                </form>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{item.name}</p>
                    <p className="text-sm text-ink-soft">{bothPrices(item)}</p>
                    {item.details ? <p className="mt-0.5 break-words text-xs text-ink-soft">{item.details}</p> : null}
                  </div>
                  <button
                    type="button"
                    aria-label={`Edit ${item.name}`}
                    onClick={() => setEditing(item.id)}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-line bg-card px-4 py-2 text-base font-medium hover:bg-paper md:min-h-0 md:text-sm"
                  >
                    Edit
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PriceFields({ item }: { item?: WorkPriceItem }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Field label="Type of work">
          <input name="name" required maxLength={80} defaultValue={item?.name} placeholder="Extra router" className={inputClass} />
        </Field>
        <Field label="Charged per">
          <input name="unit" maxLength={20} defaultValue={item?.unit ?? "each"} placeholder="each, meter" className={inputClass} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Local price (KES)">
          <input name="price" required inputMode="decimal" defaultValue={item ? priceInput(item.price) : ""} placeholder="2500" className={inputClass} />
        </Field>
        <Field label="Away price (KES, optional)">
          <input name="awayPrice" inputMode="decimal" defaultValue={item ? priceInput(item.awayPrice) : ""} placeholder="Same as local" className={inputClass} />
        </Field>
      </div>
      <Field label="Details for the client (optional)">
        <input name="details" maxLength={300} defaultValue={item?.details} placeholder="Includes setup and testing" className={inputClass} />
      </Field>
    </>
  );
}
