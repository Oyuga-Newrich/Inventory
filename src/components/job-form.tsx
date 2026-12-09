"use client";

import Link from "next/link";
import { useState } from "react";
import { installAction, installHotspotAction, takeForTestingAction } from "@/actions/stock";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";

type SerialChoice = { id: string; serialNumber: string; productName: string };
type BalanceChoice = { id: string; productId: string; quantity: number; productName: string; unit: string };

const JOBS = [
  { id: "install", label: "Install at a customer" },
  { id: "test", label: "Take for testing" },
  { id: "hotspot", label: "Install at a hotspot" },
] as const;

type Job = (typeof JOBS)[number]["id"];

export function JobForm({
  vehicleId,
  serials,
  balances,
  sites,
  hotspots,
  hideQuantity = false,
}: {
  vehicleId: string;
  serials: SerialChoice[];
  balances: BalanceChoice[];
  sites: { id: string; label: string }[];
  hotspots: { id: string; label: string }[];
  hideQuantity?: boolean;
}) {
  const [job, setJob] = useState<Job>("install");
  const action = job === "test" ? takeForTestingAction : job === "hotspot" ? installHotspotAction : installAction;
  const needsSerial = job === "test" || job === "hotspot";

  return (
    <form action={action} className="grid gap-3">
      <h3 className="text-sm font-medium">Record what this equipment is for</h3>
      <input type="hidden" name="returnTo" value="/vehicles" />
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <Field label="Job">
        <select className={inputClass} value={job} onChange={(event) => setJob(event.target.value as Job)}>
          {JOBS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      {serials.length === 0 && needsSerial ? (
        <p className="text-sm text-ink-soft">This job uses a serial number from the car.</p>
      ) : (
        serials.map((serial) => (
          <label key={serial.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="serialId" value={serial.id} className="size-4" />
            <span className="font-mono text-xs">{serial.serialNumber}</span>
            <span>{serial.productName}</span>
          </label>
        ))
      )}
      {job === "install"
        ? balances.map((balance) => (
            <label key={balance.id} className="grid gap-1 text-sm sm:grid-cols-[1fr_120px] sm:items-center">
              <span>
                {hideQuantity ? balance.productName : `${balance.productName} (${balance.quantity} ${balance.unit})`}
              </span>
              <input
                name={`qty_${balance.productId}`}
                type="number"
                min={0}
                max={balance.quantity}
                placeholder="Qty"
                className={inputClass}
              />
            </label>
          ))
        : null}
      {job === "install" ? (
        sites.length === 0 ? (
          <p className="text-sm text-ink-soft">
            <Link href="/customers" className="font-medium text-pine">
              Add the customer and site
            </Link>{" "}
            before an installation.
          </p>
        ) : (
          <Field label="Customer site">
            <select name="siteId" required className={inputClass} defaultValue={sites[0]?.id}>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.label}
                </option>
              ))}
            </select>
          </Field>
        )
      ) : null}
      {job === "hotspot" ? (
        hotspots.length === 0 ? (
          <p className="text-sm text-ink-soft">
            <Link href="/hotspots" className="font-medium text-pine">
              Add a hotspot
            </Link>{" "}
            before installing equipment that has no customer.
          </p>
        ) : (
          <Field label="Hotspot">
            <select name="hotspotId" required className={inputClass} defaultValue={hotspots[0]?.id}>
              {hotspots.map((hotspot) => (
                <option key={hotspot.id} value={hotspot.id}>
                  {hotspot.label}
                </option>
              ))}
            </select>
          </Field>
        )
      ) : null}
      {job === "test" ? (
        <p className="text-sm text-ink-soft">The unit stays on this car and is not available to install until the test is finished.</p>
      ) : null}
      <Field label="Note">
        <input name="note" className={inputClass} placeholder={job === "install" ? "What was installed" : "What this is for"} />
      </Field>
      <div>
        <SubmitButton>
          {job === "test" ? "Take for testing" : job === "hotspot" ? "Install at hotspot" : "Record installation"}
        </SubmitButton>
      </div>
    </form>
  );
}
