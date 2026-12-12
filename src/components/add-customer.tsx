"use client";

import { useState } from "react";
import { createCustomer } from "@/actions/catalog";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";

export function AddCustomerButton({ query }: { query: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg bg-pine px-4 py-2 text-sm font-medium text-white">
        + Add customer
      </button>
      {open ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4">
          <div role="dialog" aria-modal="true" aria-label="Add customer" className="w-full max-w-md rounded-xl border border-line bg-card p-5 text-ink shadow-xl">
            <h2 className="text-lg font-semibold">Add customer</h2>
            <form action={createCustomer} className="mt-4 grid gap-3">
              <input type="hidden" name="returnTo" value="/customers" />
              {query ? <input type="hidden" name="keep_q" value={query} /> : null}
              <Field label="Name">
                <input name="name" required autoFocus className={inputClass} />
              </Field>
              <Field label="Account number">
                <input name="accountNumber" required className={inputClass} placeholder="Billing account number" />
              </Field>
              <Field label="Phone">
                <input name="phone" required className={inputClass} />
              </Field>
              <Field label="Area">
                <input name="location" className={inputClass} placeholder="e.g. Syokimau" />
              </Field>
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
