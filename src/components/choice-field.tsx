"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type ListBox = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
};

function placeList(button: HTMLButtonElement): ListBox {
  const rect = button.getBoundingClientRect();
  const viewport = window.visualViewport;
  const viewTop = viewport?.offsetTop ?? 0;
  const viewLeft = viewport?.offsetLeft ?? 0;
  const viewHeight = viewport?.height ?? window.innerHeight;
  const viewWidth = viewport?.width ?? window.innerWidth;
  const gap = 4;
  const margin = 8;
  const spaceBelow = viewTop + viewHeight - rect.bottom - gap - margin;
  const spaceAbove = rect.top - viewTop - gap - margin;
  const openBelow = spaceBelow >= 168 || spaceBelow >= spaceAbove;
  const maxHeight = Math.max(120, Math.min(320, openBelow ? spaceBelow : spaceAbove));
  const width = Math.min(rect.width, viewWidth - margin * 2);
  const left = Math.min(Math.max(rect.left, viewLeft + margin), viewLeft + viewWidth - width - margin);
  const top = openBelow ? rect.bottom + gap : Math.max(viewTop + margin, rect.top - gap - maxHeight);
  return { top, left, width, maxHeight };
}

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
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [internal, setInternal] = useState(defaultValue);
  const [box, setBox] = useState<ListBox | null>(null);
  const [mounted, setMounted] = useState(false);
  const selected = value ?? internal;
  const current = options.find((option) => option.value === selected);

  useEffect(() => setMounted(true), []);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const update = () => {
      if (buttonRef.current) setBox(placeList(buttonRef.current));
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={`relative ${className}`}>
      {name ? <input type="hidden" name={name} value={selected} /> : null}
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((currentOpen) => !currentOpen)}
        className="flex w-full items-center justify-between gap-3 rounded-md border border-line bg-card px-3 py-2.5 text-left text-base text-ink md:py-2 md:text-sm"
      >
        <span className="min-w-0 truncate">{current?.label ?? "Choose"}</span>
        <svg viewBox="0 0 20 20" className="size-4 shrink-0 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M5 7.5 10 12.5 15 7.5" />
        </svg>
      </button>
      {mounted && open && box
        ? createPortal(
            <ul
              ref={listRef}
              role="listbox"
              aria-label={label}
              className="fixed z-50 overflow-y-auto overscroll-contain rounded-md border border-line bg-card py-1 shadow-lg"
              style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }}
              onMouseDown={(event) => event.stopPropagation()}
            >
              {options.map((option) => (
                <li key={option.value} role="option" aria-selected={option.value === selected}>
                  <button
                    type="button"
                    className={`block w-full px-3 py-2.5 text-left text-base hover:bg-paper md:py-2 md:text-sm ${option.value === selected ? "bg-pine/15" : ""}`}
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
            </ul>,
            document.body,
          )
        : null}
    </div>
  );
}
