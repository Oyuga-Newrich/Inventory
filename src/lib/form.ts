import type { Role } from "@/lib/auth-token";
import { AppError } from "@/lib/errors";

export const RETURN_PATHS = new Set([
  "/dashboard",
  "/products",
  "/warehouses",
  "/receive",
  "/issue",
  "/vehicles",
  "/customers",
  "/hotspots",
  "/installed",
  "/returns",
  "/history",
  "/team",
  "/company",
  "/settings",
  "/schedule",
  "/service-charges",
  "/system",
]);

/** Keeps the vehicles board on the same car, tab, and panel after a save. */
export function vehicleBoardQuery(formData: FormData) {
  const params = new URLSearchParams();
  const vehicle = String(formData.get("keep_vehicle") ?? "").trim();
  const tab = String(formData.get("keep_tab") ?? "").trim();
  const panel = String(formData.get("keep_panel") ?? "").trim();
  if (/^[a-z0-9]+$/i.test(vehicle) && vehicle.length <= 40) params.set("vehicle", vehicle);
  if (tab === "fleet" || tab === "history") params.set("tab", tab);
  if (panel === "use" || panel === "move" || panel === "return" || panel === "test") params.set("panel", panel);
  return params;
}

export function returnPath(formData: FormData, fallback: string) {
  const value = String(formData.get("returnTo") ?? "");
  return RETURN_PATHS.has(value) ? value : fallback;
}

/** Company detail pages live under /system/[id]. */
export function systemPath(value: string) {
  if (value === "/system" || /^\/system\/[A-Za-z0-9_-]{1,40}$/.test(value)) return value;
  return null;
}

/** Filters to put back on /customers after adding a customer or a site. */
export function customerListQuery(formData: FormData) {
  const params = new URLSearchParams();
  const q = String(formData.get("keep_q") ?? "").trim().slice(0, 80);
  const site = String(formData.get("keep_site") ?? "").trim().slice(0, 80);
  const sites = String(formData.get("keep_sites") ?? "");
  const page = String(formData.get("keep_page") ?? "").trim();
  const id = String(formData.get("keep_id") ?? "").trim();
  if (q) params.set("q", q);
  if (site) params.set("site", site);
  if (sites === "with" || sites === "without") params.set("sites", sites);
  if (/^\d+$/.test(page)) {
    const number = Number(page);
    if (number > 1 && number < 100000) params.set("page", String(number));
  }
  if (/^[a-z0-9]+$/i.test(id) && id.length <= 40) params.set("id", id);
  return params;
}

/** Search and open hotspot to put back on /hotspots. */
export function hotspotListQuery(formData: FormData) {
  const params = new URLSearchParams();
  const q = String(formData.get("keep_q") ?? "").trim().slice(0, 80);
  const page = String(formData.get("keep_page") ?? "").trim();
  const id = String(formData.get("keep_id") ?? "").trim();
  if (q) params.set("q", q);
  if (/^\d+$/.test(page)) {
    const number = Number(page);
    if (number > 1 && number < 100000) params.set("page", String(number));
  }
  if (/^[a-z0-9]+$/i.test(id) && id.length <= 40) params.set("id", id);
  return params;
}

/** Filters to put back on /installed after a return or a retirement. */
export function installedListQuery(formData: FormData) {
  const params = new URLSearchParams();
  const q = String(formData.get("keep_q") ?? "").trim().slice(0, 80);
  const product = String(formData.get("keep_product") ?? "").trim();
  const site = String(formData.get("keep_site") ?? "").trim().slice(0, 80);
  const page = String(formData.get("keep_page") ?? "").trim();
  const id = String(formData.get("keep_id") ?? "").trim();
  if (q) params.set("q", q);
  if (/^[a-z0-9]+$/i.test(product) && product.length <= 40) params.set("product", product);
  if (site) params.set("site", site);
  if (/^\d+$/.test(page)) {
    const number = Number(page);
    if (number > 1 && number < 100000) params.set("page", String(number));
  }
  if (/^[a-z0-9]+$/i.test(id) && id.length <= 40) params.set("id", id);
  return params;
}

