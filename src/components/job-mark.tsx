import type { JobPriority, JobStatus } from "@prisma/client";
import { jobAttention } from "@/lib/jobs";

export function JobMark({ title, priority, status }: { title: string; priority: JobPriority; status: JobStatus }) {
  const flag = jobAttention({ title, priority, status });
  if (flag === "invoice") {
    return <span className="rounded-full bg-kodi-orange px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">Invoice</span>;
  }
  if (flag === "urgent") {
    return <span className="rounded-full bg-danger px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">Urgent</span>;
  }
  return null;
}

export function attentionClass(job: { title: string; priority: JobPriority; status: JobStatus }) {
  const flag = jobAttention(job);
  if (flag === "invoice") return "border-l-kodi-orange bg-kodi-orange/15";
  if (flag === "urgent") return "border-l-danger bg-danger/15";
  return "";
}
