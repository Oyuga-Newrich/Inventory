import type { JobKind, JobPriority, JobStatus } from "@prisma/client";
import { AppError } from "@/lib/errors";
import { JOB_PRIORITY_RANK } from "@/lib/labels";
import { workDayKey } from "@/lib/workday";

export const JOB_KINDS = ["INSTALLATION", "SUPPORT", "SURVEY", "PICKUP", "OUTAGE", "OTHER"] as const;
export const JOB_PRIORITIES = ["URGENT", "HIGH", "NORMAL", "LOW"] as const;
export const JOB_STATUSES = ["SCHEDULED", "ON_SITE", "DONE", "CANCELLED"] as const;
/** The title carries the explanation of the work, so it can run longer than a short label. */
export const JOB_TITLE_MAX = 300;

export function todayKey() {
  return workDayKey();
}

/** An invoice follow-up. The technician already recorded the equipment, so the office only closes it. */
export function isInvoiceJob(title: string) {
  return title.startsWith("Invoice · ");
}

/** Shillings stored as cents. Empty when nothing was entered. */
export function formatInvoiceAmount(cents: number) {
  if (!cents) return "";
  return new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES" }).format(cents / 100);
}

/** Invoice follow-ups and urgent jobs, including after they are closed, so they stay easy to spot. */
export function jobAttention(job: { title: string; priority: JobPriority; status: JobStatus }) {
  if (job.status === "CANCELLED") return null;
  if (isInvoiceJob(job.title)) return "invoice" as const;
  if (job.priority === "URGENT") return "urgent" as const;
  return null;
}

export function dayKeyFromDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function parseDayKey(value: string | undefined, fallback = todayKey()) {
  if (!value || !isDayKey(value)) return fallback;
  return value;
}

export function dayFromKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function shiftDayKey(key: string, delta: number) {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return dayKeyFromDate(date);
}

export function weekStartKey(dayKey: string) {
  const date = dayFromKey(dayKey);
  const weekday = date.getUTCDay();
  const delta = weekday === 0 ? -6 : 1 - weekday;
  return shiftDayKey(dayKey, delta);
}

export function formatMinute(minute: number) {
  const hours = Math.floor(minute / 60);
  const mins = minute % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function minuteFrom(formData: FormData) {
  const value = String(formData.get("startTime") ?? "").trim();
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new AppError("Choose a time");
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) throw new AppError("Choose a time");
  return hour * 60 + minute;
}

export function scheduledOnFrom(formData: FormData) {
  const value = String(formData.get("scheduledOn") ?? "").trim();
  if (!isDayKey(value)) throw new AppError("Choose a date");
  return dayFromKey(value);
}

export function kindFrom(formData: FormData): JobKind {
  const value = String(formData.get("kind") ?? "");
  if (!JOB_KINDS.includes(value as JobKind)) throw new AppError("Choose a type of job");
  return value as JobKind;
}

export function priorityFrom(formData: FormData): JobPriority {
  const value = String(formData.get("priority") ?? "NORMAL");
  if (!JOB_PRIORITIES.includes(value as JobPriority)) throw new AppError("Choose a priority");
  return value as JobPriority;
}

export function statusFrom(value: string): JobStatus | "NOTE" {
  if (value === "NOTE") return "NOTE";
  if (!JOB_STATUSES.includes(value as JobStatus)) throw new AppError("Choose what happened on this job");
  return value as JobStatus;
}

export function sortJobs<T extends { priority: JobPriority; createdAt: Date }>(jobs: T[]) {
  return [...jobs].sort(
    (a, b) => JOB_PRIORITY_RANK[a.priority] - JOB_PRIORITY_RANK[b.priority] || a.createdAt.getTime() - b.createdAt.getTime(),
  );
}

function isDayKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 2000 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
