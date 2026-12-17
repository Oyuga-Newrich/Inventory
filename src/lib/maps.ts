const PIN_HINT = "Paste a Google Maps link or coordinates, or write a place such as Kitengela, Acacia Road, opposite Naivas.";

export const PIN_PLACEHOLDER = "Maps link, coordinates, or Kitengela, Acacia Road";

export function pinHint() {
  return PIN_HINT;
}

export function mapsHref(raw: string | null | undefined) {
  const value = (raw ?? "").trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return linkHref(value);
  const coords = coordinates(value);
  if (coords) return directions(coords);
  return directions(value);
}

export function placeLabel(raw: string | null | undefined) {
  const value = (raw ?? "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value) || coordinates(value)) return "Pinned location";
  return value;
}

export function isMatchable(raw: string | null | undefined) {
  const value = (raw ?? "").trim();
  if (!value) return false;
  if (/^https?:\/\//i.test(value) || coordinates(value)) return true;
  if (/^[23456789CFGHJMPQRVWX]{4,}\+/i.test(value)) return true;
  if (value.includes(",")) return true;
  return value.length >= 12 && value.split(/\s+/).length >= 3;
}

export function navigationPlace(input: {
  location?: string | null;
  pin?: string | null;
  siteAddress?: string | null;
  hotspotAddress?: string | null;
}) {
  if (isMatchable(input.location)) return input.location!.trim();
  if (input.pin?.trim()) return input.pin.trim();
  if (input.siteAddress?.trim()) return input.siteAddress.trim();
  if (input.hotspotAddress?.trim()) return input.hotspotAddress.trim();
  return (input.location ?? "").trim();
}

function directions(destination: string) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving`;
}

function linkHref(value: string) {
  if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(value)) return value;
  const at = value.match(/@(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/);
  if (at) {
    const coords = coordinates(`${at[1]},${at[2]}`);
    if (coords) return directions(coords);
  }
  try {
    const url = new URL(value);
    const query = url.searchParams.get("destination") || url.searchParams.get("q") || url.searchParams.get("query");
    if (query && /google\.|maps\./i.test(`${url.hostname}${url.pathname}`)) return directions(query);
    if (/google\.|maps\./i.test(url.hostname)) return value;
  } catch {
    return null;
  }
  return null;
}

function coordinates(value: string) {
  const match = value.trim().match(/^(-?\d{1,3}(?:\.\d+)?)[,\s]+(-?\d{1,3}(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return `${lat},${lng}`;
}
