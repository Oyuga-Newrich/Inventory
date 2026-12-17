"use client";

import { useEffect, useMemo, useState } from "react";
import { checkInVehicle, createVehicle, deleteVehicle, selectVehicle } from "@/actions/catalog";
import { finishTestingAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { VehicleActions } from "@/components/vehicle-actions";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, inputClass } from "@/components/ui";
import { VehicleLog, formatDuration, nairobiDay, stamp } from "@/components/vehicle-log";
import type { VehicleLogBlock } from "@/lib/vehicle-log";

type Crew = { id: string; name: string; since: string | null };
type Serial = { id: string; serialNumber: string; productId: string; productName: string; unit: string; testing: boolean };
type Balance = { id: string; productId: string; productName: string; unit: string; quantity: number };
type Vehicle = { id: string; name: string; plate: string; crew: Crew[]; serials: Serial[]; balances: Balance[] };
type Stay = { id: string; vehicleId: string; vehicleLabel: string; name: string; startedAt: string; endedAt: string | null };
type StockRow = {
  warehouseId: string;
  productId: string;
  name: string;
  unit: string;
  tracking: "SERIAL" | "QUANTITY";
  quantity: number;
  serial: { id: string; serialNumber: string } | null;
};
type ActionKind = "use" | "move" | "return" | "load";

