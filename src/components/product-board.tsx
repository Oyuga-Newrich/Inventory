"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { createProduct, deleteProduct, updateProduct } from "@/actions/catalog";
import { ChoiceField } from "@/components/choice-field";
import { ListedField } from "@/components/listed-field";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";
import { CATEGORY_SUGGESTIONS, TRACKING_LABEL } from "@/lib/labels";

export type ProductRow = {
  id: string;
  sku: string | null;
  name: string;
  category: string;
  unit: string;
  reorderLevel: number;
  onHand: number;
  tracking: "SERIAL" | "QUANTITY";
};

const TRACKING_TONE = {
  QUANTITY: "bg-pine/15 text-pine",
  SERIAL: "bg-kodi-orange/15 text-kodi-orange",
} as const;

export function ProductBoard({
  description,
  products,
  canManage,
  showOnHand,
  categories,
  units,
  emptyLabel,
}: {
  description: string;
  products: ProductRow[];
  canManage: boolean;
  showOnHand: boolean;
  categories: string[];
  units: string[];
  emptyLabel: string;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [removing, setRemoving] = useState<ProductRow | null>(null);
  const [menu, setMenu] = useState<{ id: string; top: number; right: number } | null>(null);

  const categoryOptions = useMemo(() => {
    const names = new Set(products.map((product) => product.category).filter(Boolean));
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [products]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return products.filter((product) => {
      if (category !== "all" && product.category !== category) return false;
      if (!needle) return true;
      return product.name.toLowerCase().includes(needle) || (product.sku ?? "").toLowerCase().includes(needle);
    });
  }, [products, query, category]);

  const columns = 4 + (showOnHand ? 1 : 0) + (canManage ? 1 : 0);

  function openMenu(id: string, rect: DOMRect) {
    setMenu((current) =>
      current?.id === id ? null : { id, top: rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right) },
    );
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <header className="min-w-0 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight">Products</h1>
          <p className="mt-1 text-sm text-wrap text-ink-soft">{description}</p>
        </header>
        {canManage ? (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex min-h-11 items-center rounded-md bg-pine px-4 py-2 text-sm font-medium text-white hover:bg-pine-dark md:min-h-0"
          >
            + Add product
          </button>
        ) : null}
      </div>

      <section className="min-w-0 rounded-xl border border-line bg-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name or SKU..."
            aria-label="Search name or SKU"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <ChoiceField
            label="All categories"
            value={category}
            onChange={setCategory}
            className="w-full sm:w-44"
            options={[{ value: "all", label: "All categories" }, ...categoryOptions.map((name) => ({ value: name, label: name }))]}
          />
        </div>
        {visible.length === 0 ? (
          <p className="px-4 py-8 text-sm text-ink-soft md:hidden">{products.length === 0 ? emptyLabel : "No products match this search."}</p>
        ) : (
          <ul className="divide-y divide-line md:hidden">
            {visible.map((product) => (
              <li key={product.id} className="flex items-start gap-3 px-3 py-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${TRACKING_TONE[product.tracking]}`}>
                  {initials(product.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{product.name}</p>
                  {product.sku ? <p className="truncate font-mono text-xs text-ink-soft">{product.sku}</p> : null}
                  <p className="mt-1 text-sm text-ink-soft">
                    {product.category || "No category"}
                    {product.unit ? ` · ${product.unit}` : ""}
                    {showOnHand ? ` · ${product.onHand} on hand` : ""}
                  </p>
                  <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${TRACKING_TONE[product.tracking]}`}>
                    {TRACKING_LABEL[product.tracking]}
                  </span>
                </div>
                {canManage ? <ProductMenuButton product={product} open={menu?.id === product.id} onOpen={openMenu} /> : null}
              </li>
            ))}
          </ul>
        )}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-3 py-3 font-medium">Category</th>
                <th className="px-3 py-3 font-medium">Tracking</th>
                <th className="px-3 py-3 font-medium">Unit</th>
                {showOnHand ? <th className="px-3 py-3 font-medium">On hand</th> : null}
                {canManage ? (
                  <th className="px-3 py-3 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={columns} className="px-4 py-8 text-ink-soft">
                    {products.length === 0 ? emptyLabel : "No products match this search."}
                  </td>
                </tr>
              ) : (
                visible.map((product) => (
                  <tr key={product.id} className="border-t border-line">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${TRACKING_TONE[product.tracking]}`}>
                          {initials(product.name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block font-medium">{product.name}</span>
                          <span className="block truncate font-mono text-xs text-ink-soft">{product.sku || "—"}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3">{product.category}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${TRACKING_TONE[product.tracking]}`}>
                        {TRACKING_LABEL[product.tracking]}
                      </span>
                    </td>
                    <td className="px-3 py-3">{product.unit}</td>
                    {showOnHand ? <td className="px-3 py-3 tabular-nums">{product.onHand}</td> : null}
                    {canManage ? (
                      <td className="px-3 py-3 text-right">
                        <ProductMenuButton product={product} open={menu?.id === product.id} onOpen={openMenu} />
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {menu && typeof document !== "undefined"
        ? createPortal(
            <ProductMenu
              product={products.find((item) => item.id === menu.id) ?? null}
              top={menu.top}
              right={menu.right}
              onClose={() => setMenu(null)}
              onEdit={(product) => {
                setMenu(null);
                setEditing(product);
              }}
              onDelete={(product) => {
                setMenu(null);
                setRemoving(product);
              }}
            />,
            document.body,
          )
        : null}

      {adding ? (
        <Dialog title="Add product" onClose={() => setAdding(false)}>
          <form action={createProduct} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/products" />
            <Field label="SKU">
              <input name="sku" autoFocus className={`${inputClass} font-mono`} placeholder="Optional" />
            </Field>
            <Field label="Name">
              <input name="name" required className={inputClass} placeholder="XGS-PON ONT" />
            </Field>
            <ListedField label="Category" name="category" options={categories} placeholder="ONT" suggestions={CATEGORY_SUGGESTIONS} />
            <ListedField label="Unit" name="unit" options={units} defaultValue={units[0] ?? "each"} />
            <Field label="Reorder level">
              <input name="reorderLevel" type="number" min={0} defaultValue={0} className={inputClass} />
            </Field>
            <Field label="Tracking">
              <ChoiceField
                name="tracking"
                label="Tracking"
                defaultValue="QUANTITY"
                options={[
                  { value: "QUANTITY", label: TRACKING_LABEL.QUANTITY },
                  { value: "SERIAL", label: TRACKING_LABEL.SERIAL },
                ]}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdding(false)} className="rounded-md border border-line bg-card px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton>Add product</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {editing ? (
        <Dialog title="Edit product" onClose={() => setEditing(null)}>
          <form action={updateProduct} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/products" />
            <input type="hidden" name="productId" value={editing.id} />
            <Field label="SKU">
              <input name="sku" defaultValue={editing.sku ?? ""} autoFocus className={`${inputClass} font-mono`} placeholder="Optional" />
            </Field>
            <Field label="Name">
              <input name="name" defaultValue={editing.name} required className={inputClass} />
            </Field>
            <ListedField label="Category" name="category" options={categories} defaultValue={editing.category} />
            <ListedField label="Unit" name="unit" options={units} defaultValue={editing.unit} />
            <Field label="Reorder level">
              <input name="reorderLevel" type="number" min={0} defaultValue={editing.reorderLevel} className={inputClass} />
            </Field>
            <p className="text-sm text-ink-soft">Tracking stays {TRACKING_LABEL[editing.tracking].toLowerCase()}.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-line bg-card px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton>Save product</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {removing ? (
        <Dialog title={`Delete ${removing.name}`} onClose={() => setRemoving(null)}>
          <form action={deleteProduct} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/products" />
            <input type="hidden" name="productId" value={removing.id} />
            <p className="text-sm text-ink-soft">This also removes its stock records.</p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="confirm" value="yes" required className="size-4" />
              Delete this product
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRemoving(null)} className="rounded-md border border-line bg-card px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton tone="danger">Delete</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}
    </div>
  );
}

function ProductMenuButton({
  product,
  open,
  onOpen,
}: {
  product: ProductRow;
  open: boolean;
  onOpen: (id: string, rect: DOMRect) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`Actions for ${product.name}`}
      aria-expanded={open}
      onClick={(event) => onOpen(product.id, event.currentTarget.getBoundingClientRect())}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink hover:bg-paper"
    >
      <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden>
        <circle cx="4" cy="10" r="1.5" />
        <circle cx="10" cy="10" r="1.5" />
        <circle cx="16" cy="10" r="1.5" />
      </svg>
    </button>
  );
}

function ProductMenu({
  product,
  top,
  right,
  onClose,
  onEdit,
  onDelete,
}: {
  product: ProductRow | null;
  top: number;
  right: number;
  onClose: () => void;
  onEdit: (product: ProductRow) => void;
  onDelete: (product: ProductRow) => void;
}) {
  if (!product) return null;
  return (
    <>
      <button type="button" aria-label="Close menu" className="fixed inset-0 z-20 cursor-default" onClick={onClose} />
      <div className="fixed z-30 w-52 rounded-lg border border-line bg-card py-1 text-left shadow-xl" style={{ top, right }}>
        <MenuButton onClick={() => onEdit(product)}>Edit...</MenuButton>
        <a href={`/receive?product=${product.id}`} className="block w-full border-t border-line px-3 py-2 text-left text-sm hover:bg-paper">
          Receive
        </a>
        <MenuButton danger onClick={() => onDelete(product)}>
          Delete...
        </MenuButton>
      </div>
    </>
  );
}

function MenuButton({ children, onClick, danger = false }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block w-full border-t border-line px-3 py-2 text-left text-sm first:border-t-0 hover:bg-paper ${danger ? "text-danger" : ""}`}
    >
      {children}
    </button>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-5 text-ink shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="text-sm font-medium text-pine">
            Close
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
