"use client";

import { useState } from "react";
import { createCompany } from "@/actions/system";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";

export function AddCompanyButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg bg-pine px-4 py-2 text-sm font-medium text-white">
        + Add company
      </button>
      {open ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4">
          <div role="dialog" aria-modal="true" aria-label="Add company" className="w-full max-w-md rounded-xl border border-line bg-card p-5 text-ink shadow-xl">
            <h2 className="text-lg font-semibold">Add company</h2>
            <p className="mt-1 text-sm text-ink-soft">Creates the company, a main warehouse, and its first admin.</p>
            <form action={createCompany} className="mt-4 grid gap-3">
              <input type="hidden" name="returnTo" value="/system" />
              <Field label="Company name">
                <input name="company" required autoFocus className={inputClass} />
              </Field>
              <Field label="Admin name">
                <input name="name" required className={inputClass} />
              </Field>
              <Field label="Admin email">
                <input name="email" type="email" required className={inputClass} />
              </Field>
              <Field label="Admin password">
                <input name="password" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
              </Field>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-line bg-card px-3 py-2 text-sm text-ink">
                  Cancel
                </button>
                <SubmitButton>Add company</SubmitButton>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
