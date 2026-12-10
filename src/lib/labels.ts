import type { HolderType, MovementType, Role, SerialStatus, TrackingMode } from "@prisma/client";

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  STOREKEEPER: "Storekeeper",
  TECHNICIAN: "Technician",
};

export const STATUS_LABEL: Record<SerialStatus, string> = {
  IN_STOCK: "In warehouse",
  ON_VEHICLE: "On vehicle",
  TESTING: "Out for testing",
  INSTALLED: "Installed",
  HOTSPOT: "At a hotspot",
  RETIRED: "Retired",
};

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  RECEIVE: "Receive",
  ISSUE: "Issue",
  INSTALL: "Install",
  RETURN: "Return",
  TRANSFER: "Transfer",
  ADJUST: "Adjust",
  RETIRE: "Retire",
  TEST: "Testing",
  UPGRADE: "Upgrade",
  RETRIEVE: "Retrieve",
};

export const TRACKING_LABEL: Record<TrackingMode, string> = {
  SERIAL: "Serial number",
  QUANTITY: "Quantity",
};

export const CATEGORY_SUGGESTIONS = ["ONT", "Router", "Radio", "Switch", "Cable", "SFP", "Modem"];

export function productLabel(product: { sku?: string | null; name: string }) {
  return product.sku ? `${product.sku} — ${product.name}` : product.name;
}

export function actorLabel(actor: { name: string } | null | undefined, savedName = "") {
  return actor?.name || savedName || "Removed account";
}

export function formatWhen(date: Date) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function holderName(
  type: HolderType | null,
  id: string | null,
  warehouses: Map<string, string>,
  vehicles: Map<string, string>,
) {
  if (!type || !id) return "—";
  if (type === "WAREHOUSE") return warehouses.get(id) ?? "Warehouse";
  return vehicles.get(id) ?? "Vehicle";
}