export function requiredText(formData: FormData, key: string, label: string, max: number) {
  const value = String(formData.get(key) ?? "").trim();
  if (!value) throw new AppError(`${label} is required`);
  if (value.length > max) throw new AppError(`${label} must be ${max} characters or fewer`);
  return value;
}

export function optionalText(formData: FormData, key: string, max: number) {
  const value = String(formData.get(key) ?? "").trim();
  if (value.length > max) throw new AppError(`Keep that field to ${max} characters or fewer`);
  return value;
}

export function emailFrom(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    throw new AppError("Enter a valid email address");
  }
  return email;
}

export function passwordFrom(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8 || password.length > 72) {
    throw new AppError("Password must be 8 to 72 characters");
  }
  return password;
}

export function roleFrom(formData: FormData): Role {
  const role = String(formData.get("role") ?? "");
  if (role !== "ADMIN" && role !== "NOC" && role !== "STOREKEEPER" && role !== "TECHNICIAN") {
    throw new AppError("Choose a role");
  }
  return role;
}

export function trackingFrom(formData: FormData): "SERIAL" | "QUANTITY" {
  const value = String(formData.get("tracking") ?? "");
  if (value !== "SERIAL" && value !== "QUANTITY") {
    throw new AppError("Choose how this product is tracked");
  }
  return value;
}

export function skuFrom(formData: FormData) {
  const sku = String(formData.get("sku") ?? "").trim().toUpperCase();
  if (!sku) return null;
  if (!/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(sku)) {
    throw new AppError("SKU can use letters, numbers, and dashes");
  }
  return sku;
}

export function reorderFrom(formData: FormData) {
  const raw = String(formData.get("reorderLevel") ?? "0").trim();
  if (!/^\d+$/.test(raw)) throw new AppError("Reorder level must be a whole number");
  const value = Number(raw);
  if (value > 1_000_000) throw new AppError("Reorder level is too large");
  return value;
}

export function quantityFrom(formData: FormData, key = "quantity") {
  const raw = String(formData.get(key) ?? "").trim();
  if (!/^\d+$/.test(raw)) throw new AppError("Enter a whole quantity");
  const value = Number(raw);
  if (value < 1 || value > 1_000_000) {
    throw new AppError("Enter a quantity between 1 and 1000000");
  }
  return value;
}

export function deltaFrom(formData: FormData) {
  const raw = String(formData.get("delta") ?? "").trim();
  if (!/^[+-]?\d+$/.test(raw)) throw new AppError("Enter a whole number, such as 5 or -2");
  const delta = Number(raw);
  if (delta === 0) throw new AppError("Enter a change other than zero");
  if (Math.abs(delta) > 1_000_000) throw new AppError("That change is too large");
  return delta;
}

/** Day and person filter to put back on /schedule. */
export function scheduleListQuery(formData: FormData) {
  const params = new URLSearchParams();
  const day = String(formData.get("keep_week") ?? formData.get("keep_day") ?? "").trim();
  const who = String(formData.get("keep_who") ?? "").trim();
  const view = String(formData.get("keep_view") ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) params.set("week", day);
  if (view === "week" || view === "list") params.set("view", view);
  if (who === "all" || who === "unassigned" || (/^[a-z0-9]+$/i.test(who) && who.length <= 40)) {
    params.set("who", who);
  }
  const show = String(formData.get("keep_show") ?? "").trim();
  if (/^[a-z_]{1,20}$/i.test(show) && show !== "all") params.set("show", show);
  const q = String(formData.get("keep_q") ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80);
  if (q) params.set("q", q);
  const job = String(formData.get("keep_job") ?? "").trim();
  if (/^[a-z0-9]+$/i.test(job) && job.length <= 40) params.set("job", job);
  const tab = String(formData.get("keep_tab") ?? "").trim();
  if (tab === "mine" || tab === "all") params.set("tab", tab);
  return params;
}

