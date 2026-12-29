"use client";

import { useEffect, useMemo, useState } from "react";
import { issueAction, installAction, installHotspotAction, returnVehicleAction, takeForTestingAction, transferAction, useUpAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";

type Serial = { id: string; serialNumber: string; testing?: boolean };
type Option = { productId: string; name: string; unit: string; serials: Serial[]; quantity: number };
type StockRow = {
  warehouseId: string;
  productId: string;
  name: string;
  unit: string;
  tracking: "SERIAL" | "QUANTITY";
  quantity: number;
  serial: { id: string; serialNumber: string } | null;
};

const JOBS = [
  { id: "install", label: "Install at a customer" },
  { id: "use", label: "Maintenance" },
  { id: "test", label: "Take for testing" },
  { id: "hotspot", label: "Install at a hotspot" },
] as const;

type Job = (typeof JOBS)[number]["id"];
type Kind = "use" | "move" | "return" | "load";

export function VehicleActions({
  kind,
  productId,
  vehicle,
  others,
  sites,
  hotspots,
  warehouses,
  warehouseStock,
  includeHotspot,
  hideQuantity,
  useOnly = false,
  onClose,
}: {
  kind: Kind;
  productId: string;
  vehicle: { id: string; name: string; plate: string; serials: { id: string; serialNumber: string; productId: string; productName: string; unit: string; testing: boolean }[]; balances: { productId: string; productName: string; unit: string; quantity: number }[] };
  others: { id: string; name: string; plate: string }[];
  sites: { id: string; label: string }[];
  hotspots: { id: string; label: string }[];
  warehouses: { id: string; name: string }[];
  warehouseStock: StockRow[];
  includeHotspot: boolean;
  hideQuantity: boolean;
  useOnly?: boolean;
  onClose: () => void;
}) {
  if (kind === "load") {
    return (
      <Dialog title={`Load ${vehicle.plate}`} onClose={onClose}>
        <LoadForm vehicleId={vehicle.id} warehouses={warehouses} stock={warehouseStock} onClose={onClose} />
      </Dialog>
    );
  }

  const options = equipmentOptions(vehicle, kind === "move");
  return (
    <Dialog
      title={kind === "use" ? (useOnly ? "Use equipment" : "Record what this equipment is for") : kind === "move" ? "Move to another vehicle" : "Return unused stock"}
      onClose={onClose}
    >
      <p className="mb-3 text-sm text-ink-soft">
        {vehicle.name} · {vehicle.plate}
      </p>
      {options.length === 0 ? (
        <p className="text-sm text-ink-soft">Nothing on this car can be used for that yet.</p>
      ) : kind === "use" ? (
        <UseForm
          vehicleId={vehicle.id}
          options={options}
          initialProductId={productId}
          sites={sites}
          hotspots={hotspots}
          includeHotspot={includeHotspot}
          hideQuantity={hideQuantity}
          useOnly={useOnly}
          onClose={onClose}
        />
      ) : kind === "move" ? (
        <MoveForm vehicleId={vehicle.id} options={options} initialProductId={productId} others={others} hideQuantity={hideQuantity} onClose={onClose} />
      ) : (
        <ReturnForm vehicleId={vehicle.id} options={options} initialProductId={productId} warehouses={warehouses} hideQuantity={hideQuantity} onClose={onClose} />
      )}
    </Dialog>
  );
}

function UseForm({
  vehicleId,
  options,
  initialProductId,
  sites,
  hotspots,
  includeHotspot,
  hideQuantity,
  useOnly,
  onClose,
}: {
  vehicleId: string;
  options: Option[];
  initialProductId: string;
  sites: { id: string; label: string }[];
  hotspots: { id: string; label: string }[];
  includeHotspot: boolean;
  hideQuantity: boolean;
  useOnly: boolean;
  onClose: () => void;
}) {
  const jobs = includeHotspot ? JOBS : JOBS.filter((job) => job.id !== "hotspot");
  const [job, setJob] = useState<Job>(useOnly ? "use" : "install");
  const [productId, setProductId] = useState(options.some((option) => option.productId === initialProductId) ? initialProductId : options[0]!.productId);
  const option = options.find((item) => item.productId === productId) ?? options[0]!;
  const [picked, setPicked] = useState<string[]>([]);
  const [qty, setQty] = useState("1");
  const needsSerial = job === "test" || job === "hotspot";
  const blocked = needsSerial && option.serials.length === 0;
  const ready = option.serials.length > 0 ? picked.length > 0 : Number(qty) >= 1 && Number(qty) <= option.quantity;
  const action = job === "test" ? takeForTestingAction : job === "hotspot" ? installHotspotAction : job === "use" ? useUpAction : installAction;

  useEffect(() => {
    setPicked([]);
    setQty("1");
  }, [productId]);

  return (
    <form action={action} className="grid gap-3">
      <Keep vehicle={vehicleId} />
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <EquipmentPicker options={options} productId={option.productId} hideQuantity={hideQuantity} onChange={setProductId} />
      {blocked ? (
        <p className="text-sm text-ink-soft">This job uses a serial number from the car.</p>
      ) : (
        <EquipmentUnits option={option} picked={picked} onPicked={setPicked} qty={qty} onQty={setQty} />
      )}
      {useOnly ? (
        <p className="text-sm text-ink-soft">For a visit that was not scheduled, write where this equipment was used.</p>
      ) : (
        <Field label="Job">
          <ChoiceField label="Job" value={job} onChange={(next) => setJob(next as Job)} options={jobs.map((item) => ({ value: item.id, label: item.label }))} />
        </Field>
      )}
      {job === "install" ? (
        sites.length === 0 ? (
          <p className="text-sm text-ink-soft">Add a customer and site before an installation.</p>
        ) : (
          <Field label="Customer site">
            <ChoiceField name="siteId" label="Customer site" defaultValue={sites[0]?.id ?? ""} options={sites.map((site) => ({ value: site.id, label: site.label }))} />
          </Field>
        )
      ) : null}
      {job === "hotspot" ? (
        hotspots.length === 0 ? (
          <p className="text-sm text-ink-soft">Add the hotspot on the Hotspots page.</p>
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
      <Field label={job === "use" ? "Where it was used" : "Note"}>
        <input name="note" required={job === "use"} className={inputClass} placeholder={job === "use" ? "Place this was used" : "What was installed"} />
      </Field>
      <Actions onClose={onClose} disabled={!ready || blocked || (job === "install" && sites.length === 0) || (job === "hotspot" && hotspots.length === 0)}>
        {job === "test" ? "Take for testing" : job === "hotspot" ? "Install at hotspot" : job === "use" ? (useOnly ? "Use equipment" : "Record maintenance") : "Record installation"}
      </Actions>
    </form>
  );
}

function MoveForm({
  vehicleId,
  options,
  initialProductId,
  others,
  hideQuantity,
  onClose,
}: {
  vehicleId: string;
  options: Option[];
  initialProductId: string;
  others: { id: string; name: string; plate: string }[];
  hideQuantity: boolean;
  onClose: () => void;
}) {
  const [productId, setProductId] = useState(options.some((option) => option.productId === initialProductId) ? initialProductId : options[0]!.productId);
  const [destination, setDestination] = useState("");
  const option = options.find((item) => item.productId === productId) ?? options[0]!;
  const [picked, setPicked] = useState<string[]>([]);
  const [qty, setQty] = useState("1");
  const ready = option.serials.length > 0 ? picked.length > 0 : Number(qty) >= 1 && Number(qty) <= option.quantity;

  useEffect(() => {
    setPicked([]);
    setQty("1");
  }, [productId]);

  if (others.length === 0) {
    return <p className="text-sm text-ink-soft">Add another vehicle before moving equipment.</p>;
  }

  return (
    <form action={transferAction} className="grid gap-3">
      <Keep vehicle={vehicleId} />
      <input type="hidden" name="fromVehicleId" value={vehicleId} />
      <EquipmentPicker options={options} productId={option.productId} hideQuantity={hideQuantity} onChange={setProductId} />
      <EquipmentUnits option={option} picked={picked} onPicked={setPicked} qty={qty} onQty={setQty} />
      <Field label="Destination">
        <ChoiceField
          name="toVehicleId"
          label="Destination"
          value={destination}
          onChange={setDestination}
          options={[{ value: "", label: "Choose vehicle..." }, ...others.map((item) => ({ value: item.id, label: `${item.name} · ${item.plate}` }))]}
        />
      </Field>
      <Field label="Note">
        <input name="note" className={inputClass} placeholder="Car breakdown or swap" />
      </Field>
      <Actions onClose={onClose} disabled={!ready || !destination}>
        Move equipment
      </Actions>
    </form>
  );
}

function ReturnForm({
  vehicleId,
  options,
  initialProductId,
  warehouses,
  hideQuantity,
  onClose,
}: {
  vehicleId: string;
  options: Option[];
  initialProductId: string;
  warehouses: { id: string; name: string }[];
  hideQuantity: boolean;
  onClose: () => void;
}) {
  const [productId, setProductId] = useState(options.some((option) => option.productId === initialProductId) ? initialProductId : options[0]!.productId);
  const [warehouseId, setWarehouseId] = useState("");
  const option = options.find((item) => item.productId === productId) ?? options[0]!;
  const [picked, setPicked] = useState<string[]>([]);
  const [qty, setQty] = useState("1");
  const ready = option.serials.length > 0 ? picked.length > 0 : Number(qty) >= 1 && Number(qty) <= option.quantity;

  useEffect(() => {
    setPicked([]);
    setQty("1");
  }, [productId]);

  return (
    <form action={returnVehicleAction} className="grid gap-3">
      <Keep vehicle={vehicleId} />
      <input type="hidden" name="vehicleId" value={vehicleId} />
      {warehouses.length === 0 ? (
        <p className="text-sm text-ink-soft">Add a warehouse before returning stock.</p>
      ) : (
        <>
          <EquipmentPicker options={options} productId={option.productId} hideQuantity={hideQuantity} onChange={setProductId} />
          <EquipmentUnits option={option} picked={picked} onPicked={setPicked} qty={qty} onQty={setQty} />
          <Field label="Warehouse">
            <ChoiceField
              name="warehouseId"
              label="Warehouse"
              value={warehouseId}
              onChange={setWarehouseId}
              options={[{ value: "", label: "Choose warehouse..." }, ...warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))]}
            />
          </Field>
          <Field label="Note">
            <input name="note" className={inputClass} />
          </Field>
          <Actions onClose={onClose} disabled={!ready || !warehouseId}>
            Return to warehouse
          </Actions>
        </>
      )}
    </form>
  );
}

function LoadForm({
  vehicleId,
  warehouses,
  stock,
  onClose,
}: {
  vehicleId: string;
  warehouses: { id: string; name: string }[];
  stock: StockRow[];
  onClose: () => void;
}) {
  const stocked = warehouses.filter((warehouse) => stock.some((row) => row.warehouseId === warehouse.id));
  const [warehouseId, setWarehouseId] = useState(stocked[0]?.id ?? "");
  const items = useMemo(() => groupWarehouse(stock.filter((row) => row.warehouseId === warehouseId)), [stock, warehouseId]);
  const [productId, setProductId] = useState(items[0]?.productId ?? "");
  const item = items.find((row) => row.productId === productId) ?? items[0];
  const [picked, setPicked] = useState<string[]>([]);
  const [qty, setQty] = useState("1");
  const firstItem = items[0]?.productId ?? "";

  useEffect(() => {
    setProductId(firstItem);
    setPicked([]);
    setQty("1");
  }, [warehouseId, firstItem]);

  useEffect(() => {
    setPicked([]);
    setQty("1");
  }, [productId]);

  if (stocked.length === 0) {
    return <p className="text-sm text-ink-soft">Receive stock into a warehouse before it can be loaded onto a car.</p>;
  }

  const ready = item ? (item.serials.length > 0 ? picked.length > 0 : Number(qty) >= 1 && Number(qty) <= item.quantity) : false;

  return (
    <form action={issueAction} className="grid gap-3">
      <Keep vehicle={vehicleId} />
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <Field label="From warehouse">
        <ChoiceField
          name="warehouseId"
          label="From warehouse"
          value={warehouseId}
          onChange={setWarehouseId}
          options={stocked.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))}
        />
      </Field>
      <Field label="Items">
        <ChoiceField
          label="Items"
          value={item?.productId ?? ""}
          onChange={setProductId}
          options={items.map((row) => ({
            value: row.productId,
            label: `${row.name} · ${row.serials.length > 0 ? `${row.serials.length} ${row.unit}` : `${row.quantity} ${row.unit}`}`,
          }))}
        />
      </Field>
      {item ? <EquipmentUnits option={item} picked={picked} onPicked={setPicked} qty={qty} onQty={setQty} quantityLabel="Quantity" /> : null}
      <Actions onClose={onClose} disabled={!ready}>
        Load
      </Actions>
    </form>
  );
}

