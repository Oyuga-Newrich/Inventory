"use client";

import { useState } from "react";
import { receiveAction } from "@/actions/stock";
import { SerialCapture } from "@/components/serial-capture";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";
import { productLabel } from "@/lib/labels";

type Product = { id: string; sku: string | null; name: string; tracking: "SERIAL" | "QUANTITY"; unit: string };
type Warehouse = { id: string; name: string };

export function ReceiveForm({ products, warehouses }: { products: Product[]; warehouses: Warehouse[] }) {
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const product = products.find((item) => item.id === productId) ?? products[0];

  return (
    <form action={receiveAction} className="grid gap-4">
      <input type="hidden" name="returnTo" value="/receive" />
      <input type="hidden" name="tracking" value={product?.tracking ?? ""} />
      <Field label="Product">
        <select
          name="productId"
          className={inputClass}
          value={productId}
          onChange={(event) => setProductId(event.target.value)}
        >
          {products.map((item) => (
            <option key={item.id} value={item.id}>
              {productLabel(item)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Warehouse">
        <select name="warehouseId" className={inputClass} defaultValue={warehouses[0]?.id}>
          {warehouses.map((warehouse) => (
            <option key={warehouse.id} value={warehouse.id}>
              {warehouse.name}
            </option>
          ))}
        </select>
      </Field>
      {product?.tracking === "SERIAL" ? (
        <SerialCapture />
      ) : (
        <Field label={`Quantity (${product?.unit ?? "each"})`}>
          <input name="quantity" type="number" min={1} required className={inputClass} />
        </Field>
      )}
      <Field label="Note">
        <input name="note" className={inputClass} placeholder="Supplier or delivery reference" />
      </Field>
      <div>
        <SubmitButton>Receive stock</SubmitButton>
      </div>
    </form>
  );
}
