"use client";

import { useState } from "react";
import { VehicleActions } from "@/components/vehicle-actions";

type Line = { name: string; detail: string };

export function TechnicianKit({
  vehicle,
  lines,
  warehouses,
}: {
  vehicle: {
    id: string;
    name: string;
    plate: string;
    serials: { id: string; serialNumber: string; productId: string; productName: string; unit: string; testing: boolean }[];
    balances: { productId: string; productName: string; unit: string; quantity: number }[];
  };
  lines: Line[];
  warehouses: { id: string; name: string }[];
}) {
  const [returning, setReturning] = useState(false);
  const [using, setUsing] = useState(false);
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Equipment</h1>
      <p className="mt-1 text-sm text-ink-soft">
        On {vehicle.name} · {vehicle.plate}. For a visit that was not scheduled, use the equipment and write where it was used.
      </p>
      <section className="mt-4 rounded-xl border border-line bg-card p-4">
        {lines.length === 0 ? (
          <p className="text-sm text-ink-soft">Nothing is on this car yet.</p>
        ) : (
          <ul className="grid gap-3 text-sm">
            {lines.map((line) => (
              <li key={line.name} className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{line.name}</span>
                <span className="text-ink-soft">{line.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="mt-4 grid gap-3">
        <button type="button" onClick={() => { setReturning(false); setUsing(true); }} className="min-h-11 rounded-md bg-pine px-4 text-sm font-medium text-white">
          Use equipment
        </button>
        <a href="/vehicles?take=1" className="inline-flex min-h-11 items-center justify-center rounded-md border border-line px-4 text-sm font-medium">
          Take equipment from a warehouse
        </a>
        <button type="button" onClick={() => { setUsing(false); setReturning(true); }} className="min-h-11 rounded-md border border-line px-4 text-sm font-medium">
          Return unused stock
        </button>
      </div>
      {using ? (
        <VehicleActions
          kind="use"
          productId=""
          vehicle={vehicle}
          others={[]}
          sites={[]}
          hotspots={[]}
          warehouses={warehouses}
          warehouseStock={[]}
          includeHotspot={false}
          hideQuantity={false}
          useOnly
          onClose={() => setUsing(false)}
        />
      ) : null}
      {returning ? (
        <VehicleActions
          kind="return"
          productId=""
          vehicle={vehicle}
          others={[]}
          sites={[]}
          hotspots={[]}
          warehouses={warehouses}
          warehouseStock={[]}
          includeHotspot={false}
          hideQuantity={false}
          onClose={() => setReturning(false)}
        />
      ) : null}
    </div>
  );
}
