"use client";

import { useState } from "react";
import { createCustomer } from "@/actions/catalog";
import { ChoiceField } from "@/components/choice-field";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";

export function AddCustomerButton({ query, siteNames }: { query: string; siteNames: string[] }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg bg-pine px-4 py-2 text-sm font-medium text-white">
        + Add customer
      </button>
      {open ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4">
          <div role="dialog" aria-modal="true" aria-label="Add customer" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-5 text-ink shadow-xl">
            <h2 className="text-lg font-semibold">Add customer</h2>
            <form action={createCustomer} className="mt-4 grid gap-3">
              <input type="hidden" name="returnTo" value="/customers" />
              {query ? <input type="hidden" name="keep_q" value={query} /> : null}
              <Field label="Account number">
                <input name="accountNumber" required autoFocus className={inputClass} placeholder="Billing account number" />
              </Field>
              <Field label="Name">
                <input name="name" required className={inputClass} />
              </Field>
              <Field label="Phone">
                <input name="phone" required className={inputClass} />
              </Field>
              <Field label="Area">
                <input name="location" className={inputClass} placeholder="e.g. Syokimau" />
              </Field>
              <Field label="Pin or place">
                <input name="pin" className={inputClass} placeholder="Maps link, coordinates, or Kitengela, Acacia Road" />
              </Field>
              <Field label="Site">
                {siteNames.length === 0 ? (
                  <p className="text-sm text-ink-soft">No site names yet. Add them in Settings, then pick one here.</p>
                ) : (
                  <ChoiceField
                    name="siteName"
                    label="Site"
                    defaultValue=""
                    options={[{ value: "", label: "No site" }, ...siteNames.map((name) => ({ value: name, label: name }))]}
                  />
                )}
              </Field>
              {siteNames.length > 0 ? <p className="text-xs text-ink-soft">Optional. Pick where this client is connected from.</p> : null}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-line bg-card px-3 py-2 text-sm text-ink">
                  Cancel
                </button>
                <SubmitButton>Add customer</SubmitButton>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
