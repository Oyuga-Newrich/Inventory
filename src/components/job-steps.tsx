export function JobSteps({ current, first = "Equipment" }: { current: "equipment" | "install" | "done"; first?: string }) {
  const steps = [
    { id: "equipment", label: first, n: 1 },
    { id: "install", label: "Install", n: 2 },
    { id: "done", label: "Done", n: 3 },
  ] as const;
  const at = current === "equipment" ? 0 : current === "install" ? 1 : 2;

  return (
    <ol className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      {steps.map((step, index) => {
        const done = current === "done" || index < at;
        const active = current !== "done" && index === at;
        return (
          <li key={step.id} className="flex items-center gap-2">
            <span
              className={`inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold ${
                done || active ? "bg-pine text-white" : "bg-ink/10 text-ink-soft"
              }`}
            >
              {done ? "✓" : step.n}
            </span>
            <span className={done || active ? "font-medium text-ink" : "text-ink-soft"}>{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
