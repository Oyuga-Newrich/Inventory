"use client";

import { useMemo, useState } from "react";
import { useFromWarehouseAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { SubmitButton } from "@/components/submit-button";
import { inputClass } from "@/components/ui";

type Product = { id: string; sku: string | null; name: string; category: string; tracking: "SERIAL" | "QUANTITY"; unit: string };
type Warehouse = { id: string; name: string };
type Serial = { id: string; serialNumber: string; productId: string; warehouseId: string };
type Balance = { productId: string; warehouseId: string; quantity: number };

export function WarehouseUseForm({
  products,
  warehouses,
  serials,
  balances,
}: {
  products: Product[];
  warehouses: Warehouse[];
  serials: Serial[];
  balances: Balance[];
}) {
  const stocked = useMemo(() => {
    return warehouses.filter((warehouse) => {
      const hasSerial = serials.some((serial) => serial.warehouseId === warehouse.id);
      const hasQuantity = balances.some((balance) => balance.warehouseId === warehouse.id && balance.quantity > 0);
      return hasSerial || hasQuantity;
    });
  }, [balances, serials, warehouses]);

  const [warehouseId, setWarehouseId] = useState(stocked[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const warehouse = stocked.find((item) => item.id === warehouseId) ?? stocked[0];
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

  const lines = useMemo(() => {
    const rows: { id: string; text: string }[] = [];
    for (const product of picked) {
      if (product.tracking === "SERIAL") {
        const count = serials.filter(
          (serial) => serial.productId === product.id && serial.warehouseId === warehouse?.id && selected.includes(serial.id),
        ).length;
        if (count > 0) rows.push({ id: product.id, text: `${count} × ${product.name}` });
      } else {
        const quantity = Number(quantities[product.id] ?? 0);
        if (quantity > 0) rows.push({ id: product.id, text: `${quantity} × ${product.name}` });
      }
    }
    return rows;
  }, [picked, quantities, selected, serials, warehouse]);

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

  if (!warehouse) {
    return <p className="text-sm text-ink-soft">Receive stock into a warehouse before it can be recorded as used.</p>;
  }

  return (
    <form action={useFromWarehouseAction} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <input type="hidden" name="returnTo" value="/installed" />
      <input type="hidden" name="warehouseId" value={warehouse.id} />
      {selected
        .filter((id) => {
          const serial = serials.find((item) => item.id === id);
          return serial && serial.warehouseId === warehouse.id && open !== serial.productId;
        })
        .map((id) => (
          <input key={id} type="hidden" name="serialId" value={id} />
        ))}
      <div className="grid gap-4">
        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="text-sm font-medium">Record use from a warehouse</h2>
          <p className="mt-1 text-xs text-ink-soft">Admins, NOC, and storekeepers can record this without putting the stock on a vehicle.</p>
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
              setQuantities({});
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
                  : "No products in this warehouse match."}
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
          <h2 className="text-sm font-medium">What was used</h2>
          {picked.length === 0 ? (
            <p className="mt-3 text-sm text-ink-soft">Choose a product above. Only those products are listed here.</p>
          ) : (
            <div className="mt-3 divide-y divide-line border-t border-line">
              {picked.map((product) => {
                if (product.tracking === "SERIAL") {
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
                }
                const availableQty = balances.find((balance) => balance.productId === product.id && balance.warehouseId === warehouse.id)?.quantity ?? 0;
                return (
                  <div key={product.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span>
                      <span className="font-medium">{product.name}</span>
                      <span className="text-ink-soft"> · {availableQty} {product.unit} in the warehouse</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <input
                        name={`qty_${product.id}`}
                        type="number"
                        min={0}
                        max={availableQty}
                        value={quantities[product.id] ?? ""}
                        onChange={(event) => setQuantities((current) => ({ ...current, [product.id]: event.target.value }))}
                        placeholder="Qty"
                        aria-label={`Quantity of ${product.name}`}
                        className={`${inputClass} w-24`}
                      />
                      <button type="button" onClick={() => removeProduct(product.id)} className="text-sm text-ink-soft">
                        Remove
                      </button>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <aside className="rounded-xl border border-line bg-card p-4 lg:sticky lg:top-4">
        <h2 className="text-sm font-medium">Use summary</h2>
        <dl className="mt-4 grid gap-3 text-sm">
          <div>
            <dt className="text-xs text-ink-soft">From</dt>
            <dd className="font-medium">{warehouse.name}</dd>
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
          <span className="mb-1.5 block text-sm font-medium">Reason or where</span>
          <input
            name="note"
            required
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className={inputClass}
            placeholder="Why it was used, or where"
          />
        </label>
        <div className="mt-4">
          <SubmitButton disabled={lines.length === 0 || note.trim().length === 0} className="w-full">
            Record use
          </SubmitButton>
        </div>
        <p className="mt-3 text-xs text-ink-soft">No customer and no vehicle. The stock leaves the warehouse.</p>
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
