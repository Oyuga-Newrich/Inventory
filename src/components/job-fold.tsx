export function JobFold({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <details className="group rounded-xl border border-line bg-card">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-base font-semibold">{title}</span>
          {hint ? <span className="mt-0.5 block text-sm text-ink-soft">{hint}</span> : null}
        </span>
        <svg viewBox="0 0 20 20" className="mt-1 size-4 shrink-0 text-ink-soft transition group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <path d="M5 7.5 10 12.5 15 7.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="border-t border-line px-4 py-3">{children}</div>
    </details>
  );
}
