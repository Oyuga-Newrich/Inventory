import { formatWhen } from "@/lib/labels";
import type { VehicleLogBlock } from "@/lib/vehicle-log";

export function VehicleLog({ blocks, onHistory }: { blocks: VehicleLogBlock[]; onHistory?: () => void }) {
  return (
    <div>
      <p className="text-sm text-ink-soft">Who was in this car, when, and the equipment they moved or used.</p>
      {blocks.length === 0 ? (
        <p className="mt-4 text-sm text-ink-soft">No one has been recorded in this car yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {blocks.map((block) => (
            <li key={block.id} className="flex gap-3 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-pine/15 text-xs font-medium text-pine">
                {initials(block.name)}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">{block.name}</p>
                <p className="text-xs text-ink-soft">{spanLabel(block)}</p>
                <p className="mt-1 text-sm text-ink-soft">{stayLine(block)}</p>
                {block.actions.length > 0 ? (
                  <ul className="mt-2 grid gap-1">
                    {block.actions.map((action) => (
                      <li key={action.id} className="text-sm">
                        <span className="text-ink-soft">{formatWhen(new Date(action.at))} · </span>
                        {action.text}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {onHistory ? (
        <p className="mt-4 text-sm text-ink-soft">
          For another day or a specific technician, open the{" "}
          <button type="button" onClick={onHistory} className="font-medium text-pine">
            Assignment history
          </button>{" "}
          tab.
        </p>
      ) : null}
    </div>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part[0] ?? "");
  return letters.join("").toUpperCase() || "?";
}

function spanLabel(block: VehicleLogBlock) {
  const start = stamp(block.startedAt);
  if (block.inferred) return `${start} · from stock movements`;
  if (!block.endedAt) return start;
  return start;
}

function stayLine(block: VehicleLogBlock) {
  if (block.inferred) return "Recorded from stock movements";
  if (!block.endedAt) return "Took the vehicle";
  const ms = new Date(block.endedAt).getTime() - new Date(block.startedAt).getTime();
  return `Returned the vehicle after ${formatDuration(ms)}`;
}

export function formatDuration(ms: number) {
  const minutes = Math.max(0, Math.round(ms / 60000));
  const days = Math.floor(minutes / (60 * 24));
  const hours = Math.floor((minutes % (60 * 24)) / 60);
  const mins = minutes % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function stamp(iso: string) {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", day: "numeric", month: "short" }).format(date);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return `${day}, ${time}`;
}

export function nairobiDay(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
}
