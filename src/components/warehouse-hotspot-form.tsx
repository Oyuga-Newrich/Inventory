"use client";

import { useMemo, useState } from "react";
import { installHotspotFromWarehouseAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { SubmitButton } from "@/components/submit-button";
import { inputClass } from "@/components/ui";

type Product = { id: string; sku: string | null; name: string; category: string; unit: string };
type Warehouse = { id: string; name: string };
type Serial = { id: string; serialNumber: string; productId: string; warehouseId: string };
type Hotspot = { id: string; label: string };

export function WarehouseHotspotForm({
  products,
  warehouses,
  serials,
  hotspots,
  initialHotspotId = "",
  keepQ = "",
  keepId = "",
}: {
  products: Product[];
  warehouses: Warehouse[];
  serials: Serial[];
  hotspots: Hotspot[];
  initialHotspotId?: string;
  keepQ?: string;
  keepId?: string;
}) {
  const stocked = useMemo(
    () => warehouses.filter((warehouse) => serials.some((serial) => serial.warehouseId === warehouse.id)),
    [serials, warehouses],
  );

  const [warehouseId, setWarehouseId] = useState(stocked[0]?.id ?? "");
  const [hotspotId, setHotspotId] = useState(
    hotspots.some((hotspot) => hotspot.id === initialHotspotId) ? initialHotspotId : (hotspots[0]?.id ?? ""),
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const warehouse = stocked.find((item) => item.id === warehouseId) ?? stocked[0];
  const needle = query.trim().toLowerCase();

  const available = useMemo(() => {
    if (!warehouse) return [];
    return products.filter((product) =>
      serials.some((serial) => serial.productId === product.id && serial.warehouseId === warehouse.id),
    );
  }, [products, serials, warehouse]);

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

  const selectedHere = selected.filter((id) => {
    const serial = serials.find((item) => item.id === id);
    return serial && serial.warehouseId === warehouse?.id;
  });

  function addProduct(id: string) {
    setChosen((current) => (current.includes(id) ? current : [...current, id]));
    setOpen(id);
    setQuery("");
  }

  function removeProduct(id: string) {
    setChosen((current) => current.filter((item) => item !== id));
    const ids = serials.filter((serial) => serial.productId === id).map((serial) => serial.id);
    setSelected((current) => current.filter((item) => !ids.includes(item)));
    setOpen((current) => (current === id ? null : current));
  }

  if (hotspots.length === 0) {
    return <p className="text-sm text-ink-soft">Ask an admin to add the hotspot on the Hotspots page.</p>;
  }

  if (!warehouse) {
    return <p className="text-sm text-ink-soft">Receive serial equipment into a warehouse before it can be installed at a hotspot.</p>;
  }

  return (
    <form action={installHotspotFromWarehouseAction} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <input type="hidden" name="returnTo" value="/hotspots" />
      {keepQ ? <input type="hidden" name="keep_q" value={keepQ} /> : null}
      {keepId ? <input type="hidden" name="keep_id" value={keepId} /> : null}
      <input type="hidden" name="warehouseId" value={warehouse.id} />
      {selectedHere
        .filter((id) => {
          const serial = serials.find((item) => item.id === id);
          return serial && open !== serial.productId;
        })
        .map((id) => (
          <input key={id} type="hidden" name="serialId" value={id} />
        ))}
      <div className="grid gap-4">
        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="text-sm font-medium">Install at a hotspot from a warehouse</h2>
          <p className="mt-1 text-xs text-ink-soft">Admins, NOC, and storekeepers can install this without putting the stock on a vehicle.</p>
          <ChoiceField
            className="mt-3"
            label="Warehouse"
            value={warehouse.id}
            onChange={(next) => {
              setWarehouseId(next);
              setChosen([]);
              setCategory("");
              setQuery("");
              setSelected([]);
              setOpen(null);
            }}
            options={stocked.map((item) => ({ value: item.id, label: `From ${item.name}` }))}
          />
        </section>

        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="text-sm font-medium">Choose products</h2>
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
              <p className="mt-2 text-sm text-ink-soft">
                {available.some((product) => chosen.includes(product.id) && (!category || product.category === category))
                  ? "That product is already in the list below."
                  : "No serial products in this warehouse match."}
              </p>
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
                        </span>
                      </span>
                      <span className="shrink-0 text-pine">Add</span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <p className="mt-2 text-sm text-ink-soft">The list stays hidden until you pick a category or search.</p>
          )}
        </section>

        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="text-sm font-medium">Units to install</h2>
          {picked.length === 0 ? (
            <p className="mt-3 text-sm text-ink-soft">Choose a product above. Only those products are listed here.</p>
          ) : (
            <div className="mt-3 divide-y divide-line border-t border-line">
              {picked.map((product) => {
                const units = serials.filter((serial) => serial.productId === product.id && serial.warehouseId === warehouse.id);
                const expanded = open === product.id;
                const pickedCount = units.filter((serial) => selected.includes(serial.id)).length;
                return (
                  <div key={product.id}>
                    <div className="flex items-center gap-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => setOpen(expanded ? null : product.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
                      >
                        <Chevron open={expanded} />
                        <span className="font-medium">{product.name}</span>
                        <span className="text-ink-soft">
                          {pickedCount} of {units.length} selected
                        </span>
                      </button>
                      <button type="button" onClick={() => removeProduct(product.id)} className="shrink-0 text-sm text-ink-soft">
                        Remove
                      </button>
                    </div>
                    {expanded ? (
                      <ul className="grid gap-1 pb-3 pl-6">
                        {units.map((serial) => (
                          <li key={serial.id}>
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                name="serialId"
                                value={serial.id}
                                checked={selected.includes(serial.id)}
                                onChange={() =>
                                  setSelected((current) =>
                                    current.includes(serial.id) ? current.filter((id) => id !== serial.id) : [...current, serial.id],
                                  )
                                }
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
            </div>
          )}
        </section>
      </div>

      <aside className="rounded-xl border border-line bg-card p-4 lg:sticky lg:top-4">
        <h2 className="text-sm font-medium">Hotspot summary</h2>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-medium">Hotspot</span>
          <ChoiceField
            name="hotspotId"
            label="Hotspot"
            value={hotspotId}
            onChange={setHotspotId}
            options={hotspots.map((hotspot) => ({ value: hotspot.id, label: hotspot.label }))}
          />
        </label>
        <dl className="mt-4 grid gap-3 text-sm">
          <div>
            <dt className="text-xs text-ink-soft">From</dt>
            <dd className="font-medium">{warehouse.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-soft">Units ({selectedHere.length})</dt>
            <dd className="text-ink-soft">{selectedHere.length === 0 ? "Nothing picked yet." : `${selectedHere.length} serial ${selectedHere.length === 1 ? "unit" : "units"}`}</dd>
          </div>
        </dl>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-medium">Note</span>
          <input name="note" value={note} onChange={(event) => setNote(event.target.value)} className={inputClass} placeholder="What this is for" />
        </label>
        <div className="mt-4">
          <SubmitButton disabled={selectedHere.length === 0 || !hotspotId} className="w-full">
            Install at hotspot
          </SubmitButton>
        </div>
        <p className="mt-3 text-xs text-ink-soft">No customer and no vehicle. The unit leaves the warehouse and sits at the hotspot.</p>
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