/** Selected warehouse to put back on /warehouses. */
export function warehouseViewQuery(formData: FormData) {
  const params = new URLSearchParams();
  const view = String(formData.get("keep_view") ?? "").trim();
  if (view === "vehicles" || (/^[a-z0-9]+$/i.test(view) && view.length <= 40)) params.set("view", view);
  return params;
}

export function noteFrom(formData: FormData) {
  return optionalText(formData, "note", 500);
}

export function idFrom(formData: FormData, key: string, label: string) {
  const value = String(formData.get(key) ?? "").trim();
  if (!value) throw new AppError(`${label} is required`);
  return value;
}

export function serialIdsFrom(formData: FormData) {
  return [
    ...new Set(
      formData
        .getAll("serialId")
        .map((value) => String(value).trim())
        .filter(Boolean),
    ),
  ];
}

export function quantitiesFrom(formData: FormData) {
  const items: { productId: string; quantity: number }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("qty_")) continue;
    const raw = String(value).trim();
    if (!raw) continue;
    if (!/^\d+$/.test(raw)) throw new AppError("Quantities must be whole numbers");
    const quantity = Number(raw);
    if (quantity === 0) continue;
    if (quantity > 1_000_000) throw new AppError("That quantity is too large");
    items.push({ productId: key.slice(4), quantity });
  }
  return items;
}

function macAddress(value: string) {
  const hex = value.replace(/[^0-9A-F]/g, "");
  if (!/^[0-9A-F]{12}$/.test(hex)) return null;
  return hex.match(/.{2}/g)!.join(":");
}

/** Turns a scanned or typed code into the value stored on the unit. MAC barcodes are saved as AA:BB:CC:DD:EE:FF. */
export function codesFromScan(raw: string) {
  const text = raw.trim().toUpperCase();
  if (!text) return [];
  const labeled = text.match(
    /^(?:MAC(?:\s*ADDRESS)?|BSSID)\s*[:\-]?\s*((?:[0-9A-F]{2}[:\-\s]){5}[0-9A-F]{2}|[0-9A-F]{4}\.[0-9A-F]{4}\.[0-9A-F]{4}|[0-9A-F]{12})$/,
  );
  if (labeled) {
    const mac = macAddress(labeled[1]);
    return mac ? [mac] : [text];
  }
  if (
    /^(?:[0-9A-F]{2}[:-]){5}[0-9A-F]{2}$/.test(text) ||
    /^(?:[0-9A-F]{2}\s){5}[0-9A-F]{2}$/.test(text) ||
    /^[0-9A-F]{4}\.[0-9A-F]{4}\.[0-9A-F]{4}$/.test(text) ||
    /^[0-9A-F]{12}$/.test(text)
  ) {
    const mac = macAddress(text);
    return mac ? [mac] : [text];
  }
  return [text];
}

/** Serials typed for each product on the receive form, as serials_{productId}. */
export function serialGroupsFrom(formData: FormData) {
  const groups: { productId: string; serialNumbers: string[] }[] = [];
  let total = 0;
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("serials_")) continue;
    const raw = String(value).trim();
    if (!raw) continue;
    const productId = key.slice("serials_".length);
    if (!/^[a-z0-9]+$/i.test(productId) || productId.length > 40) {
      throw new AppError("That product is not in your company");
    }
    const serialNumbers = parseSerialList(raw);
    total += serialNumbers.length;
    groups.push({ productId, serialNumbers });
  }
  if (total > 200) throw new AppError("Receive up to 200 serial numbers at a time");
  return groups;
}

export function parseSerialList(raw: string) {
  const parts = raw.split(/[\n,]+/).flatMap((part) => codesFromScan(part));
  if (parts.length === 0) throw new AppError("Enter at least one serial number");
  if (parts.length > 200) throw new AppError("Receive up to 200 serial numbers at a time");

  const serials: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (part.length > 64) throw new AppError("Serial numbers must be 64 characters or fewer");
    if (seen.has(part)) continue;
    seen.add(part);
    serials.push(part);
  }
  return serials;
}
