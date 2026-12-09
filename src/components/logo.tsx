export function Mark({ size = 48 }: { size?: number }) {
  return <img src="/logo.png" alt="" width={size} height={size} className="shrink-0 rounded-full" />;
}

export function Wordmark({ tone = "ink" }: { tone?: "ink" | "light" }) {
  return (
    <span className={`font-semibold tracking-tight ${tone === "light" ? "text-white" : "text-ink"}`}>
      Kodi<span className="text-kodi-orange">Stock</span>
    </span>
  );
}
