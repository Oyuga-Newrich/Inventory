"use client";

import { useMemo, useState } from "react";
import { issueAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { SubmitButton } from "@/components/submit-button";
import { inputClass } from "@/components/ui";

type Product = { id: string; sku: string | null; name: string; category: string; tracking: "SERIAL" | "QUANTITY"; unit: string };
type Warehouse = { id: string; name: string };
type Vehicle = { id: string; name: string; plate: string; crew: string };
type Serial = { id: string; serialNumber: string; productId: string; warehouseId: string };
type Balance = { productId: string; warehouseId: string; quantity: number };

export function IssueForm({
  products,
  warehouses,
  vehicles,
  serials,
  balances,
  lockVehicle = false,
}: {
  products: Product[];
  warehouses: Warehouse[];
  vehicles: Vehicle[];
  serials: Serial[];
  balances: Balance[];
  lockVehicle?: boolean;
}) {
  const stockedWarehouses = useMemo(() => {
    return warehouses.filter((warehouse) => {
      const hasSerial = serials.some((serial) => serial.warehouseId === warehouse.id);
      const hasQuantity = balances.some((balance) => balance.warehouseId === warehouse.id && balance.quantity > 0);
      return hasSerial || hasQuantity;
    });
  }, [balances, serials, warehouses]);

  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? "");
  const [warehouseId, setWarehouseId] = useState(stockedWarehouses[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);

  const vehicle = vehicles.find((item) => item.id === vehicleId) ?? vehicles[0];
  const warehouse = stockedWarehouses.find((item) => item.id === warehouseId) ?? stockedWarehouses[0];
  const needle = query.trim().toLowerCase();

  const available = useMemo(() => {
    if (!warehouse) return [];
    return products.filter((product) => {
      if (product.tracking === "SERIAL") {
        return serials.some((serial) => serial.productId === product.id && serial.warehouseId === warehouse.id);
      }
      return (balances.find((balance) => balance.productId === product.id && balance.warehouseId === warehouse.id)?.quantity ?? 0) > 0;
    });
  }, [balances, products, serials, warehouse]);

  const categories = useMemo(() => {
    const names = new Set(available.map((product) => product.category).filter(Boolean));
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [available]);

  const matches = useMemo(() => {
    if (!needle && !category) return [];
    return available
      .filter((product) => !chosen.includes(product.id))
      .filter((product) => !category || product.category === category)
      .filter((product) => {
        if (!needle) return true;
        const units = serials.filter((serial) => serial.productId === product.id && serial.warehouseId === warehouse?.id);
        return (
          [product.name, product.sku ?? "", product.category, product.unit].some((value) => value.toLowerCase().includes(needle)) ||
          units.some((serial) => serial.serialNumber.toLowerCase().includes(needle))
        );
      })
      .slice(0, 40);
  }, [available, category, chosen, needle, serials, warehouse]);

  const picked = chosen
    .map((id) => available.find((product) => product.id === id))
    .filter((product): product is Product => Boolean(product));

  const serialGroups = useMemo(() => {
    if (!warehouse) return [];
    return picked
      .filter((product) => product.tracking === "SERIAL")
      .map((product) => {
        const units = serials.filter((serial) => serial.productId === product.id && serial.warehouseId === warehouse.id);
        return { product, units, visible: units };
      })
      .filter((group) => group.units.length > 0);
  }, [picked, serials, warehouse]);

  const bulk = useMemo(() => {
    if (!warehouse) return [];
    return picked
      .filter((product) => product.tracking === "QUANTITY")
      .map((product) => ({
        product,
        available: balances.find((balance) => balance.productId === product.id && balance.warehouseId === warehouse.id)?.quantity ?? 0,
      }))
      .filter((item) => item.available > 0);
  }, [balances, picked, warehouse]);

  const chosenSerials = serials.filter((serial) => selected.includes(serial.id) && serial.warehouseId === warehouse?.id);
  const lines = useMemo(() => {
    const rows: { id: string; text: string }[] = [];
    for (const product of products) {
      if (product.tracking === "SERIAL") {
        const count = chosenSerials.filter((serial) => serial.productId === product.id).length;
        if (count > 0) rows.push({ id: product.id, text: `${count} × ${product.name}` });
      } else {
        const quantity = Number(quantities[product.id] ?? 0);
        if (quantity > 0) rows.push({ id: product.id, text: `${quantity} × ${product.name}` });
      }
    }
    return rows;
  }, [chosenSerials, products, quantities]);

  function toggleSerial(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function toggleGroup(ids: string[], on: boolean) {
    setSelected((current) => {
      const rest = current.filter((id) => !ids.includes(id));
      return on ? [...rest, ...ids] : rest;
    });
  }

  function addProduct(id: string) {
    setChosen((current) => (current.includes(id) ? current : [...current, id]));
    const product = products.find((item) => item.id === id);
    if (product?.tracking === "SERIAL") setOpen(id);
    setQuery("");
  }

  function removeProduct(id: string) {
    setChosen((current) => current.filter((item) => item !== id));
    const ids = serials.filter((serial) => serial.productId === id).map((serial) => serial.id);
    setSelected((current) => current.filter((item) => !ids.includes(item)));
    setQuantities((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setOpen((current) => (current === id ? null : current));
  }

  function stockLabel(product: Product) {
    if (!warehouse) return "";
    if (product.tracking === "SERIAL") {
      const count = serials.filter((serial) => serial.productId === product.id && serial.warehouseId === warehouse.id).length;
      return `${count} in this warehouse`;
    }
    const count = balances.find((balance) => balance.productId === product.id && balance.warehouseId === warehouse.id)?.quantity ?? 0;
    return `${count} ${product.unit} in this warehouse`;
  }

  if (vehicles.length === 0) {
    return <p className="text-sm text-ink-soft">Add a vehicle before dispatching stock.</p>;
  }
  if (!warehouse) {
    return <p className="text-sm text-ink-soft">Receive stock into a warehouse before it can be dispatched.</p>;
  }

  return (
    <form action={issueAction} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <input type="hidden" name="returnTo" value="/issue" />
      {chosenSerials
        .filter((serial) => {
          const group = serialGroups.find((item) => item.product.id === serial.productId);
          return !(group && open === group.product.id && group.visible.some((item) => item.id === serial.id));
        })
        .map((serial) => (
          <input key={serial.id} type="hidden" name="serialId" value={serial.id} />
        ))}
      <input type="hidden" name="warehouseId" value={warehouse.id} />
      {lockVehicle ? <input type="hidden" name="vehicleId" value={vehicle.id} /> : null}
      <div className="grid gap-4">
        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="text-sm font-medium">1. Vehicle and warehouse</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {lockVehicle ? (
              <p className="rounded-md border border-line px-3 py-2 text-sm">{vehicle.plate}</p>
            ) : (
              <ChoiceField
                name="vehicleId"
                label="Vehicle"
                value={vehicle.id}
                onChange={setVehicleId}
                options={vehicles.map((item) => ({ value: item.id, label: item.plate }))}
              />
            )}
            <ChoiceField
              label="Warehouse"
              value={warehouse.id}
              onChange={(next) => {
                setWarehouseId(next);
                setChosen([]);
                setCategory("");
                setQuery("");
                setSelected([]);
                setQuantities({});
                setOpen(null);
              }}
              options={stockedWarehouses.map((item) => ({ value: item.id, label: `From ${item.name}` }))}
            />
          </div>
        </section>

        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="text-sm font-medium">2. Choose products</h2>
          <p className="mt-1 text-xs text-ink-soft">Pick a category if you do not know the product name, or search by name, SKU, category, or serial.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {categories.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setCategory((current) => (current === name ? "" : name))}
                className={`rounded-full px-3 py-1 text-sm ${category === name ? "bg-pine text-white" : "border border-line text-ink"}`}
                aria-pressed={category === name}
              >
                {name}
              </button>
            ))}
          </div>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, SKU, category, or serial..."
            aria-label="Search name, SKU, category, or serial"
            className={`${inputClass} mt-3`}
          />
          {needle || category ? (
            matches.length === 0 ? (
              <p className="mt-2 text-sm text-ink-soft">No products in this warehouse match.</p>
            ) : (
              <ul className="mt-2 overflow-hidden rounded-md border border-line">
                {matches.map((product) => (
                  <li key={product.id} className="border-t border-line first:border-t-0">
                    <button
                      type="button"
                      onClick={() => addProduct(product.id)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-paper"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium">{product.name}</span>
                        <span className="block text-xs text-ink-soft">
                          {product.category} · {product.unit}
                          {product.sku ? ` · ${product.sku}` : ""}
                          {` · ${stockLabel(product)}`}
                        </span>
                      </span>
                      <span className="shrink-0 text-pine">Add</span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <p className="mt-2 text-sm text-ink-soft">Only products in this warehouse are offered. The list stays hidden until you pick a category or search.</p>
          )}
        </section>

        <section className="rounded-xl border border-line bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-medium">3. Pick units</h2>
            <p className="text-xs text-ink-soft">Tick serial units, or enter quantities for bulk items.</p>
          </div>
          {picked.length === 0 ? (
            <p className="mt-3 text-sm text-ink-soft">Choose a product above. Only those products are listed here.</p>
          ) : (
            <div className="mt-3 divide-y divide-line border-t border-line">
              {serialGroups.map((group) => {
                const ids = group.visible.map((serial) => serial.id);
                const pickedCount = group.units.filter((serial) => selected.includes(serial.id)).length;
                const allOn = ids.length > 0 && ids.every((id) => selected.includes(id));
                const expanded = open === group.product.id;
                return (
                  <div key={group.product.id}>
                    <div className="flex items-center gap-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={allOn}
                        onChange={() => toggleGroup(ids, !allOn)}
                        aria-label={group.product.name}
                        className="size-4"
                      />
                      <button
                        type="button"
                        onClick={() => setOpen(expanded ? null : group.product.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
                      >
                        <Chevron open={expanded} />
                        <span className="font-medium">{group.product.name}</span>
                        <span className="text-ink-soft">
                          {pickedCount} of {group.units.length} selected
                        </span>
                      </button>
                      <button type="button" onClick={() => removeProduct(group.product.id)} className="shrink-0 text-sm text-ink-soft">
                        Remove
                      </button>
                    </div>
                    {expanded ? (
                      <ul className="grid gap-1 pb-3 pl-7">
                        {group.visible.map((serial) => (
                          <li key={serial.id}>
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                name="serialId"
                                value={serial.id}
                                checked={selected.includes(serial.id)}
                                onChange={() => toggleSerial(serial.id)}
                                className="size-4"
                              />
                              <span className="font-mono text-xs">{serial.serialNumber}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                );
              })}
              {bulk.map((item) => (
                <div key={item.product.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span>
                    <span className="font-medium">{item.product.name}</span>
                    <span className="text-ink-soft"> · {item.available} {item.product.unit} available</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <input
                      name={`qty_${item.product.id}`}
                      type="number"
                      min={0}
                      max={item.available}
                      value={quantities[item.product.id] ?? ""}
                      onChange={(event) => setQuantities((current) => ({ ...current, [item.product.id]: event.target.value }))}
                      placeholder="Qty"
                      aria-label={`Quantity of ${item.product.name}`}
                      className={`${inputClass} w-24`}
                    />
                    <button type="button" onClick={() => removeProduct(item.product.id)} className="text-sm text-ink-soft">
                      Remove
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <aside className="rounded-xl border border-line bg-card p-4 lg:sticky lg:top-4">
        <h2 className="text-sm font-medium">Dispatch summary</h2>
        <dl className="mt-4 grid gap-3 text-sm">
          <div>
            <dt className="text-xs text-ink-soft">To</dt>
            <dd className="font-medium">{vehicle.plate}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-soft">From</dt>
            <dd>{warehouse.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-soft">Items ({lines.length})</dt>
            {lines.length === 0 ? (
              <dd className="text-ink-soft">Nothing picked yet.</dd>
            ) : (
              <dd>
                <ul className="grid gap-1">
                  {lines.map((line) => (
                    <li key={line.id}>{line.text}</li>
                  ))}
                </ul>
              </dd>
            )}
          </div>
        </dl>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-medium">Note</span>
          <input name="note" className={inputClass} placeholder="e.g. Morning load" />
          <span className="mt-1 block text-xs text-ink-soft">Optional</span>
        </label>
        <div className="mt-4">
          <SubmitButton disabled={lines.length === 0} className="w-full">
            Dispatch to {vehicle.plate}
          </SubmitButton>
        </div>
        <p className="mt-3 text-xs text-ink-soft">To take gear back off a vehicle, return it from the vehicles page.</p>
      </aside>
    </form>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`size-4 shrink-0 text-ink-soft ${open ? "rotate-90" : ""}`} fill="currentColor" aria-hidden>
      <path d="M7 5l6 5-6 5V5z" />
    </svg>
  );
}