export function VehicleBoard({
  vehicles,
  choices,
  stays,
  logs,
  sites,
  hotspots,
  warehouses,
  warehouseStock,
  canAdd,
  canAssign,
  canMove,
  canDelete,
  isTechnician,
  hideQuantity,
  initialVehicle,
  initialTab,
  error,
  ok,
}: {
  vehicles: Vehicle[];
  choices: { id: string; name: string; plate: string }[];
  stays: Stay[];
  logs: Record<string, VehicleLogBlock[]>;
  sites: { id: string; label: string }[];
  hotspots: { id: string; label: string }[];
  warehouses: { id: string; name: string }[];
  warehouseStock: StockRow[];
  canAdd: boolean;
  canAssign: boolean;
  canMove: boolean;
  canDelete: boolean;
  isTechnician: boolean;
  hideQuantity: boolean;
  initialVehicle?: string;
  initialTab?: string;
  error?: string;
  ok?: string;
}) {
  const [tab, setTab] = useState<"fleet" | "history">(initialTab === "history" ? "history" : "fleet");
  const [vehicleId, setVehicleId] = useState(vehicles.some((item) => item.id === initialVehicle) ? initialVehicle! : vehicles[0]?.id ?? "");
  const [section, setSection] = useState<"board" | "log">("board");
  const [openLines, setOpenLines] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [checking, setChecking] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [menu, setMenu] = useState(false);
  const [logVehicle, setLogVehicle] = useState("");
  const [logPerson, setLogPerson] = useState("");
  const [logFrom, setLogFrom] = useState("");
  const [logTo, setLogTo] = useState("");

  const vehicle = vehicles.find((item) => item.id === vehicleId) ?? vehicles[0] ?? null;
  const others = vehicles.filter((item) => item.id !== vehicle?.id);

  function remember(next: { vehicle?: string; tab?: "fleet" | "history" }) {
    const url = new URL(window.location.href);
    if (next.vehicle) url.searchParams.set("vehicle", next.vehicle);
    if (next.tab) url.searchParams.set("tab", next.tab);
    window.history.replaceState(null, "", url);
  }

  function pickVehicle(id: string) {
    setVehicleId(id);
    setMenu(false);
    setSection("board");
    remember({ vehicle: id });
  }

  function pickTab(next: "fleet" | "history") {
    setTab(next);
    setMenu(false);
    remember({ tab: next, vehicle: vehicle?.id });
  }

  const names = useMemo(() => [...new Set(stays.map((stay) => stay.name))].sort((a, b) => a.localeCompare(b)), [stays]);
  const logRows = useMemo(() => {
    return stays.filter((stay) => {
      if (logVehicle && stay.vehicleId !== logVehicle) return false;
      if (logPerson && stay.name !== logPerson) return false;
      const start = nairobiDay(stay.startedAt);
      const end = stay.endedAt ? nairobiDay(stay.endedAt) : nairobiDay(new Date().toISOString());
      if (logFrom && end < logFrom) return false;
      if (logTo && start > logTo) return false;
      return true;
    });
  }, [logFrom, logPerson, logTo, logVehicle, stays]);

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{isTechnician ? "My car" : "Vehicles"}</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-soft">
            {isTechnician
              ? "Equipment stays on your car until it is installed, used for maintenance, or tested. Your sign-in ends at the end of the day."
              : "Equipment stays on a vehicle until it is installed, used for maintenance, or tested. Check crews in and out, and keep a log of who had each car. Signing out does not return a car. End day and return car does. Every car is available again at midnight."}
          </p>
        </div>
        {canAdd ? (
          <button type="button" onClick={() => setAdding(true)} className="inline-flex min-h-11 items-center rounded-md bg-pine px-4 text-sm font-medium text-white hover:bg-pine-dark md:min-h-0 md:py-2">
            + Add vehicle
          </button>
        ) : null}
      </header>
      <Flash error={error} ok={ok} />

      {isTechnician && !vehicle ? (
        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="text-base font-semibold">Choose your car</h2>
          {choices.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">No vehicles yet. Ask an admin or storekeeper to add the cars.</p>
          ) : (
            <form action={selectVehicle} className="mt-3 grid max-w-md gap-3">
              <input type="hidden" name="returnTo" value="/vehicles" />
              <Field label="Car">
                <ChoiceField
                  name="vehicleId"
                  label="Car"
                  defaultValue={choices[0]?.id ?? ""}
                  options={choices.map((item) => ({ value: item.id, label: `${item.name} · ${item.plate}` }))}
                />
              </Field>
              <p className="text-sm text-ink-soft">You only see equipment on the car you choose. You pick again the next time you sign in.</p>
              <div>
                <SubmitButton>Use this car</SubmitButton>
              </div>
            </form>
          )}
        </section>
      ) : vehicles.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-4 py-6 text-sm text-ink-soft">
          {canAdd ? "No vehicles yet. Add the cars that carry field equipment." : "No vehicles yet. Ask an admin or storekeeper to add the cars."}
        </p>
      ) : (
        <>
          <div className="mb-4 flex gap-4 border-b border-line text-sm">
            <TabButton active={tab === "fleet"} onClick={() => pickTab("fleet")}>
              Fleet
            </TabButton>
            <TabButton active={tab === "history"} onClick={() => pickTab("history")}>
              Assignment history
            </TabButton>
          </div>

          {tab === "history" ? (
            <History
              vehicles={vehicles}
              rows={logRows}
              names={names}
              logVehicle={logVehicle}
              logPerson={logPerson}
              logFrom={logFrom}
              logTo={logTo}
              onVehicle={setLogVehicle}
              onPerson={setLogPerson}
              onFrom={setLogFrom}
              onTo={setLogTo}
            />
          ) : (
            <div className={`grid items-start gap-4 ${vehicles.length > 1 ? "lg:grid-cols-[280px_minmax(0,1fr)]" : ""}`}>
              {vehicles.length > 1 ? (
                <ul className="grid gap-2">
                  {vehicles.map((item) => {
                    const selected = item.id === vehicle?.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => pickVehicle(item.id)}
                          className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3 py-3 text-left ${selected ? "border-pine bg-card" : "border-line bg-card hover:border-pine/40"}`}
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-medium">{item.name}</span>
                            <span className="block font-mono text-xs text-ink-soft">{item.plate}</span>
                            <span className="mt-1 block text-xs text-ink-soft">{listLine(item, hideQuantity)}</span>
                          </span>
                          <StatusBadge checkedOut={item.crew.length > 0} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {vehicle ? (
                <VehicleDetail
                  vehicle={vehicle}
                  others={others}
                  choices={choices}
                  logs={logs[vehicle.id] ?? []}
                  sites={sites}
                  hotspots={hotspots}
                  warehouses={warehouses}
                  warehouseStock={warehouseStock}
                  canAssign={canAssign}
                  canMove={canMove}
                  canDelete={canDelete}
                  isTechnician={isTechnician}
                  hideQuantity={hideQuantity}
                  section={section}
                  openLines={openLines}
                  menu={menu}
                  onSection={setSection}
                  onToggleLine={(key) =>
                    setOpenLines((current) => {
                      const next = new Set(current);
                      if (next.has(key)) next.delete(key);
                      else next.add(key);
                      return next;
                    })
                  }
                  onMenu={() => setMenu((current) => !current)}
                  onCloseMenu={() => setMenu(false)}
                  onCheckIn={() => {
                    setMenu(false);
                    setChecking(true);
                  }}
                  onSwitch={() => {
                    setMenu(false);
                    setSwitching(true);
                  }}
                  onDelete={() => {
                    setMenu(false);
                    setDeleting(true);
                  }}
                  onHistory={() => pickTab("history")}
                />
              ) : null}
            </div>
          )}
        </>
      )}

      {adding ? (
        <Dialog title="Add vehicle" onClose={() => setAdding(false)}>
          <form action={createVehicle} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/vehicles" />
            <Field label="Name">
              <input name="name" required className={inputClass} placeholder="Van 2" />
            </Field>
            <Field label="Plate">
              <input name="plate" required className={`${inputClass} font-mono`} placeholder="KDA 123A" />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdding(false)} className="rounded-md border border-line px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton>Add vehicle</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {checking && vehicle ? (
        <Dialog title={`Check in ${vehicle.name}`} onClose={() => setChecking(false)}>
          <form action={checkInVehicle} className="grid gap-3">
            <Keep vehicle={vehicle.id} />
            <p className="text-sm text-ink-soft">
              {vehicle.crew.length === 0
                ? "Nobody is checked into this car."
                : `${vehicle.crew.map((person) => person.name).join(", ")} will leave this car. The equipment stays on board.`}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setChecking(false)} className="rounded-md border border-line px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton disabled={vehicle.crew.length === 0}>Check in</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {switching ? (
        <Dialog title="Switch car" onClose={() => setSwitching(false)}>
          <form action={selectVehicle} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/vehicles" />
            <Field label="Car">
              <ChoiceField
                name="vehicleId"
                label="Car"
                defaultValue={vehicle?.id ?? choices[0]?.id ?? ""}
                options={choices.map((item) => ({ value: item.id, label: `${item.name} · ${item.plate}` }))}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSwitching(false)} className="rounded-md border border-line px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton>Use this car</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {deleting && vehicle ? (
        <Dialog title={`Delete ${vehicle.name}`} onClose={() => setDeleting(false)}>
          <form action={deleteVehicle} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/vehicles" />
            <p className="text-sm text-ink-soft">Move the equipment off this vehicle first. This cannot be undone.</p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="confirm" value="yes" required className="size-4" />
              Delete {vehicle.name} · {vehicle.plate}
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleting(false)} className="rounded-md border border-line px-3 py-2 text-sm">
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

function VehicleDetail({
  vehicle,
  others,
  choices,
  logs,
  sites,
  hotspots,
  warehouses,
  warehouseStock,
  canAssign,
  canMove,
  canDelete,
  isTechnician,
  hideQuantity,
  section,
  openLines,
  menu,
  onSection,
  onToggleLine,
  onMenu,
  onCloseMenu,
  onCheckIn,
  onSwitch,
  onDelete,
  onHistory,
}: {
  vehicle: Vehicle;
  others: Vehicle[];
  choices: { id: string; name: string; plate: string }[];
  logs: VehicleLogBlock[];
  sites: { id: string; label: string }[];
  hotspots: { id: string; label: string }[];
  warehouses: { id: string; name: string }[];
  warehouseStock: StockRow[];
  canAssign: boolean;
  canMove: boolean;
  canDelete: boolean;
  isTechnician: boolean;
  hideQuantity: boolean;
  section: "board" | "log";
  openLines: Set<string>;
  menu: boolean;
  onSection: (section: "board" | "log") => void;
  onToggleLine: (key: string) => void;
  onMenu: () => void;
  onCloseMenu: () => void;
  onCheckIn: () => void;
  onSwitch: () => void;
  onDelete: () => void;
  onHistory: () => void;
}) {
  const available = vehicle.serials.filter((serial) => !serial.testing);
  const testing = vehicle.serials.filter((serial) => serial.testing);
  const lines = groupLines(available, vehicle.balances);
  const itemCount = lines.length + testing.length;
  const headline = vehicle.crew[0];
  const [action, setAction] = useState<{ kind: ActionKind; productId: string } | null>(null);
  useEffect(() => {
    setAction(null);
  }, [vehicle.id]);

  function openAction(kind: ActionKind, productId = "") {
    onSection("board");
    setAction({ kind, productId });
  }

  return (
    <section className="rounded-xl border border-line bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">
              {vehicle.name} · {vehicle.plate}
            </h2>
            <StatusBadge checkedOut={vehicle.crew.length > 0} />
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            {headline
              ? `With ${vehicle.crew.map((person) => person.name).join(", ")}${headline.since ? ` since ${stamp(headline.since)}` : ""}`
              : "Not checked out"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canAssign ? (
            <button type="button" onClick={onCheckIn} disabled={vehicle.crew.length === 0} className="rounded-md border border-line px-3 py-1.5 text-sm disabled:opacity-50">
              Check in
            </button>
          ) : null}
          {isTechnician && choices.length > 1 ? (
            <button type="button" onClick={onSwitch} className="rounded-md border border-line px-3 py-1.5 text-sm">
              Switch car
            </button>
          ) : null}
          {canDelete ? (
            <div className="relative">
              <button type="button" onClick={onMenu} aria-label="Vehicle actions" className="rounded-md border border-line px-2 py-1.5 text-sm">
                ···
              </button>
              {menu ? (
                <>
                  <button type="button" aria-label="Close menu" className="fixed inset-0 z-20 cursor-default" onClick={onCloseMenu} />
                  <div className="absolute right-0 z-30 mt-1 w-40 rounded-md border border-line bg-card py-1 shadow-lg">
                    <button type="button" onClick={onDelete} className="block w-full px-3 py-2 text-left text-sm text-danger">
                      Delete vehicle
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex gap-4 border-b border-line text-sm">
        <TabButton active={section === "board"} onClick={() => onSection("board")}>
          On board{hideQuantity ? "" : ` (${itemCount})`}
        </TabButton>
        <TabButton active={section === "log"} onClick={() => onSection("log")}>
          Crew log
        </TabButton>
      </div>

      {section === "log" ? (
        <div className="mt-4">
          <VehicleLog blocks={logs} onHistory={onHistory} />
        </div>
      ) : (
        <div className="mt-4">
          {canMove ? (
            <div className="mb-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <button type="button" onClick={() => openAction("use", lines[0]?.productId ?? "")} className="text-pine">
                Record use
              </button>
              <button type="button" onClick={() => openAction("move", lines[0]?.productId ?? "")} className="text-pine disabled:opacity-40" disabled={others.length === 0}>
                Move to vehicle
              </button>
              <button type="button" onClick={() => openAction("return", lines[0]?.productId ?? "")} className="text-pine">
                Return to warehouse
              </button>
              <button type="button" onClick={() => openAction("load")} className="text-pine">
                Load stock
              </button>
            </div>
          ) : null}

          {action && canMove ? (
            <VehicleActions
              kind={action.kind}
              productId={action.productId}
              vehicle={vehicle}
              others={others}
              sites={sites}
              hotspots={hotspots}
              warehouses={warehouses}
              warehouseStock={warehouseStock}
              includeHotspot={isTechnician}
              hideQuantity={hideQuantity}
              onClose={() => setAction(null)}
            />
          ) : null}

          {lines.length === 0 && testing.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-soft">Nothing is loaded on this vehicle.</p>
          ) : lines.length > 0 ? (
            <ul className="divide-y divide-line border-y border-line">
              {lines.map((line) => {
                const open = openLines.has(line.key);
                return (
                  <li key={line.key}>
                    <div className="flex items-center gap-2 py-2.5 text-sm">
                      {line.serials.length > 0 ? (
                        <button type="button" onClick={() => onToggleLine(line.key)} className="grid size-6 place-items-center text-ink-soft" aria-label={`${open ? "Hide" : "Show"} ${line.name}`}>
                          <Chevron open={open} />
                        </button>
                      ) : (
                        <span className="size-6" />
                      )}
                      <span className="min-w-0 flex-1 font-medium">{line.name}</span>
                      {hideQuantity ? null : <span className="text-ink-soft">{line.detail}</span>}
                      {canMove ? (
                        <span className="flex gap-3 text-pine">
                          <button type="button" onClick={() => openAction("use", line.productId)}>
                            Use
                          </button>
                          <button type="button" onClick={() => openAction("move", line.productId)} disabled={others.length === 0} className="disabled:opacity-40">
                            Move
                          </button>
                          <button type="button" onClick={() => openAction("return", line.productId)}>
                            Return
                          </button>
                        </span>
                      ) : null}
                    </div>
                    {open ? (
                      <ul className="grid gap-1 pb-3 pl-8">
                        {line.serials.map((serial) => (
                          <li key={serial.id} className="font-mono text-xs text-ink-soft">
                            {serial.serialNumber}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}

          {testing.length > 0 ? (
            <div className="mt-4">
              <h3 className="text-sm font-medium">Out for testing</h3>
              <ul className="mt-2 grid gap-1 text-sm">
                {testing.map((serial) => (
                  <li key={serial.id}>
                    <span className="font-mono text-xs">{serial.serialNumber}</span> {serial.productName}
                  </li>
                ))}
              </ul>
              {canMove ? (
                <form action={finishTestingAction} className="mt-3 grid max-w-md gap-3">
                  <Keep vehicle={vehicle.id} />
                  <input type="hidden" name="vehicleId" value={vehicle.id} />
                  {testing.map((serial) => (
                    <label key={serial.id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="serialId" value={serial.id} className="size-4" />
                      <span className="font-mono text-xs">{serial.serialNumber}</span>
                      <span>{serial.productName}</span>
                    </label>
                  ))}
                  <Field label="Note">
                    <input name="note" className={inputClass} placeholder="Testing finished" />
                  </Field>
                  <div>
                    <SubmitButton tone="ghost">Testing finished</SubmitButton>
                  </div>
                </form>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

function History({
  vehicles,
  rows,
  names,
  logVehicle,
  logPerson,
  logFrom,
  logTo,
  onVehicle,
  onPerson,
  onFrom,
  onTo,
}: {
  vehicles: Vehicle[];
  rows: Stay[];
  names: string[];
  logVehicle: string;
  logPerson: string;
  logFrom: string;
  logTo: string;
  onVehicle: (value: string) => void;
  onPerson: (value: string) => void;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
}) {
  return (
    <section className="rounded-xl border border-line bg-card p-4">
        <h2 className="text-base font-semibold">Assignment log</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <ChoiceField
            label="Vehicle"
            value={logVehicle}
            onChange={onVehicle}
            options={[{ value: "", label: "All vehicles" }, ...vehicles.map((item) => ({ value: item.id, label: `${item.name} · ${item.plate}` }))]}
          />
          <ChoiceField
            label="Technician"
            value={logPerson}
            onChange={onPerson}
            options={[{ value: "", label: "All technicians" }, ...names.map((name) => ({ value: name, label: name }))]}
          />
          <input type="date" value={logFrom} onChange={(event) => onFrom(event.target.value)} className={inputClass} aria-label="From" />
          <input type="date" value={logTo} onChange={(event) => onTo(event.target.value)} className={inputClass} aria-label="To" />
        </div>
        {rows.length === 0 ? (
          <p className="mt-4 text-sm text-ink-soft">No check-outs in this range.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-ink-soft">
                <tr>
                  <th className="py-2 font-medium">Technician</th>
                  <th className="py-2 font-medium">Vehicle</th>
                  <th className="py-2 font-medium">Checked out</th>
                  <th className="py-2 font-medium">Checked in</th>
                  <th className="py-2 font-medium">Duration</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((stay) => (
                  <tr key={stay.id} className="border-t border-line">
                    <td className="py-2.5">
                      <span className="mr-2 inline-grid size-7 place-items-center rounded-full bg-pine/15 text-[10px] font-medium text-pine">
                        {stay.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase()}
                      </span>
                      {stay.name}
                    </td>
                    <td className="py-2.5">{stay.vehicleLabel}</td>
                    <td className="py-2.5">{stamp(stay.startedAt)}</td>
                    <td className="py-2.5">
                      {stay.endedAt ? stamp(stay.endedAt) : <span className="rounded-full bg-pine/15 px-2 py-0.5 text-xs font-medium text-pine">In use</span>}
                    </td>
                    <td className="py-2.5 text-ink-soft">
                      {formatDuration((stay.endedAt ? new Date(stay.endedAt) : new Date()).getTime() - new Date(stay.startedAt).getTime())}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </section>
  );
}

function Keep({ vehicle }: { vehicle: string }) {
  return (
    <>
      <input type="hidden" name="returnTo" value="/vehicles" />
      <input type="hidden" name="keep_vehicle" value={vehicle} />
      <input type="hidden" name="keep_tab" value="fleet" />
    </>
  );
}

function StatusBadge({ checkedOut }: { checkedOut: boolean }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${checkedOut ? "bg-pine text-white" : "bg-pine/15 text-pine"}`}>
      {checkedOut ? "Checked out" : "Available"}
    </span>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`border-b-2 pb-2 ${active ? "border-pine font-medium text-ink" : "border-transparent text-ink-soft"}`}>
      {children}
    </button>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`size-4 ${open ? "rotate-90" : ""}`} fill="currentColor" aria-hidden>
      <path d="M7 5l6 5-6 5V5z" />
    </svg>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4" onMouseDown={onClose}>
      <div className="w-full max-w-md rounded-xl border border-line bg-card p-4" onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-label={title}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="text-sm text-ink-soft">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function groupLines(serials: Serial[], balances: Balance[]) {
  const lines: { key: string; productId: string; name: string; detail: string; serials: Serial[] }[] = [];
  const byProduct = new Map<string, Serial[]>();
  for (const serial of serials) {
    const list = byProduct.get(serial.productId) ?? [];
    list.push(serial);
    byProduct.set(serial.productId, list);
  }
  for (const [productId, units] of byProduct) {
    const unit = units[0]?.unit || "units";
    lines.push({
      key: productId,
      productId,
      name: units[0]?.productName ?? "Product",
      detail: `${units.length} ${unit}`,
      serials: units,
    });
  }
  for (const balance of balances) {
    lines.push({
      key: balance.productId,
      productId: balance.productId,
      name: balance.productName,
      detail: `${balance.quantity} ${balance.unit}`,
      serials: [],
    });
  }
  return lines.sort((a, b) => a.name.localeCompare(b.name));
}

function listLine(vehicle: Vehicle, hideQuantity: boolean) {
  const who = vehicle.crew.length === 0 ? "Not checked out" : `With ${vehicle.crew.map((person) => person.name).join(", ")}`;
  if (hideQuantity) return who;
  const parts = stockParts(vehicle);
  if (parts.length === 0) return `${who} · nothing on board`;
  if (parts.length === 1) return `${who} · ${parts[0]} on board`;
  return `${who} · ${parts.length} products on board`;
}

function stockParts(vehicle: Vehicle) {
  const grouped = new Map<string, { count: number; unit: string }>();
  for (const serial of vehicle.serials) {
    const row = grouped.get(serial.productId) ?? { count: 0, unit: serial.unit || "units" };
    row.count += 1;
    grouped.set(serial.productId, row);
  }
  const parts = [...grouped.values()].map((row) => `${row.count} ${row.unit}`);
  for (const balance of vehicle.balances) parts.push(`${balance.quantity} ${balance.unit}`);
  return parts;
}
