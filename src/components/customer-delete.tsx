"use client";

import { useState } from "react";
import { deleteCustomer } from "@/actions/catalog";
import { SubmitButton } from "@/components/submit-button";

export function CustomerDelete({
  customerId,
  keepQ,
  keepSite,
  keepSites,
  keepPage,
}: {
  customerId: string;
  keepQ: string;
  keepSite: string;
  keepSites: string;
  keepPage: number;
}) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-5 text-sm font-medium text-danger">
        Delete options
      </button>
    );
  }

  return (
    <div className="mt-5">
      <form action={deleteCustomer} className="rounded-xl bg-danger/10 p-4">
        <input type="hidden" name="returnTo" value="/customers" />
        {keepQ ? <input type="hidden" name="keep_q" value={keepQ} /> : null}
        {keepSite ? <input type="hidden" name="keep_site" value={keepSite} /> : null}
        {keepSites !== "all" ? <input type="hidden" name="keep_sites" value={keepSites} /> : null}
        {keepPage > 1 ? <input type="hidden" name="keep_page" value={String(keepPage)} /> : null}
        <input type="hidden" name="customerId" value={customerId} />
        <p className="text-sm text-danger">This removes the account and its site. Jobs stay without this client. Installed equipment has to be retrieved first.</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-danger">
            <input type="checkbox" name="confirm" value="yes" required className="size-4" />
            Delete this client
          </label>
          <SubmitButton tone="danger">Delete</SubmitButton>
        </div>
      </form>
      <button type="button" onClick={() => setOpen(false)} className="mt-3 text-sm font-medium text-danger">
        Hide delete options
      </button>
    </div>
  );
}
