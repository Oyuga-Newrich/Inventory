"use client";

import { useMemo, useState } from "react";
import { receiveAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { SerialCapture } from "@/components/serial-capture";
import { SubmitButton } from "@/components/submit-button";
import { inputClass } from "@/components/ui";

type Product = {
  id: string;
  sku: string | null;
  name: string;
  category: string;
  tracking: "SERIAL" | "QUANTITY";
  unit: string;
};
type Warehouse = { id: string; name: string };

export function ReceiveForm({
  products,
  warehouses,
  initialProductId,
}: {
  products: Product[];
  warehouses: Warehouse[];
  initialProductId?: string;
}) {
  const initial = products.some((product) => product.id === initialProductId) ? initialProductId! : "";
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [chosen, setChosen] = useState<string[]>(initial ? [initial] : []);
  const [open, setOpen] = useState<string | null>(
    products.find((product) => product.id === initial && product.tracking === "SERIAL")?.id ?? null,
  );
  const [serials, setSerials] = useState<Record<string, string[]>>({});
  const [quantities, setQuantities] = useState<Record<string, string>>({});

  const warehouse = warehouses.find((item) => item.id === warehouseId) ?? warehouses[0];
  const needle = query.trim().toLowerCase();
  const categories = useMemo(() => {
    const names = new Set(products.map((product) => product.category).filter(Boolean));
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [products]);
  const matches = useMemo(() => {
    if (!needle && !category) return [];
    return products
      .filter((product) => !chosen.includes(product.id))
      .filter((product) => !category || product.category === category)
      .filter((product) => {
        if (!needle) return true;
        return [product.name, product.sku ?? "", product.category, product.unit].some((value) =>
          value.toLowerCase().includes(needle),
        );
      })
      .slice(0, 40);
  }, [category, chosen, needle, products]);
  const picked = chosen
    .map((id) => products.find((product) => product.id === id))
    .filter((product): product is Product => Boolean(product));

  function addProduct(id: string) {
    setChosen((current) => (current.includes(id) ? current : [...current, id]));
    const product = products.find((item) => item.id === id);
    if (product?.tracking === "SERIAL") setOpen(id);
    setQuery("");
  }

  function removeProduct(id: string) {
    setChosen((current) => current.filter((item) => item !== id));
    setSerials((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setQuantities((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setOpen((current) => (current === id ? null : current));
  }

  const lines = useMemo(() => {
    const rows: { id: string; text: string }[] = [];
    for (const product of products) {
      if (product.tracking === "SERIAL") {
        const count = serials[product.id]?.length ?? 0;
        if (count > 0) rows.push({ id: product.id, text: `${count} × ${product.name}` });
      } else {
        const quantity = Number(quantities[product.id] ?? 0);
        if (quantity > 0) rows.push({ id: product.id, text: `${quantity} × ${product.name}` });
      }
    }
    return rows;
  }, [products, quantities, serials]);

  if (!warehouse) {
    return <p className="text-sm text-ink-soft">Add a warehouse before receiving stock.</p>;
  }

  return (
    <form action={receiveAction} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <input type="hidden" name="returnTo" value="/receive" />
      <input type="hidden" name="warehouseId" value={warehouse.id} />
      {products.map((product) => {
        const list = serials[product.id] ?? [];
        if (product.tracking !== "SERIAL" || list.length === 0) return null;
        return <input key={product.id} type="hidden" name={`serials_${product.id}`} value={list.join("\n")} />;
      })}
      <div className="grid gap-4">
        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="text-sm font-medium">1. Warehouse</h2>
          <ChoiceField
            className="mt-3"
            label="Warehouse"
            value={warehouse.id}
            onChange={setWarehouseId}
            options={warehouses.map((item) => ({ value: item.id, label: `Into ${item.name}` }))}
          />
        </section>

        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="text-sm font-medium">2. Choose products</h2>
          <p className="mt-1 text-xs text-ink-soft">Pick a category if you do not know the product name, or search by name, SKU, or category.</p>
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
            placeholder="Search name, SKU, or category..."
            aria-label="Search name, SKU, or category"
            className={`${inputClass} mt-3`}
          />
          {needle || category ? (
            matches.length === 0 ? (
              <p className="mt-2 text-sm text-ink-soft">No products match.</p>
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
            <p className="mt-2 text-sm text-ink-soft">The full catalog stays hidden until you pick a category or search.</p>
          )}
        </section>

        <section className="rounded-xl border border-line bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-medium">3. Add units</h2>
            <p className="text-xs text-ink-soft">Scan or type serials, or enter quantities for bulk items.</p>
          </div>
          {picked.length === 0 ? (
            <p className="mt-3 text-sm text-ink-soft">Choose a product above. Only those products are listed here.</p>
          ) : (
            <div className="mt-3 divide-y divide-line border-t border-line">
              {picked.map((product) =>
                product.tracking === "SERIAL" ? (
                  <div key={product.id}>
                    <div className="flex items-center gap-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => setOpen(open === product.id ? null : product.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
                      >
                        <Chevron open={open === product.id} />
                        <span className="font-medium">{product.name}</span>
                        <span className="text-ink-soft">
                          {(serials[product.id]?.length ?? 0) === 1 ? "1 serial" : `${serials[product.id]?.length ?? 0} serials`}
                        </span>
                      </button>
                      <button type="button" onClick={() => removeProduct(product.id)} className="shrink-0 text-sm text-ink-soft">
                        Remove
                      </button>
                    </div>
                    {open === product.id ? (
                      <div className="pb-3 pl-6">
                        <SerialCapture
                          serials={serials[product.id] ?? []}
                          onChange={(next) => setSerials((current) => ({ ...current, [product.id]: next }))}
                        />
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div key={product.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span>
                      <span className="font-medium">{product.name}</span>
                      <span className="text-ink-soft"> · {product.unit}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <input
                        name={`qty_${product.id}`}
                        type="number"
                        min={0}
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
                ),
              )}
            </div>
          )}
        </section>
      </div>

      <aside className="rounded-xl border border-line bg-card p-4 lg:sticky lg:top-4">
        <h2 className="text-sm font-medium">Receive summary</h2>
        <dl className="mt-4 grid gap-3 text-sm">
          <div>
            <dt className="text-xs text-ink-soft">Into</dt>
            <dd className="font-medium">{warehouse.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-soft">Items ({lines.length})</dt>
            {lines.length === 0 ? (
              <dd className="text-ink-soft">Nothing added yet.</dd>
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
          <input name="note" className={inputClass} placeholder="Supplier or delivery reference" />
          <span className="mt-1 block text-xs text-ink-soft">Optional</span>
        </label>
        <div className="mt-4">
          <SubmitButton disabled={lines.length === 0} className="w-full">
            Receive into {warehouse.name}
          </SubmitButton>
        </div>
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
