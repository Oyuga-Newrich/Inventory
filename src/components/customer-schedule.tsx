"use client";

import { useState } from "react";
import { ScheduleJobForm } from "@/components/schedule-job-form";
import type { WorkPriceItem } from "@/lib/prices";

export function CustomerSchedule({
  customerId,
  keepQ,
  keepSite,
  keepSites,
  keepPage,
  people,
  location,
  contactPhone,
  prices,
}: {
  prices: WorkPriceItem[];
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
    <div className="mt-5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-pine px-4 text-sm font-medium text-white"
      >
        {open ? "Close schedule" : "Schedule job"}
      </button>
      {open ? (
        <ScheduleJobForm
          prices={prices}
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