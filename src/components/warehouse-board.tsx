"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createWarehouse, deleteWarehouse, renameWarehouse } from "@/actions/catalog";
import { adjustAction, moveWarehouseAction, retireAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash } from "@/components/ui";

type Serial = { id: string; serialNumber: string; productId: string; productName: string; sku: string | null };
type Balance = { id: string; productId: string; productName: string; sku: string | null; quantity: number; unit: string };
type Warehouse = { id: string; name: string; serials: Serial[]; balances: Balance[] };
type Vehicle = {
  id: string;
  name: string;
  plate: string;
  serials: { id: string; serialNumber: string; productName: string }[];
  balances: { id: string; productName: string; quantity: number; unit: string }[];
};

const fieldClass =
  "w-full rounded-md border border-[var(--wh-line)] bg-[var(--wh-field)] px-3 py-2 text-sm text-[var(--wh-ink)] outline-none placeholder:text-[var(--wh-muted)] focus:border-[var(--wh-accent)]";
const barControl =
  "rounded-md border border-[var(--wh-line)] bg-[var(--wh-field)] px-3 py-2 text-sm text-[var(--wh-ink)] outline-none placeholder:text-[var(--wh-muted)] focus:border-[var(--wh-accent)]";

export function WarehouseBoard({
  warehouses,
  vehicles,
  initialView,
  isAdmin,
  canMove = true,
  error,
  ok,
}: {
  warehouses: Warehouse[];
  vehicles: Vehicle[];
  initialView?: string;
  isAdmin: boolean;
  canMove?: boolean;
  error?: string;
  ok?: string;
}) {
  const fallback = warehouses[0]?.id ?? "vehicles";
  const [view, setView] = useState(initialView && (initialView === "vehicles" || warehouses.some((item) => item.id === initialView)) ? initialView : fallback);
  const [tab, setTab] = useState<"serials" | "bulk">("serials");
  const [query, setQuery] = useState("");
  const [productId, setProductId] = useState("");
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [menuId, setMenuId] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [moveIds, setMoveIds] = useState<string[] | null>(null);
  const [retireIds, setRetireIds] = useState<string[] | null>(null);
  const [destination, setDestination] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);

  const active = view === "vehicles" ? null : warehouses.find((item) => item.id === view) ?? warehouses[0] ?? null;
  const activeId = active?.id ?? "vehicles";
  const destinations = warehouses.filter((item) => item.id !== active?.id);

  useEffect(() => {
    setSelected(new Set());
    setMenuId(null);
    setSettings(false);
    setRenaming(false);
    setDeleting(false);
    setMoveIds(null);
    setRetireIds(null);
    setDestination("");
    setQuery("");
    setProductId("");
    setOpened(new Set());
    setTab("serials");
  }, [activeId]);

  useEffect(() => {
    if (!menuId) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuId(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuId]);

  useEffect(() => {
    if (!settings) return;
    const close = (event: MouseEvent) => {
      if (!settingsRef.current?.contains(event.target as Node)) setSettings(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [settings]);

  useEffect(() => {
    if (!settings && !adding && !renaming && !deleting && !menuId && !moveIds && !retireIds) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setSettings(false);
      setAdding(false);
      setRenaming(false);
      setDeleting(false);
      setMoveIds(null);
      setRetireIds(null);
      setMenuId(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [settings, adding, renaming, deleting, menuId, moveIds, retireIds]);

  const vehicleSerials = vehicles.reduce((sum, vehicle) => sum + vehicle.serials.length, 0);
  const vehicleProducts = vehicles.reduce((sum, vehicle) => sum + vehicle.balances.length, 0);

  const needle = query.trim().toLowerCase();
  const visibleSerials = useMemo(() => {
    if (!active) return [];
    return active.serials.filter((serial) => {
      if (productId && serial.productId !== productId) return false;
      if (!needle) return true;
      return serial.serialNumber.toLowerCase().includes(needle) || serial.productName.toLowerCase().includes(needle);
    });
  }, [active, needle, productId]);

  const groups = useMemo(() => {
    const map = new Map<string, { id: string; name: string; sku: string | null; serials: Serial[] }>();
    for (const serial of visibleSerials) {
      const group = map.get(serial.productId) ?? { id: serial.productId, name: serial.productName, sku: serial.sku, serials: [] };
      group.serials.push(serial);
      map.set(serial.productId, group);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [visibleSerials]);

  const products = active
    ? [...new Map(active.serials.map((serial) => [serial.productId, serial.productName])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
    : [];

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleGroup(ids: string[], on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  return (
    <div className="warehouse-theme contents">
    <div aria-hidden className="pointer-events-none fixed inset-y-0 right-0 z-0 bg-[var(--wh-bg)] md:left-60" />
    <div className={`relative z-10 -mx-4 -my-5 min-h-screen px-4 py-6 text-[var(--wh-ink)] md:-mx-8 md:-my-8 md:px-8 md:py-8 ${selected.size > 0 ? "pb-28" : ""}`}>
      <Flash error={error} ok={ok} />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Warehouses</h1>
          <p className="mt-1 text-sm text-[var(--wh-muted)]">On hand serials and bulk quantities across all locations.</p>
        </div>
        {isAdmin ? (
          <button type="button" onClick={() => setAdding(true)} className="rounded-lg bg-[var(--wh-accent)] px-4 py-2 text-sm font-medium text-white">
            + Add warehouse
          </button>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {warehouses.map((warehouse) => (
          <button
            key={warehouse.id}
            type="button"
            onClick={() => setView(warehouse.id)}
            className={`rounded-xl border bg-[var(--wh-card)] px-4 py-4 text-left ${active?.id === warehouse.id ? "border-[var(--wh-accent)]" : "border-[var(--wh-line)]"}`}
          >
            <p className="font-medium">{warehouse.name}</p>
            <p className="mt-2 text-sm text-[var(--wh-muted)]">{countLabel(warehouse.serials.length, "serial unit")}</p>
            <p className="text-sm text-[var(--wh-muted)]">{countLabel(warehouse.balances.length, "bulk product")}</p>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setView("vehicles")}
          className={`rounded-xl border bg-[var(--wh-card)] px-4 py-4 text-left ${active ? "border-[var(--wh-line)]" : "border-[var(--wh-accent)]"}`}
        >
          <p className="font-medium">On vehicles</p>
          <p className="mt-2 text-sm text-[var(--wh-muted)]">{countLabel(vehicleSerials, "serial unit")}</p>
          <p className="text-sm text-[var(--wh-muted)]">{countLabel(vehicleProducts, "bulk product")}</p>
        </button>
      </div>

      <section className="mt-4 rounded-xl border border-[var(--wh-line)] bg-[var(--wh-card)]">
        {active ? (
          <>
            <div className="border-b border-[var(--wh-line)] px-4 pt-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-semibold">{active.name}</h2>
                {isAdmin ? (
                  <div className="relative -mr-1 -mt-1" ref={settingsRef}>
                    <button
                      type="button"
                      aria-label="Warehouse settings"
                      aria-expanded={settings}
                      aria-haspopup="menu"
                      onClick={() => setSettings((value) => !value)}
                      className="inline-flex size-8 items-center justify-center rounded-md text-[var(--wh-muted)]"
                    >
                      <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden>
                        <circle cx="4" cy="10" r="1.4" />
                        <circle cx="10" cy="10" r="1.4" />
                        <circle cx="16" cy="10" r="1.4" />
                      </svg>
                    </button>
                  {settings ? (
                    <div role="menu" className="absolute right-0 z-30 mt-1 w-52 rounded-lg border border-[var(--wh-line)] bg-[var(--wh-card)] py-1 shadow-xl">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setSettings(false);
                          setRenaming(true);
                        }}
                        className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--wh-bg)]"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setSettings(false);
                          setDeleting(true);
                        }}
                        className="block w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-[var(--wh-bg)]"
                      >
                        Delete warehouse...
                      </button>
                    </div>
                  ) : null}
                  </div>
                ) : null}
              </div>
              <div className="mt-3 flex gap-4 text-sm">
                <Tab on={tab === "serials"} onClick={() => setTab("serials")}>
                  Serial units ({active.serials.length})
                </Tab>
                <Tab on={tab === "bulk"} onClick={() => setTab("bulk")}>
                  Bulk quantities ({active.balances.length})
                </Tab>
              </div>
            </div>

            {tab === "serials" ? (
              <div>
                <div className="flex flex-col gap-3 border-b border-[var(--wh-line)] px-4 py-3 sm:flex-row sm:items-center">
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search serial or product..."
                    aria-label="Search serial or product"
                    className={`${barControl} w-full min-w-0 sm:flex-1`}
                  />
                  <ChoiceField
                    label="Product"
                    value={productId}
                    onChange={setProductId}
                    className="w-full shrink-0 sm:w-44"
                    options={[{ value: "", label: "All products" }, ...products.map(([id, name]) => ({ value: id, label: name }))]}
                  />
                </div>
                {groups.length === 0 ? (
                  <p className="px-4 py-8 text-sm text-[var(--wh-muted)]">No serialized equipment in this warehouse.</p>
                ) : (
                  <div>
                    {groups.map((group) => {
                      const ids = group.serials.map((serial) => serial.id);
                      const allOn = ids.every((id) => selected.has(id));
                      const open = opened.has(group.id);
                      return (
                        <div key={group.id} className="border-b border-[var(--wh-line)] last:border-0">
                          <div className="flex items-center gap-3 px-4 py-3">
                            {canMove ? (
                              <input
                                type="checkbox"
                                checked={allOn}
                                onChange={() => toggleGroup(ids, !allOn)}
                                aria-label={`Select ${group.name}`}
                                className="size-4"
                              />
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                setOpened((current) => {
                                  const next = new Set(current);
                                  if (next.has(group.id)) next.delete(group.id);
                                  else next.add(group.id);
                                  return next;
                                })
                              }
                              className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
                            >
                              <Chevron open={open} />
                              <span className="font-medium">{group.name}</span>
                              <span className="text-[var(--wh-muted)]">{countLabel(group.serials.length, "unit")}</span>
                            </button>
                          </div>
                          {open
                            ? group.serials.map((serial) => (
                                <div key={serial.id} className="flex items-center gap-3 border-t border-[var(--wh-line)] px-4 py-2.5 pl-11">
                                  {canMove ? (
                                    <input
                                      type="checkbox"
                                      checked={selected.has(serial.id)}
                                      onChange={() => toggle(serial.id)}
                                      aria-label={serial.serialNumber}
                                      className="size-4"
                                    />
                                  ) : null}
                                  <span className="min-w-0 flex-1 font-mono text-sm">{serial.serialNumber}</span>
                                  <span className="rounded-full border border-[var(--wh-line)] px-2 py-0.5 text-xs text-[var(--wh-pill)]">In warehouse</span>
                                  {canMove ? (
                                  <div className="relative" ref={menuId === serial.id ? menuRef : undefined}>
                                    <button
                                      type="button"
                                      aria-label={`Actions for ${serial.serialNumber}`}
                                      onClick={() => setMenuId((current) => (current === serial.id ? null : serial.id))}
                                      className="inline-flex size-8 items-center justify-center rounded-md border border-[var(--wh-line)] text-[var(--wh-muted)]"
                                    >
                                      <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden>
                                        <circle cx="4" cy="10" r="1.4" />
                                        <circle cx="10" cy="10" r="1.4" />
                                        <circle cx="16" cy="10" r="1.4" />
                                      </svg>
                                    </button>
                                    {menuId === serial.id ? (
                                      <div className="absolute right-0 z-20 mt-1 w-44 rounded-lg border border-[var(--wh-line)] bg-[var(--wh-card)] py-1 shadow-xl">
                                        {destinations.length > 0 ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setMenuId(null);
                                              setDestination("");
                                              setMoveIds([serial.id]);
                                            }}
                                            className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--wh-bg)]"
                                          >
                                            Move
                                          </button>
                                        ) : (
                                          <p className="px-3 py-2 text-sm text-[var(--wh-muted)]">Add another warehouse before you can move stock.</p>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setMenuId(null);
                                            setRetireIds([serial.id]);
                                          }}
                                          className="block w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-[var(--wh-bg)]"
                                        >
                                          Retire
                                        </button>
                                      </div>
                                    ) : null}
                                  </div>
                                  ) : null}
                                </div>
                              ))
                            : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : active.balances.length === 0 ? (
              <p className="px-4 py-8 text-sm text-[var(--wh-muted)]">No bulk stock in this warehouse.</p>
            ) : (
              <ul>
                {active.balances.map((balance) => (
                  <li key={balance.id} className="border-b border-[var(--wh-line)] px-4 py-4 last:border-0">
                    <p className="font-medium">{balance.productName}</p>
                    {balance.sku ? <p className="font-mono text-xs text-[var(--wh-muted)]">{balance.sku}</p> : null}
                    <p className="mt-1 text-sm text-[var(--wh-muted)]">
                      {balance.quantity} {balance.unit} on hand
                    </p>
                    {canMove ? (
                    <div className="mt-3 flex flex-wrap items-end gap-3">
                      {destinations.length > 0 ? (
                        <form action={moveWarehouseAction} className="flex flex-wrap items-end gap-2">
                          <HiddenView view={active.id} />
                          <input type="hidden" name="fromWarehouseId" value={active.id} />
                          <input type="hidden" name="productId" value={balance.productId} />
                          <input name="quantity" type="number" min={1} required placeholder="Qty" className={`${barControl} w-24`} />
                          <ChoiceField
                            name="toWarehouseId"
                            label="Destination"
                            defaultValue={destinations[0]?.id ?? ""}
                            className="w-44"
                            options={destinations.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))}
                          />
                          <SubmitButton>Move</SubmitButton>
                        </form>
                      ) : null}
                      <form action={adjustAction} className="flex flex-wrap items-end gap-2">
                        <HiddenView view={active.id} />
                        <input type="hidden" name="warehouseId" value={active.id} />
                        <input type="hidden" name="productId" value={balance.productId} />
                        <input name="delta" required placeholder="+5 or -2" className={`${barControl} w-28`} />
                        <input name="note" required placeholder="Reason" className={`${barControl} w-40`} />
                        <SubmitButton tone="ghost">Apply</SubmitButton>
                      </form>
                    </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <div className="px-4 py-4">
            <h2 className="text-lg font-semibold">On vehicles</h2>
            {vehicles.every((vehicle) => vehicle.serials.length === 0 && vehicle.balances.length === 0) ? (
              <p className="mt-4 text-sm text-[var(--wh-muted)]">No stock is loaded on a vehicle.</p>
            ) : (
              <div className="mt-4 grid gap-4">
                {vehicles.map((vehicle) =>
                  vehicle.serials.length === 0 && vehicle.balances.length === 0 ? null : (
                    <div key={vehicle.id}>
                      <p className="text-sm font-medium">
                        {vehicle.name} · {vehicle.plate}
                      </p>
                      <ul className="mt-1 text-sm text-[var(--wh-muted)]">
                        {vehicle.serials.map((serial) => (
                          <li key={serial.id}>
                            <span className="font-mono text-[var(--wh-ink)]">{serial.serialNumber}</span> · {serial.productName}
                          </li>
                        ))}
                        {vehicle.balances.map((balance) => (
                          <li key={balance.id}>
                            {balance.quantity} {balance.unit} · {balance.productName}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ),
                )}
              </div>
            )}
          </div>
        )}
      </section>
      {adding && isAdmin ? (
        <Dialog title="Add warehouse" onClose={() => setAdding(false)}>
          <form action={createWarehouse} className="grid gap-4">
            <input type="hidden" name="returnTo" value="/warehouses" />
            <input type="hidden" name="keep_view" value={active?.id ?? "vehicles"} />
            <Field label="Name">
              <input name="name" required placeholder="West depot" autoFocus className={fieldClass} />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdding(false)} className={quietButton}>
                Cancel
              </button>
              <SubmitButton>Add warehouse</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}
      {renaming && isAdmin && active ? (
        <Dialog title="Rename warehouse" onClose={() => setRenaming(false)}>
          <form action={renameWarehouse} className="grid gap-4">
            <HiddenView view={active.id} />
            <input type="hidden" name="warehouseId" value={active.id} />
            <Field label="Name">
              <input name="name" required defaultValue={active.name} autoFocus className={fieldClass} />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRenaming(false)} className={quietButton}>
                Cancel
              </button>
              <SubmitButton>Rename</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}
      {deleting && isAdmin && active ? (
        <Dialog title="Delete warehouse" onClose={() => setDeleting(false)}>
          <form action={deleteWarehouse} className="grid gap-4">
            <HiddenView view={active.id} />
            <input type="hidden" name="warehouseId" value={active.id} />
            <input type="hidden" name="confirm" value="yes" />
            <p className="text-sm text-[var(--wh-muted)]">
              {active.name} will be removed. Move the equipment out of this warehouse before deleting it.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleting(false)} className={quietButton}>
                Cancel
              </button>
              <SubmitButton tone="danger">Delete warehouse</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}
      {canMove && active && tab === "serials" && selected.size > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4 md:left-60">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[var(--wh-line)] bg-[var(--wh-card)] px-3 py-2 shadow-2xl">
            <span className="px-1 text-sm text-[var(--wh-muted)]">{selected.size} selected</span>
            <button
              type="button"
              disabled={destinations.length === 0}
              onClick={() => {
                setDestination("");
                setMoveIds([...selected]);
              }}
              className="rounded-md border border-[var(--wh-line)] bg-[var(--wh-field)] px-3 py-1.5 text-sm disabled:opacity-50"
            >
              Move to...
            </button>
            <button type="button" onClick={() => setRetireIds([...selected])} className="rounded-md bg-[#e7a3ab] px-3 py-1.5 text-sm text-[#3d151c]">
              Retire
            </button>
            <button type="button" onClick={() => setSelected(new Set())} className="rounded-md border border-[var(--wh-line)] bg-[var(--wh-field)] px-3 py-1.5 text-sm">
              Clear
            </button>
          </div>
        </div>
      ) : null}
      {moveIds && active ? (
        <Dialog title={`Move ${countLabel(moveIds.length, "serial unit")}`} onClose={() => setMoveIds(null)}>
          <form action={moveWarehouseAction} className="grid gap-4">
            <HiddenView view={active.id} />
            <input type="hidden" name="fromWarehouseId" value={active.id} />
            {moveIds.map((id) => (
              <input key={id} type="hidden" name="serialId" value={id} />
            ))}
            <p className="text-sm text-[var(--wh-muted)]">
              {countLabel(moveIds.length, "unit")} from {active.name}
            </p>
            <Field label="Destination">
              <ChoiceField
                name="toWarehouseId"
                label="Destination"
                value={destination}
                onChange={setDestination}
                options={[{ value: "", label: "Choose destination..." }, ...destinations.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))]}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMoveIds(null)} className={quietButton}>
                Cancel
              </button>
              <SubmitButton disabled={!destination}>Move</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}
      {retireIds && active ? (
        <Dialog title={`Retire ${countLabel(retireIds.length, "unit")}`} onClose={() => setRetireIds(null)}>
          <form action={retireAction} className="grid gap-4">
            <HiddenView view={active.id} />
            {retireIds.map((id) => (
              <input key={id} type="hidden" name="serialId" value={id} />
            ))}
            <p className="text-sm text-[var(--wh-muted)]">Retired units leave active stock and cannot be moved again.</p>
            <Field label="Reason (required)">
              <textarea name="note" required rows={3} className={fieldClass} />
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="confirm" value="yes" required className="mt-0.5 size-4" />
              I understand this cannot be undone
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRetireIds(null)} className={quietButton}>
                Cancel
              </button>
              <SubmitButton tone="danger">Retire</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}
    </div>
    </div>
  );
}

const quietButton =
  "inline-flex items-center justify-center rounded-md border border-[var(--wh-line)] bg-[var(--wh-field)] px-4 py-2 text-sm text-[var(--wh-ink)]";

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-sm rounded-xl border border-[var(--wh-line)] bg-[var(--wh-card)] p-5 text-[var(--wh-ink)] shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function HiddenView({ view }: { view: string }) {
  return (
    <>
      <input type="hidden" name="returnTo" value="/warehouses" />
      <input type="hidden" name="keep_view" value={view} />
    </>
  );
}

function Tab({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`border-b-2 pb-3 ${on ? "border-[var(--wh-accent)] text-[var(--wh-ink)]" : "border-transparent text-[var(--wh-muted)]"}`}>
      {children}
    </button>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`size-4 shrink-0 text-[var(--wh-muted)] ${open ? "rotate-90" : ""}`} fill="currentColor" aria-hidden>
      <path d="M7 5l6 5-6 5V5z" />
    </svg>
  );
}

function countLabel(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
