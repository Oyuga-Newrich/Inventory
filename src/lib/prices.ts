import { AppError } from "@/lib/errors";
import { formatInvoiceAmount } from "@/lib/jobs";

export type WorkPriceItem = {
  id: string;
  name: string;
  price: number;
  awayPrice: number;
  unit: string;
  details: string;
};

export const PRICE_QUANTITY_MAX = 100000;
export const PRICE_LINES_MAX = 30;

export function canManagePrices(role: string) {
  return role === "ADMIN" || role === "NOC";
}

export function formatPrice(cents: number) {
  return formatInvoiceAmount(cents) || "Ksh 0.00";
}

export function priceInput(cents: number) {
  if (!cents) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export type ServiceArea = "local" | "away";

export const AREA_LABEL: Record<ServiceArea, string> = { local: "Local", away: "Away" };

export function serviceArea(value: unknown): ServiceArea {
  return value === "away" ? "away" : "local";
}

/** An away price of 0 means the work costs the same wherever it is done. */
export function priceAt(item: Pick<WorkPriceItem, "price" | "awayPrice">, area: ServiceArea = "local") {
  return area === "away" && item.awayPrice > 0 ? item.awayPrice : item.price;
}

export function hasAwayPrices(items: Pick<WorkPriceItem, "awayPrice">[]) {
  return items.some((item) => item.awayPrice > 0);
}

export function priceLabel(item: Pick<WorkPriceItem, "price" | "awayPrice" | "unit">, area: ServiceArea = "local") {
  const unit = item.unit.trim();
  const price = formatPrice(priceAt(item, area));
  return unit && unit.toLowerCase() !== "each" ? `${price} per ${unit}` : price;
}

export function bothPrices(item: Pick<WorkPriceItem, "price" | "awayPrice" | "unit">) {
  if (!item.awayPrice) return priceLabel(item);
  return `Local ${priceLabel(item, "local")} · Away ${priceLabel(item, "away")}`;
}

export function quantityOf(raw: string) {
  const value = raw.trim();
  if (!/^\d+$/.test(value)) return 0;
  const quantity = Number(value);
  return quantity > PRICE_QUANTITY_MAX ? PRICE_QUANTITY_MAX : quantity;
}

export function priceLine(item: Pick<WorkPriceItem, "name" | "price" | "awayPrice" | "unit">, quantity: number, area: ServiceArea = "local") {
  const unit = item.unit.trim();
  const count = unit && unit.toLowerCase() !== "each" ? `${quantity} ${unit}` : `${quantity}`;
  const price = priceAt(item, area);
  const name = item.awayPrice > 0 ? `${item.name} (${AREA_LABEL[area].toLowerCase()})` : item.name;
  return `${name}: ${count} × ${formatPrice(price)} = ${formatPrice(price * quantity)}`;
}

export function priceFrom(formData: FormData, key = "price") {
  const raw = String(formData.get(key) ?? "").trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) throw new AppError("Enter the price in shillings");
  const cents = Math.round(Number(raw) * 100);
  if (cents < 1 || cents > 10_000_000_00) throw new AppError("Enter a price between 0.01 and 10,000,000 shillings");
  return cents;
}

export function awayPriceFrom(formData: FormData) {
  return String(formData.get("awayPrice") ?? "").trim() ? priceFrom(formData, "awayPrice") : 0;
}

export type JobChargeItem = {
  id: string;
  workPriceId: string | null;
  name: string;
  unit: string;
  price: number;
  quantity: number;
  area: ServiceArea;
};

export type ChargePick = { area: ServiceArea; lines: { id: string; quantity: number }[] };

export function toJobCharges(rows: (Omit<JobChargeItem, "area"> & { area: string })[]): JobChargeItem[] {
  return rows.map((row) => ({
    id: row.id,
    workPriceId: row.workPriceId,
    name: row.name,
    unit: row.unit,
    price: row.price,
    quantity: row.quantity,
    area: serviceArea(row.area),
  }));
}

export function chargesTotal(charges: Pick<JobChargeItem, "price" | "quantity">[]) {
  return charges.reduce((sum, charge) => sum + charge.price * charge.quantity, 0);
}

export function chargeLines(charges: Pick<JobChargeItem, "name" | "unit" | "price" | "quantity" | "area">[]) {
  return charges.map((charge) => {
    const unit = charge.unit.trim();
    const count = unit && unit.toLowerCase() !== "each" ? `${charge.quantity} ${unit}` : `${charge.quantity}`;
    const where = charge.area === "away" ? " (away)" : "";
    return `${charge.name}${where}: ${count} × ${formatPrice(charge.price)} = ${formatPrice(charge.price * charge.quantity)}`;
  });
}

export function chargeCount(charge: Pick<JobChargeItem, "unit" | "quantity">) {
  const unit = charge.unit.trim();
  return unit && unit.toLowerCase() !== "each" ? `${charge.quantity} ${unit} ×` : `${charge.quantity} ×`;
}

export function chargePickOf(charges: JobChargeItem[]): ChargePick {
  return {
    area: charges[0]?.area ?? "local",
    lines: charges.flatMap((charge) => (charge.workPriceId ? [{ id: charge.workPriceId, quantity: charge.quantity }] : [])),
  };
}

/** Carries a quote from Service charges into the schedule form as id:quantity pairs. */
export function chargeQuery(pick: ChargePick) {
  const params = new URLSearchParams();
  params.set("charges", pick.lines.map((line) => `${line.id}:${line.quantity}`).join(","));
  if (pick.area === "away") params.set("area", "away");
  return `/schedule?${params.toString()}`;
}

export function chargePickFromQuery(charges: string | undefined, area: string | undefined): ChargePick | null {
  if (!charges) return null;
  const lines = charges
    .split(",")
    .slice(0, PRICE_LINES_MAX)
    .flatMap((part) => {
      const [id, raw] = part.split(":");
      const quantity = quantityOf(raw ?? "");
      return id && /^[a-z0-9]{1,40}$/i.test(id) && quantity > 0 ? [{ id, quantity }] : [];
    });
  return lines.length ? { area: serviceArea(area), lines } : null;
}

export function priceSelections(formData: FormData) {
  const ids = formData.getAll("priceId").map((value) => String(value).trim());
  const quantities = formData.getAll("priceQuantity").map((value) => String(value).trim());
  const merged = new Map<string, number>();
  ids.forEach((id, index) => {
    if (!id) return;
    const raw = quantities[index] ?? "";
    const quantity = /^\d+$/.test(raw) ? Number(raw) : 0;
    if (quantity < 1 || quantity > PRICE_QUANTITY_MAX) throw new AppError("Enter a quantity for each type of work");
    merged.set(id, (merged.get(id) ?? 0) + quantity);
  });
  if (merged.size > PRICE_LINES_MAX) throw new AppError(`Add up to ${PRICE_LINES_MAX} types of work`);
  return [...merged].map(([id, quantity]) => ({ id, quantity }));
}
