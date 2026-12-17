"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "kodi-theme";

function applyTheme(theme: "light" | "dark") {
  document.documentElement.dataset.theme = theme;
}

export function ThemeSwitch() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setDark(saved === "dark" || (saved !== "light" && systemDark));
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    const theme = next ? "dark" : "light";
    applyTheme(theme);
    localStorage.setItem(STORAGE_KEY, theme);
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      onClick={toggle}
      className="flex w-full touch-manipulation items-center justify-between gap-3 rounded-md px-3 py-3 text-left text-sm text-white/75 hover:bg-white/5 hover:text-white md:px-1 md:py-2"
    >
      <span>Dark mode</span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full ${dark ? "bg-[#f97316]" : "bg-white/25"}`}>
        <span
          className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white transition-transform ${dark ? "translate-x-5" : "translate-x-0"}`}
        />
      </span>
    </button>
  );
}
