const WORK_ZONE = "Africa/Nairobi";

/** Calendar day in East Africa Time, as YYYY-MM-DD. */
export function workDayKey(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: WORK_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Midnight at the start of the current work day in East Africa Time. */
export function startOfWorkDay(now = new Date()) {
  const [year, month, day] = workDayKey(now).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1, 21, 0, 0));
}

/** Midnight at the end of the current work day in East Africa Time. */
export function endOfWorkDay(now = new Date()) {
  const [year, month, day] = workDayKey(now).split("-").map(Number);
  const end = new Date(Date.UTC(year, month - 1, day, 21, 0, 0));
  if (end.getTime() <= now.getTime()) return new Date(now.getTime() + 60_000);
  return end;
}
