"use client";

import { useState } from "react";
import { reportStolenAction, retrieveAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { ScheduleJobForm } from "@/components/schedule-job-form";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";
import type { WorkPriceItem } from "@/lib/prices";

type Serial = { id: string; serialNumber: string; productName: string };
type Vehicle = { id: string; name: string; plate: string };
type Person = { id: string; name: string };

export function HotspotActions({
  hotspotId,
  keepQ,
  keepPage,
  serials,
  vehicles,
  technicianVehicle,
  pickVehicle,
  canRetrieve,
  canSchedule,
  canMarkStolen,
  people,
  location,
  contactPhone,
  prices,
}: {
  prices: WorkPriceItem[];
  hotspotId: string;
  keepQ: string;
  keepPage: number;
  serials: Serial[];
  vehicles: Vehicle[];
  technicianVehicle: Vehicle | null;
  pickVehicle: boolean;
  canRetrieve: boolean;
  canSchedule: boolean;
  canMarkStolen: boolean;
  people: Person[];
  location: string;
  contactPhone: string;
}) {
  const [open, setOpen] = useState<"schedule" | "retrieve" | "stolen" | null>(null);
  const showRetrieve = canRetrieve && serials.length > 0;
  if (!canSchedule && !showRetrieve && !canMarkStolen) return null;

  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex flex-wrap gap-2">
        {canSchedule ? (
          <button type="button" aria-expanded={open === "schedule"} onClick={() => setOpen(open === "schedule" ? null : "schedule")} className={triggerClass(open === "schedule")}>
            Schedule job
          </button>
        ) : null}
        {showRetrieve ? (
          <button type="button" aria-expanded={open === "retrieve"} onClick={() => setOpen(open === "retrieve" ? null : "retrieve")} className={triggerClass(open === "retrieve")}>
            Retrieve to car
          </button>
        ) : null}
        {canMarkStolen ? (
          <button type="button" aria-expanded={open === "stolen"} onClick={() => setOpen(open === "stolen" ? null : "stolen")} className={triggerClass(open === "stolen")}>
            Mark stolen
          </button>
        ) : null}
      </div>
      {open === "schedule" && canSchedule ? (
        <ScheduleJobForm
          prices={prices}
          people={people}
          location={location}
          contactPhone={contactPhone}
          onCancel={() => setOpen(null)}
          hidden={<Keep hotspotId={hotspotId} keepQ={keepQ} keepPage={keepPage} />}
        />
      ) : null}
      {open === "stolen" ? (
        <form action={reportStolenAction} className="mt-3 grid gap-3">
          <Keep hotspotId={hotspotId} keepQ={keepQ} keepPage={keepPage} />
          <p className="text-sm text-ink-soft">Every unit still here leaves stock and stays in history as stolen.</p>
          <Field label="Note">
            <input name="note" required className={inputClass} placeholder="What was taken" />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="confirm" value="yes" required className="size-4" />
            This hotspot was stolen
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(null)} className="rounded-md border border-line bg-card px-3 py-2 text-sm text-ink">
              Cancel
            </button>
            <SubmitButton tone="danger">Mark stolen</SubmitButton>
          </div>
        </form>
      ) : null}
      {open === "retrieve" && showRetrieve ? (
        <form action={retrieveAction} className="mt-3 grid gap-3">
          <Keep hotspotId={hotspotId} keepQ={keepQ} keepPage={keepPage} />
          {serials.map((serial) => (
            <label key={serial.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="serialId" value={serial.id} className="size-4" />
              <span className="font-mono text-xs">{serial.serialNumber}</span>
              <span>{serial.productName}</span>
            </label>
          ))}
          {technicianVehicle ? (
            <p className="text-sm text-ink-soft">
              Retrieved units go onto {technicianVehicle.name} · {technicianVehicle.plate}.
            </p>
          ) : pickVehicle && vehicles.length === 0 ? (
            <p className="text-sm text-ink-soft">Add a vehicle before retrieving equipment onto a car.</p>
          ) : pickVehicle ? (
            <Field label="Car">
              <ChoiceField
                name="vehicleId"
                label="Car"
                defaultValue={vehicles[0]?.id ?? ""}
                options={vehicles.map((vehicle) => ({ value: vehicle.id, label: `${vehicle.name} · ${vehicle.plate}` }))}
              />
            </Field>
          ) : (
            <p className="text-sm text-ink-soft">Choose the car you are in before retrieving equipment.</p>
          )}
          <Field label="Note">
            <input name="note" className={inputClass} placeholder="Why it came down" />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(null)} className="rounded-md border border-line bg-card px-3 py-2 text-sm text-ink">
              Cancel
            </button>
            <SubmitButton tone="ghost" disabled={!technicianVehicle && (!pickVehicle || vehicles.length === 0)}>
              Retrieve to car
            </SubmitButton>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function triggerClass(active: boolean) {
  return active
    ? "rounded-md border border-pine bg-pine/10 px-3 py-2 text-sm font-medium text-pine"
    : "rounded-md border border-line bg-card px-3 py-2 text-sm font-medium text-ink";
}

function Keep({ hotspotId, keepQ, keepPage }: { hotspotId: string; keepQ: string; keepPage: number }) {
  return (
    <>
      <input type="hidden" name="returnTo" value="/hotspots" />
      <input type="hidden" name="hotspotId" value={hotspotId} />
      {keepQ ? <input type="hidden" name="keep_q" value={keepQ} /> : null}
      {keepPage > 1 ? <input type="hidden" name="keep_page" value={String(keepPage)} /> : null}
      <input type="hidden" name="keep_id" value={hotspotId} />
    </>
  );
}
