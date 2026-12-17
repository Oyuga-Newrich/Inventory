"use client";

import Link from "next/link";
import { useState } from "react";
import { installAction, installHotspotAction, takeForTestingAction, useUpAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";

type SerialChoice = { id: string; serialNumber: string; productName: string };
type BalanceChoice = { id: string; productId: string; quantity: number; productName: string; unit: string };

const JOBS = [
  { id: "install", label: "Install at a customer" },
  { id: "use", label: "Maintenance" },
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
  includeHotspot = true,
  keepVehicle = "",
}: {
  vehicleId: string;
  serials: SerialChoice[];
  balances: BalanceChoice[];
  sites: { id: string; label: string }[];
  hotspots: { id: string; label: string }[];
  hideQuantity?: boolean;
  includeHotspot?: boolean;
  keepVehicle?: string;
}) {
  const jobs = includeHotspot ? JOBS : JOBS.filter((option) => option.id !== "hotspot");
  const [job, setJob] = useState<Job>("install");
  const action =
    job === "test" ? takeForTestingAction : job === "hotspot" ? installHotspotAction : job === "use" ? useUpAction : installAction;
  const needsSerial = job === "test" || job === "hotspot";

  return (
    <form action={action} className="grid gap-3">
      <h3 className="text-sm font-medium">Record what this equipment is for</h3>
      <input type="hidden" name="returnTo" value="/vehicles" />
      <input type="hidden" name="vehicleId" value={vehicleId} />
      {keepVehicle ? (
        <>
          <input type="hidden" name="keep_vehicle" value={keepVehicle} />
          <input type="hidden" name="keep_tab" value="fleet" />
          <input type="hidden" name="keep_panel" value="use" />
        </>
      ) : null}
      <Field label="Job">
        <ChoiceField label="Job" value={job} onChange={(next) => setJob(next as Job)} options={jobs.map((option) => ({ value: option.id, label: option.label }))} />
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
      {job === "use" ? (
        balances.length === 0 && serials.length === 0 ? (
          <p className="text-sm text-ink-soft">Nothing on this car can be recorded as maintenance.</p>
        ) : (
          <>
            <p className="text-sm text-ink-soft">No customer is required. Tick a serial above, or enter a quantity, and say why the maintenance was done or where.</p>
            {balances.map((balance) => (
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
            ))}
          </>
        )
      ) : null}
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
            <ChoiceField name="siteId" label="Customer site" defaultValue={sites[0]?.id ?? ""} options={sites.map((site) => ({ value: site.id, label: site.label }))} />
          </Field>
        )
      ) : null}
      {job === "hotspot" ? (
        hotspots.length === 0 ? (
          <p className="text-sm text-ink-soft">Ask an admin to add the hotspot on the Hotspots page.</p>
        ) : (
          <Field label="Hotspot">
            <ChoiceField
              name="hotspotId"
              label="Hotspot"
              defaultValue={hotspots[0]?.id ?? ""}
              options={hotspots.map((hotspot) => ({ value: hotspot.id, label: hotspot.label }))}
            />
          </Field>
        )
      ) : null}
      {job === "test" ? (
        <p className="text-sm text-ink-soft">The unit stays on this car and is not available to install until the test is finished.</p>
      ) : null}
      <Field label={job === "use" ? "Reason or where" : "Note"}>
        <input
          name="note"
          required={job === "use"}
          className={inputClass}
          placeholder={job === "install" ? "What was installed" : job === "use" ? "Why the maintenance was done, or where" : "What this is for"}
        />
      </Field>
      <div>
        <SubmitButton>
          {job === "test" ? "Take for testing" : job === "hotspot" ? "Install at hotspot" : job === "use" ? "Record maintenance" : "Record installation"}
        </SubmitButton>
      </div>
    </form>
  );
}
