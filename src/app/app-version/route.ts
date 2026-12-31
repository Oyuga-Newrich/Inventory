import { readFileSync } from "node:fs";
import { join } from "node:path";

export const dynamic = "force-dynamic";

function appVersion() {
  if (process.env.NODE_ENV !== "production") return process.env.KODI_DEV_BOOT || "dev";
  try {
    return readFileSync(join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim() || "unknown";
  } catch {
    return "unknown";
  }
}

export function GET() {
  return Response.json(
    { version: appVersion() },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
  );
}
