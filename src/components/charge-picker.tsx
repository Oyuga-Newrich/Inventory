"use client";

import Link from "next/link";
import { useState } from "react";
import { ChoiceField } from "@/components/choice-field";
import { ServiceAreaSwitch } from "@/components/service-area";
import { inputClass } from "@/components/ui";
import {
  PRICE_LINES_MAX,
  formatPrice,
  hasAwayPrices,
  priceAt,
  priceLabel,
  quantityOf,
  type ChargePick,
  type ServiceArea,
  type WorkPriceItem,
} from "@/lib/prices";

type Line = { id: string; quantity: string };

export function ChargePicker({
  prices,
  initial,
  label = "Service charges",
  onTotal,
}: {
  prices: WorkPriceItem[];
  initial?: ChargePick;
  label?: string;
  onTotal?: (total: number) => void;
}) {
  const byId = new Map(prices.map((item) => [item.id, item]));
  const [area, setArea] = useState<ServiceArea>(initial?.area ?? "local");
  const [lines, setLines] = useState<Line[]>(() =>
    (initial?.lines ?? []).filter((line) => byId.has(line.id)).map((line) => ({ id: line.id, quantity: String(line.quantity) })),
  );
  const totalOf = (rows: Line[], where: ServiceArea) =>
    rows.reduce((sum, row) => {
      const item = byId.get(row.id);
      return item ? sum + priceAt(item, where) * quantityOf(row.quantity) : sum;
    }, 0);
  const total = totalOf(lines, area);
  const available = prices.filter((item) => !lines.some((line) => line.id === item.id));

  function update(next: Line[]) {
    setLines(next);
    onTotal?.(totalOf(next, area));
  }

  function changeArea(next: ServiceArea) {
    setArea(next);
    const sum = totalOf(lines, next);
    if (sum) onTotal?.(sum);
  }

  if (prices.length === 0) {
    return (
      <div>
        <p className="mb-1.5 text-sm font-medium">{label}</p>
        <p className="text-sm text-ink-soft">
          No service charges yet.{" "}
          <Link href="/service-charges" className="font-medium text-pine">
            Open Service charges
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="grid min-w-0 gap-2">
      <input type="hidden" name="priceArea" value={area} />
      <span className="text-sm font-medium">{label}</span>
      {hasAwayPrices(prices) ? <ServiceAreaSwitch value={area} onChange={changeArea} /> : null}
      {lines.map((line) => {
        const item = byId.get(line.id);
        if (!item) return null;
        const quantity = quantityOf(line.quantity);
        return (
          <div key={line.id} className="grid gap-2 rounded-md border border-line bg-paper p-2">
            <input type="hidden" name="priceId" value={line.id} />
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <span className="block break-words text-sm font-medium">{item.name}</span>
                <span className="block text-xs text-ink-soft">{priceLabel(item, area)}</span>
              </span>
              <button
                type="button"
                aria-label={`Remove ${item.name}`}
                onClick={() => update(lines.filter((row) => row.id !== line.id))}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-soft hover:bg-card"
              >
                ×
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm">
                <span className="text-ink-soft">Qty</span>
                <span className="w-20">
                  <input
                    name="priceQuantity"
                    required
                    inputMode="numeric"
                    pattern="[1-9][0-9]*"
                    aria-label={`Quantity of ${item.name}`}
                    value={line.quantity}
                    onChange={(event) => {
                      const value = event.target.value.replace(/\D/g, "").slice(0, 6);
                      update(lines.map((row) => (row.id === line.id ? { ...row, quantity: value } : row)));
                    }}
                    className={`${inputClass} text-center`}
                  />
                </span>
              </label>
              <span className="text-sm font-medium">{formatPrice(priceAt(item, area) * quantity)}</span>
            </div>
          </div>
        );
      })}
      {available.length > 0 && lines.length < PRICE_LINES_MAX ? (
        <ChoiceField
          label="Add work"
          value=""
          onChange={(id) => {
            if (id) update([...lines, { id, quantity: "1" }]);
          }}
          options={[{ value: "", label: "Add from service charges" }, ...available.map((item) => ({ value: item.id, label: `${item.name} · ${priceLabel(item, area)}` }))]}
        />
      ) : null}
      {lines.length > 0 ? (
        <p className="flex justify-between gap-2 text-sm">
          <span className="text-ink-soft">Service charges total</span>
          <span className="font-medium">{formatPrice(total)}</span>
        </p>
      ) : null}
    </div>
  );
}
