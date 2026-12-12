"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "kodi-theme";
const THEMES = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
] as const;

type Theme = (typeof THEMES)[number]["id"];

function applyTheme(theme: Theme) {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

export function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") setTheme(saved);
  }, []);

  function choose(next: Theme) {
    setTheme(next);
    applyTheme(next);
    localStorage.setItem(STORAGE_KEY, next);
  }

  return (
    <div role="group" aria-label="Theme" className="grid grid-cols-3 gap-0.5 rounded-md bg-white/10 p-0.5">
      {THEMES.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={theme === option.id}
          onClick={() => choose(option.id)}
          className={`rounded px-1 py-1 text-xs ${theme === option.id ? "bg-white text-[#071018]" : "text-white/70 hover:text-white"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
