import { AREA_LABEL, chargeCount, chargesTotal, formatPrice, type JobChargeItem } from "@/lib/prices";

export function JobCharges({ charges }: { charges: JobChargeItem[] }) {
  if (charges.length === 0) return null;
  const away = charges[0].area === "away";
  return (
    <div className="text-sm">
      <p className="font-medium">Service charges{away ? ` · ${AREA_LABEL.away}` : ""}</p>
      <ul className="mt-2 grid gap-1.5">
        {charges.map((charge) => (
          <li key={charge.id} className="flex items-start justify-between gap-3">
            <span className="min-w-0 break-words">
              {charge.name} <span className="text-ink-soft">({chargeCount(charge)} {formatPrice(charge.price)})</span>
            </span>
            <span className="shrink-0 font-medium">{formatPrice(charge.price * charge.quantity)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex justify-between gap-3 border-t border-line pt-2 font-semibold">
        <span>Total</span>
        <span>{formatPrice(chargesTotal(charges))}</span>
      </p>
    </div>
  );
}
