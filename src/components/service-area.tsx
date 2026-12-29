"use client";

import { AREA_LABEL, type ServiceArea } from "@/lib/prices";

export function ServiceAreaSwitch({ value, onChange }: { value: ServiceArea; onChange: (area: ServiceArea) => void }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">Where the work is done</span>
      <div role="group" aria-label="Where the work is done" className="grid grid-cols-2 gap-1 rounded-lg bg-paper p-1">
        {(["local", "away"] as const).map((area) => (
          <button
            key={area}
            type="button"
            aria-pressed={value === area}
            onClick={() => onChange(area)}
            className={`min-h-10 rounded-md px-3 text-sm font-medium ${value === area ? "bg-pine text-white" : "text-ink-soft"}`}
          >
            {AREA_LABEL[area]}
          </button>
        ))}
      </div>
    </div>
  );
}
