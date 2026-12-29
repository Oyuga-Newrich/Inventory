"use client";

import { useState } from "react";
import { ChargePicker } from "@/components/charge-picker";
import { Field, inputClass } from "@/components/ui";
import { priceAt, priceInput, type ChargePick, type WorkPriceItem } from "@/lib/prices";

export function InvoiceAmount({ prices, initial = 0, charges }: { prices: WorkPriceItem[]; initial?: number; charges?: ChargePick }) {
  const [amount, setAmount] = useState(() => {
    if (initial || !charges) return priceInput(initial);
    const sum = charges.lines.reduce((total, line) => {
      const item = prices.find((row) => row.id === line.id);
      return item ? total + priceAt(item, charges.area) * line.quantity : total;
    }, 0);
    return priceInput(sum);
  });

  return (
    <div className="grid min-w-0 gap-3">
      {prices.length > 0 ? (
        <ChargePicker
          prices={prices}
          initial={charges}
          label="Work to charge"
          onTotal={(sum) => setAmount(sum ? priceInput(sum) : priceInput(initial))}
        />
      ) : null}
      <Field label="Amount to invoice (KES)">
        <input
          name="invoiceAmount"
          required
          inputMode="decimal"
          placeholder="1500"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className={inputClass}
        />
      </Field>
    </div>
  );
}