function EquipmentPicker({
  options,
  productId,
  hideQuantity,
  onChange,
}: {
  options: Option[];
  productId: string;
  hideQuantity: boolean;
  onChange: (productId: string) => void;
}) {
  return (
    <Field label="Equipment">
      <ChoiceField
        label="Equipment"
        value={productId}
        onChange={onChange}
        options={options.map((option) => ({ value: option.productId, label: hideQuantity ? option.name : optionLabel(option) }))}
      />
    </Field>
  );
}

function EquipmentUnits({
  option,
  picked,
  onPicked,
  qty,
  onQty,
  quantityLabel = "Quantity",
}: {
  option: Option;
  picked: string[];
  onPicked: (ids: string[]) => void;
  qty: string;
  onQty: (value: string) => void;
  quantityLabel?: string;
}) {
  if (option.serials.length > 0) {
    const ids = option.serials.map((serial) => serial.id);
    const all = ids.every((id) => picked.includes(id));
    return (
      <div>
        <div className="mb-1.5 flex items-center justify-between text-sm font-medium">
          <span>Serial numbers</span>
          <label className="flex items-center gap-2 text-xs font-normal text-ink-soft">
            <input
              type="checkbox"
              checked={all && ids.length > 0}
              onChange={() => onPicked(all ? [] : ids)}
              className="size-4"
            />
            Select all
          </label>
        </div>
        <ul className="max-h-40 overflow-auto rounded-md border border-line">
          {option.serials.map((serial) => (
            <li key={serial.id} className="border-t border-line first:border-t-0">
              <label className="flex items-center gap-2 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  name="serialId"
                  value={serial.id}
                  checked={picked.includes(serial.id)}
                  onChange={() => onPicked(picked.includes(serial.id) ? picked.filter((id) => id !== serial.id) : [...picked, serial.id])}
                  className="size-4"
                />
                <span className="font-mono text-xs">{serial.serialNumber}</span>
                {serial.testing ? <span className="text-xs text-ink-soft">testing</span> : null}
              </label>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <Field label={quantityLabel}>
      <input
        name={`qty_${option.productId}`}
        type="number"
        min={1}
        max={option.quantity}
        value={qty}
        onChange={(event) => onQty(event.target.value)}
        className={inputClass}
      />
    </Field>
  );
}

function Actions({ onClose, disabled, children }: { onClose: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onClose} className="rounded-md border border-line px-3 py-2 text-sm">
        Cancel
      </button>
      <SubmitButton disabled={disabled}>{children}</SubmitButton>
    </div>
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

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4" onMouseDown={onClose}>
      <div className="max-h-[90vh] w-full max-w-md overflow-auto rounded-xl border border-line bg-card p-4" onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-label={title}>
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

function equipmentOptions(
  vehicle: { serials: { id: string; serialNumber: string; productId: string; productName: string; unit: string; testing: boolean }[]; balances: { productId: string; productName: string; unit: string; quantity: number }[] },
  includeTesting: boolean,
): Option[] {
  const serials = vehicle.serials.filter((serial) => includeTesting || !serial.testing);
  const grouped = new Map<string, Option>();
  for (const serial of serials) {
    const option = grouped.get(serial.productId) ?? {
      productId: serial.productId,
      name: serial.productName,
      unit: serial.unit || "units",
      serials: [],
      quantity: 0,
    };
    option.serials.push({ id: serial.id, serialNumber: serial.serialNumber, testing: serial.testing });
    grouped.set(serial.productId, option);
  }
  const options = [...grouped.values()];
  for (const balance of vehicle.balances) {
    options.push({
      productId: balance.productId,
      name: balance.productName,
      unit: balance.unit,
      serials: [],
      quantity: balance.quantity,
    });
  }
  return options.sort((a, b) => a.name.localeCompare(b.name));
}

function optionLabel(option: Option) {
  if (option.serials.length > 0) return `${option.name} · ${option.serials.length} ${option.unit}`;
  return `${option.name} · ${option.quantity} ${option.unit}`;
}

function groupWarehouse(rows: StockRow[]): Option[] {
  const grouped = new Map<string, Option>();
  for (const row of rows) {
    const option = grouped.get(row.productId) ?? {
      productId: row.productId,
      name: row.name,
      unit: row.unit,
      serials: [],
      quantity: row.tracking === "QUANTITY" ? row.quantity : 0,
    };
    if (row.serial) option.serials.push(row.serial);
    if (row.tracking === "QUANTITY") option.quantity = row.quantity;
    grouped.set(row.productId, option);
  }
  return [...grouped.values()].sort((a, b) => a.name.localeCompare(b.name));
}
