import type { HolderType, JobKind, JobPriority, JobStatus, MovementType, Role, SerialStatus, TrackingMode } from "@prisma/client";

export const ROLE_LABEL: Record<Role, string> = {
  SYSTEM: "System admin",
  ADMIN: "Admin",
  NOC: "NOC",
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
  STOLEN: "Stolen",
};

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  RECEIVE: "Receive",
  ISSUE: "Dispatch",
  INSTALL: "Install",
  RETURN: "Return",
  TRANSFER: "Transfer",
  ADJUST: "Adjust",
  RETIRE: "Retire",
  TEST: "Testing",
  UPGRADE: "Upgrade",
  RETRIEVE: "Retrieve",
  USE: "Used",
  STOLEN: "Stolen",
};

export const JOB_KIND_LABEL: Record<JobKind, string> = {
  INSTALLATION: "Install",
  SUPPORT: "Repair",
  SURVEY: "Site survey",
  PICKUP: "Pickup",
  OUTAGE: "Outage",
  OTHER: "Other",
};

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  SCHEDULED: "Scheduled",
  ON_SITE: "In progress",
  DONE: "Done",
  CANCELLED: "Cancelled",
};

export const JOB_PRIORITY_LABEL: Record<JobPriority, string> = {
  URGENT: "Urgent",
  HIGH: "High",
  NORMAL: "Normal",
  LOW: "Low",
};

export const JOB_PRIORITY_RANK: Record<JobPriority, number> = {
  URGENT: 0,
  HIGH: 1,
  NORMAL: 2,
  LOW: 3,
};

export function jobPlace(job: {
  site: { name: string; customer: { name: string } } | null;
  hotspot: { name: string } | null;
}) {
  if (job.site) return `${job.site.customer.name} — ${job.site.name}`;
  if (job.hotspot) return job.hotspot.name;
  return "Place removed";
}

export function assigneeLabel(assignee: { name: string } | null | undefined, savedName = "") {
  return assignee?.name || savedName || "Unassigned";
}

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
