"use client";

import { useMemo, useState } from "react";
import { issueAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { SubmitButton } from "@/components/submit-button";
import { inputClass } from "@/components/ui";

type Serial = { id: string; serialNumber: string };
type Row = {
  warehouseId: string;
  productId: string;
  name: string;
  unit: string;
  tracking: "SERIAL" | "QUANTITY";
  available: number;
  serials: Serial[];
};

export function TechnicianTake({
  plate,
  jobId,
  jobTitle,
  needs,
  warehouses,
  rows,
}: {
  plate: string;
  jobId: string;
  jobTitle: string;
  needs: { productId: string; name: string; quantity: number }[];
  warehouses: { id: string; name: string }[];
  rows: Row[];
}) {
  const stocked = warehouses.filter((warehouse) => rows.some((row) => row.warehouseId === warehouse.id));
  const [warehouseId, setWarehouseId] = useState(stocked[0]?.id ?? "");
  const visible = useMemo(() => rows.filter((row) => row.warehouseId === warehouseId), [rows, warehouseId]);
  const [qty, setQty] = useState<Record<string, number>>(() => prefill(visible, needs));
  const [picked, setPicked] = useState<string[]>([]);

  function chooseWarehouse(next: string) {
    const lines = rows.filter((row) => row.warehouseId === next);
    setWarehouseId(next);
    setQty(prefill(lines, needs));
    setPicked([]);
  }

  const count =
    Object.entries(qty).reduce((sum, [, value]) => sum + value, 0) + picked.length;

  return (
    <div>
      <a href={jobId ? `/schedule?job=${jobId}` : "/vehicles"} className="text-sm font-medium text-pine">
        ‹ Take equipment
      </a>
      {jobTitle ? (
        <section className="mt-4 rounded-xl border border-line bg-card p-4">
          <p className="text-sm text-ink-soft">For job</p>
          <p className="font-medium">{jobTitle}</p>
          {needs.length > 0 ? (
            <p className="mt-1 text-sm text-ink-soft">
              Needs {needs.map((item) => `${item.quantity} × ${item.name}`).join(", ")}
            </p>
          ) : null}
        </section>
      ) : null}
      <form action={issueAction} className="mt-4 grid gap-3">
        <input type="hidden" name="returnTo" value={jobId ? "/schedule" : "/vehicles"} />
        {jobId ? <input type="hidden" name="keep_job" value={jobId} /> : null}
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Take from</span>
          <ChoiceField
            name="warehouseId"
            label="Take from"
            value={warehouseId}
            onChange={chooseWarehouse}
            options={
              stocked.length === 0
                ? [{ value: "", label: "No warehouse has stock" }]
                : stocked.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))
            }
          />
        </label>
        <ul className="grid gap-3">
          {visible.map((row) => {
            const need = needs.find((item) => item.productId === row.productId);
            if (row.tracking === "SERIAL") {
              return (
                <li key={row.productId} className="rounded-xl border border-line bg-card p-4">
                  <p className="font-medium">{row.name}</p>
                  <p className="text-sm text-ink-soft">
                    {row.serials.length} here{need ? ` · job needs ${need.quantity}` : ""}
                  </p>
                  <ul className="mt-3 grid gap-2">
                    {row.serials.map((serial) => (
                      <li key={serial.id}>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            name="serialId"
                            value={serial.id}
                            checked={picked.includes(serial.id)}
                            onChange={() =>
                              setPicked((current) =>
                                current.includes(serial.id) ? current.filter((id) => id !== serial.id) : [...current, serial.id],
                              )
                            }
                            className="size-4"
                          />
                          <span className="font-mono">{serial.serialNumber}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            }
            const value = qty[row.productId] ?? 0;
            return (
              <li key={row.productId} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card p-4">
                <span>
                  <span className="block font-medium">{row.name}</span>
                  <span className="block text-sm text-ink-soft">
                    {row.available} {row.unit} here{need ? ` · job needs ${need.quantity}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <button type="button" className="size-9 rounded-md border border-line" onClick={() => setQty((current) => ({ ...current, [row.productId]: Math.max(0, value - 1) }))}>
                    −
                  </button>
                  <input
                    name={`qty_${row.productId}`}
                    value={value}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      setQty((current) => ({
                        ...current,
                        [row.productId]: Number.isInteger(next) ? Math.min(row.available, Math.max(0, next)) : 0,
                      }));
                    }}
                    inputMode="numeric"
                    className="w-14 rounded-md border border-line bg-transparent text-center"
                  />
                  <button type="button" className="size-9 rounded-md border border-line" onClick={() => setQty((current) => ({ ...current, [row.productId]: Math.min(row.available, value + 1) }))}>
                    +
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
        <SubmitButton disabled={count < 1 || !warehouseId} className="w-full">
          Take onto {plate}
        </SubmitButton>
      </form>
    </div>
  );
}

function prefill(rows: Row[], needs: { productId: string; quantity: number }[]) {
  const next: Record<string, number> = {};
  for (const row of rows) {
    if (row.tracking !== "QUANTITY") continue;
    const need = needs.find((item) => item.productId === row.productId);
    next[row.productId] = need ? Math.min(row.available, need.quantity) : 0;
  }
  return next;
}
