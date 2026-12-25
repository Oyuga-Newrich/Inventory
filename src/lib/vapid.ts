import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { generateVAPIDKeys } from "web-push";

type VapidKeys = {
  publicKey: string;
  privateKey: string;
};

let cached: VapidKeys | null = null;

function env(name: string) {
  return (process.env[name] ?? "").trim();
}

function sqliteFile() {
  const url = env("DATABASE_URL");
  if (!url.startsWith("file:")) return null;
  const file = url.slice("file:".length);
  if (!file) return null;
  if (path.isAbsolute(file)) return file;
  return path.join(process.cwd(), "prisma", file);
}

function storePath() {
  const db = sqliteFile();
  if (db) return path.join(path.dirname(db), "vapid.json");
  return path.join(process.cwd(), "vapid.json");
}

function readStored(): VapidKeys | null {
  try {
    const parsed = JSON.parse(readFileSync(storePath(), "utf8")) as Partial<VapidKeys>;
    const publicKey = parsed.publicKey?.trim() ?? "";
    const privateKey = parsed.privateKey?.trim() ?? "";
    if (!publicKey || !privateKey) return null;
    return { publicKey, privateKey };
  } catch {
    return null;
  }
}

function writeStored(keys: VapidKeys) {
  const file = storePath();
  mkdirSync(path.dirname(file), { recursive: true });
  try {
    writeFileSync(file, JSON.stringify(keys), { encoding: "utf8", flag: "wx", mode: 0o600 });
    return keys;
  } catch {
    return readStored() ?? keys;
  }
}

function fromEnv(): VapidKeys | null {
  const publicKey = env("VAPID_PUBLIC_KEY") || env("NEXT_PUBLIC_VAPID_PUBLIC_KEY");
  const privateKey = env("VAPID_PRIVATE_KEY");
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey };
}

export function vapidKeys() {
  const configured = fromEnv();
  if (configured) return configured;
  if (cached) return cached;
  const stored = readStored();
  if (stored) {
    cached = stored;
    return stored;
  }
  if (env("VAPID_PUBLIC_KEY") || env("NEXT_PUBLIC_VAPID_PUBLIC_KEY") || env("VAPID_PRIVATE_KEY")) {
    return null;
  }
  cached = writeStored(generateVAPIDKeys());
  return cached;
}

export function vapidPublicKey() {
  return vapidKeys()?.publicKey ?? "";
}
