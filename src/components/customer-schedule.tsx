"use client";

import { useState } from "react";
import { ScheduleJobForm } from "@/components/schedule-job-form";

export function CustomerSchedule({
  customerId,
  keepQ,
  keepSite,
  keepSites,
  keepPage,
  people,
  location,
  contactPhone,
}: {
  customerId: string;
  keepQ: string;
  keepSite: string;
  keepSites: string;
  keepPage: number;
  people: { id: string; name: string }[];
  location: string;
  contactPhone: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-4 border-t border-line pt-4">
      <button type="button" aria-expanded={open} onClick={() => setOpen((current) => !current)} className={open ? activeClass : idleClass}>
        Schedule job
      </button>
      {open ? (
        <ScheduleJobForm
          people={people}
          location={location}
          contactPhone={contactPhone}
          onCancel={() => setOpen(false)}
          hidden={
            <>
              <input type="hidden" name="returnTo" value="/customers" />
              <input type="hidden" name="customerId" value={customerId} />
              {keepQ ? <input type="hidden" name="keep_q" value={keepQ} /> : null}
              {keepSite ? <input type="hidden" name="keep_site" value={keepSite} /> : null}
              {keepSites === "with" || keepSites === "without" ? <input type="hidden" name="keep_sites" value={keepSites} /> : null}
              {keepPage > 1 ? <input type="hidden" name="keep_page" value={String(keepPage)} /> : null}
              <input type="hidden" name="keep_id" value={customerId} />
            </>
          }
        />
      ) : null}
    </div>
  );
}

const idleClass = "rounded-md border border-line bg-card px-3 py-2 text-sm font-medium text-ink";
const activeClass = "rounded-md border border-pine bg-pine/10 px-3 py-2 text-sm font-medium text-pine";
