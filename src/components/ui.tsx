import type { SerialStatus } from "@prisma/client";

export const inputClass =
  "w-full rounded-md border border-line bg-card px-3 py-2.5 text-base text-ink outline-none ring-pine/30 placeholder:text-ink-soft/70 focus:border-pine focus:ring-2 md:py-2 md:text-sm";

export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description ? <p className="mt-1 max-w-2xl text-sm text-ink-soft">{description}</p> : null}
    </header>
  );
}

export function Card({
  title,
  children,
  action,
}: {
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-line bg-card p-4 sm:p-5">
      {title ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <h2 className="min-w-0 text-base font-semibold">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

export function Flash({ error, ok }: { error?: string; ok?: string }) {
  if (!error && !ok) return null;
  return (
    <p
      className={`mb-4 rounded-md border px-3 py-2 text-sm ${
        error ? "border-danger/30 bg-danger/10 text-danger" : "border-pine/20 bg-pine/10 text-pine"
      }`}
    >
      {error ?? ok}
    </p>
  );
}

export function JobFlash({ error, ok }: { error?: string; ok?: string }) {
  if (!error && !ok) return null;
  return (
    <p className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium text-white ${error ? "bg-danger" : "bg-pine"}`}>
      {error ?? ok}
    </p>
  );
}

const statusTone: Record<SerialStatus, string> = {
  IN_STOCK: "bg-pine/10 text-pine",
  ON_VEHICLE: "bg-amber/15 text-amber",
  TESTING: "bg-amber/15 text-amber",
  INSTALLED: "bg-pine/10 text-pine",
  HOTSPOT: "bg-kodi-orange/15 text-kodi-orange",
  RETIRED: "bg-ink/5 text-ink-soft",
  STOLEN: "bg-danger/15 text-danger",
};

export function StatusBadge({ status, label }: { status: SerialStatus; label: string }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusTone[status]}`}>
      {label}
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-line px-4 py-6 text-sm text-ink-soft">{children}</p>
  );
}
