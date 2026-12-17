"use client";

import { useState } from "react";

export function ChoiceField({
  name,
  label,
  value,
  defaultValue = "",
  onChange,
  options,
  className = "",
}: {
  name?: string;
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [internal, setInternal] = useState(defaultValue);
  const selected = value ?? internal;
  const current = options.find((option) => option.value === selected);
  return (
    <div className={`relative ${className}`}>
      {name ? <input type="hidden" name={name} value={selected} /> : null}
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((currentOpen) => !currentOpen)}
        className="flex w-full items-center justify-between gap-3 rounded-md border border-line bg-card px-3 py-2.5 text-left text-base text-ink md:py-2 md:text-sm"
      >
        <span className="min-w-0 truncate">{current?.label ?? "Choose"}</span>
        <svg viewBox="0 0 20 20" className="size-4 shrink-0 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M5 7.5 10 12.5 15 7.5" />
        </svg>
      </button>
      {open ? (
        <>
          <button type="button" aria-label="Close list" className="fixed inset-0 z-20 cursor-default" onClick={() => setOpen(false)} />
          <ul className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-line bg-card py-1 shadow-lg">
            {options.map((option) => (
              <li key={option.value}>
                <button
                  type="button"
                  className={`block w-full px-3 py-2 text-left text-sm hover:bg-paper ${option.value === selected ? "bg-pine/15" : ""}`}
                  onClick={() => {
                    if (value === undefined) setInternal(option.value);
                    onChange?.(option.value);
                    setOpen(false);
                  }}
                >
                  {option.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
