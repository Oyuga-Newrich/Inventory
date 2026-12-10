"use client";

import { useMemo, useState } from "react";
import { issueAction } from "@/actions/stock";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";
import { productLabel } from "@/lib/labels";

type Product = { id: string; sku: string | null; name: string; tracking: "SERIAL" | "QUANTITY"; unit: string };
type Warehouse = { id: string; name: string };
type Vehicle = { id: string; name: string; plate: string };
type Serial = { id: string; serialNumber: string; productId: string; warehouseId: string };
type Balance = { productId: string; warehouseId: string; quantity: number };

export function IssueForm({
  products,
  warehouses,
  vehicles,
  serials,
  balances,
  lockVehicle = false,
  showQuantities = true,
}: {
  products: Product[];
  warehouses: Warehouse[];
  vehicles: Vehicle[];
  serials: Serial[];
  balances: Balance[];
  lockVehicle?: boolean;
  showQuantities?: boolean;
}) {
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const product = products.find((item) => item.id === productId) ?? products[0];

  const stockedWarehouses = useMemo(() => {
    return warehouses
      .map((warehouse) => {
        const quantity =
          product?.tracking === "SERIAL"
            ? serials.filter((serial) => serial.productId === product.id && serial.warehouseId === warehouse.id)
                .length
            : (balances.find(
                (balance) => balance.productId === product?.id && balance.warehouseId === warehouse.id,
              )?.quantity ?? 0);
        return { ...warehouse, quantity };
      })
      .filter((warehouse) => warehouse.quantity > 0);
  }, [balances, product, serials, warehouses]);

  const [warehouseId, setWarehouseId] = useState(stockedWarehouses[0]?.id ?? "");
  const selectedWarehouse = stockedWarehouses.find((warehouse) => warehouse.id === warehouseId) ?? stockedWarehouses[0];
  const availableSerials = serials.filter(
    (serial) => serial.productId === product?.id && serial.warehouseId === selectedWarehouse?.id,
  );

  function chooseProduct(nextId: string) {
    setProductId(nextId);
    const next = products.find((item) => item.id === nextId);
    const first = warehouses.find((warehouse) => {
      if (next?.tracking === "SERIAL") {
        return serials.some((serial) => serial.productId === nextId && serial.warehouseId === warehouse.id);
      }
      return balances.some(
        (balance) => balance.productId === nextId && balance.warehouseId === warehouse.id && balance.quantity > 0,
      );
    });
    setWarehouseId(first?.id ?? "");
  }

  if (vehicles.length === 0) {
    return (
      <p className="text-sm text-ink-soft">
        Add a vehicle before issuing stock. Equipment is loaded onto a car, and your name is stored on the movement.
      </p>
    );
  }

  return (
    <form action={issueAction} className="grid gap-4">
      <input type="hidden" name="returnTo" value="/issue" />
      <input type="hidden" name="tracking" value={product?.tracking ?? ""} />
      <Field label="Product">
        <select
          name="productId"
          className={inputClass}
          value={product?.id}
          onChange={(event) => chooseProduct(event.target.value)}
        >
          {products.map((item) => (
            <option key={item.id} value={item.id}>
              {productLabel(item)}
            </option>
          ))}
        </select>
      </Field>
      {stockedWarehouses.length === 0 ? (
        <p className="text-sm text-ink-soft">None of this product is in a warehouse yet. Receive it first.</p>
      ) : null}
      {stockedWarehouses.length > 0 ? (
      <>
      <Field label="Warehouse">
        <select
          name="warehouseId"
          className={inputClass}
          value={selectedWarehouse?.id ?? ""}
          onChange={(event) => setWarehouseId(event.target.value)}
        >
          {stockedWarehouses.map((warehouse) => (
            <option key={warehouse.id} value={warehouse.id}>
              {showQuantities ? `${warehouse.name} (${warehouse.quantity} on hand)` : warehouse.name}
            </option>
          ))}
        </select>
      </Field>
      {product?.tracking === "SERIAL" ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Serial numbers</legend>
          <div className="grid gap-2">
            {availableSerials.map((serial) => (
              <label key={serial.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="serialId" value={serial.id} />
                <span className="font-mono">{serial.serialNumber}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <Field
          label={
            showQuantities
              ? `Quantity (up to ${selectedWarehouse?.quantity ?? 0} ${product?.unit ?? "each"})`
              : "Quantity"
          }
        >
          <input
            name="quantity"
            type="number"
            min={1}
            max={selectedWarehouse?.quantity ?? 1}
            required
            className={inputClass}
          />
        </Field>
      )}
      {lockVehicle && vehicles[0] ? (
        <div>
          <input type="hidden" name="vehicleId" value={vehicles[0].id} />
          <p className="text-sm">
            Onto <span className="font-medium">{vehicles[0].name}</span>
            <span className="font-mono text-xs"> {vehicles[0].plate}</span>
          </p>
        </div>
      ) : (
        <Field label="Vehicle">
          <select name="vehicleId" className={inputClass} defaultValue={vehicles[0]?.id}>
            {vehicles.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.name} · {vehicle.plate}
              </option>
            ))}
          </select>
        </Field>
      )}
      <p className="text-xs text-ink-soft">Your name is stored as the person who moved this stock out of the warehouse.</p>
      <Field label="Note">
        <input name="note" className={inputClass} placeholder="Work order or ticket" />
      </Field>
      <div>
        <SubmitButton>Issue stock</SubmitButton>
      </div>
      </>
      ) : null}
    </form>
  );
}
