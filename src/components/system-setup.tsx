"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createSystemAdmin, systemAdminAvailable } from "@/actions/auth";
import { Mark, Wordmark } from "@/components/logo";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";

export function SystemSetup({ size, tone = "ink" }: { size: number; tone?: "ink" | "light" }) {
  const taps = useRef(0);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState(false);
  const [error, setError] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  async function openPanel() {
    setError("");
    setAvailable(await systemAdminAvailable());
    setOpen(true);
  }

  function tap() {
    taps.current += 1;
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => {
      taps.current = 0;
    }, 2500);
    if (taps.current < 7) return;
    taps.current = 0;
    if (resetTimer.current) clearTimeout(resetTimer.current);
    void openPanel();
  }

  return (
    <>
      <button type="button" onClick={tap} className="inline-flex items-center gap-2.5 text-left">
        <Mark size={size} />
        <span className="text-lg leading-none">
          <Wordmark tone={tone} />
        </span>
      </button>
      {mounted && open
        ? createPortal(
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4">
          <div role="dialog" aria-modal="true" aria-label="System admin" className="w-full max-w-md rounded-xl border border-line bg-card p-5 text-ink shadow-xl">
            <h2 className="text-lg font-semibold">System admin</h2>
            {available ? (
              <>
                <p className="mt-1 text-sm text-ink-soft">This account manages every company. It can only be created once.</p>
                <form
                  className="mt-4 grid gap-3"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    setError("");
                    const result = await createSystemAdmin(new FormData(event.currentTarget));
                    if (result?.error) setError(result.error);
                  }}
                >
                  <Field label="Name">
                    <input name="name" required autoFocus className={inputClass} />
                  </Field>
                  <Field label="Email">
                    <input name="email" type="email" required autoComplete="off" className={inputClass} />
                  </Field>
                  <Field label="Password">
                    <input name="password" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
                  </Field>
                  {error ? <p className="text-sm text-danger">{error}</p> : null}
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-line bg-card px-3 py-2 text-sm text-ink">
                      Cancel
                    </button>
                    <SubmitButton>Create system admin</SubmitButton>
                  </div>
                </form>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-ink-soft">A system admin already exists. Sign in with that account.</p>
                <div className="mt-4 flex justify-end">
                  <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-line bg-card px-3 py-2 text-sm text-ink">
                    Close
                  </button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body,
      )
        : null}
    </>
  );
}
