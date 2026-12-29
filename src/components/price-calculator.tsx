"use client";

import Link from "next/link";
import { useState } from "react";
import { inputClass } from "@/components/ui";
import { ServiceAreaSwitch } from "@/components/service-area";
import { AREA_LABEL, PRICE_QUANTITY_MAX, chargeQuery, formatPrice, hasAwayPrices, priceAt, priceLabel, priceLine, quantityOf, type ServiceArea, type WorkPriceItem } from "@/lib/prices";

export function PriceCalculator({ prices, canSchedule = false }: { prices: WorkPriceItem[]; canSchedule?: boolean }) {
  const [search, setSearch] = useState("");
  const [area, setArea] = useState<ServiceArea>("local");
  const areas = hasAwayPrices(prices);
  const otherArea: ServiceArea = area === "local" ? "away" : "local";
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const term = search.trim().toLowerCase();
  const shown = term ? prices.filter((item) => `${item.name} ${item.details}`.toLowerCase().includes(term)) : prices;
  const chosen = prices
    .map((item) => ({ item, quantity: quantityOf(quantities[item.id] ?? "") }))
    .filter((line) => line.quantity > 0);
  const total = chosen.reduce((sum, line) => sum + priceAt(line.item, area) * line.quantity, 0);

  function setQuantity(id: string, value: string) {
    setCopied(false);
    setQuantities((current) => ({ ...current, [id]: value.replace(/\D/g, "").slice(0, 6) }));
  }

  async function copy() {
    const text = [...chosen.map((line) => priceLine(line.item, line.quantity, area)), `Total: ${formatPrice(total)}`].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <section className="rounded-xl border border-line bg-card p-4 sm:p-5">
        {areas ? (
          <div className="mb-3">
            <ServiceAreaSwitch
              value={area}
              onChange={(next) => {
                setArea(next);
                setCopied(false);
              }}
            />
          </div>
        ) : null}
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search work"
          aria-label="Search work"
          className={inputClass}
        />
        {shown.length === 0 ? <p className="mt-4 text-sm text-ink-soft">No work matches that search.</p> : null}
        <ul className="mt-3">
          {shown.map((item) => {
            const raw = quantities[item.id] ?? "";
            const quantity = quantityOf(raw);
            return (
              <li key={item.id} className="flex flex-col gap-3 border-t border-line py-3 first:border-t-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="break-words font-medium">{item.name}</p>
                  <p className="text-sm font-medium text-pine">
                    {item.awayPrice > 0 ? `${AREA_LABEL[area]} ` : ""}
                    {priceLabel(item, area)}
                  </p>
                  {item.awayPrice > 0 ? (
                    <p className="text-xs text-ink-soft">
                      {AREA_LABEL[otherArea]} {priceLabel(item, otherArea)}
                    </p>
                  ) : null}
                  {item.details ? <p className="mt-0.5 break-words text-sm text-ink-soft">{item.details}</p> : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Less ${item.name}`}
                    disabled={quantity === 0}
                    onClick={() => setQuantity(item.id, quantity > 1 ? String(quantity - 1) : "")}
                    className="inline-flex size-11 items-center justify-center rounded-md border border-line text-lg disabled:opacity-40 md:size-9"
                  >
                    −
                  </button>
                  <div className="w-20">
                    <input
                      inputMode="numeric"
                      aria-label={`Quantity of ${item.name}`}
                      value={raw}
                      placeholder="0"
                      onChange={(event) => setQuantity(item.id, event.target.value)}
                      className={`${inputClass} text-center`}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={`More ${item.name}`}
                    onClick={() => setQuantity(item.id, String(Math.min(PRICE_QUANTITY_MAX, quantity + 1)))}
                    className="inline-flex size-11 items-center justify-center rounded-md border border-line text-lg md:size-9"
                  >
                    +
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-live="polite" className="rounded-xl border border-line bg-card p-4 sm:p-5 lg:sticky lg:top-6">
        <h2 className="font-semibold">{areas ? `Quote · ${AREA_LABEL[area]}` : "Quote"}</h2>
        {chosen.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Add quantities to work out what the client pays.</p>
        ) : (
          <>
            <ul className="mt-3 grid gap-2 text-sm">
              {chosen.map(({ item, quantity }) => (
                <li key={item.id} className="flex items-start justify-between gap-3">
                  <span className="min-w-0 break-words">
                    {item.name} <span className="text-ink-soft">× {quantity}</span>
                  </span>
                  <span className="shrink-0 font-medium">{formatPrice(priceAt(item, area) * quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
              <span className="font-semibold">Total</span>
              <span className="text-lg font-semibold">{formatPrice(total)}</span>
            </div>
            {canSchedule ? (
              <Link
                href={chargeQuery({ area, lines: chosen.map((line) => ({ id: line.item.id, quantity: line.quantity })) })}
                className="mt-4 flex min-h-11 items-center justify-center rounded-md bg-pine px-3 text-sm font-medium text-white"
              >
                Schedule a job with these charges
              </Link>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={copy} className={`min-h-11 rounded-md px-3 text-sm font-medium ${canSchedule ? "border border-line" : "bg-pine text-white"}`}>
                {copied ? "Copied" : "Copy quote"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuantities({});
                  setCopied(false);
                }}
                className="min-h-11 rounded-md border border-line px-3 text-sm font-medium"
              >
                Clear
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
