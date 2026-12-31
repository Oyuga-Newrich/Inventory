import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { X509Certificate } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "certificates");
const keyPath = path.join(dir, "dev-key.pem");
const certPath = path.join(dir, "dev-cert.pem");

function lanIps() {
  const office = [];
  const extra = [];
  for (const [name, entries] of Object.entries(networkInterfaces())) {
    const officeAdapter = /ethernet|wi-?fi|wlan|wireless/i.test(name);
    for (const entry of entries ?? []) {
      if (entry.family !== "IPv4" || entry.internal) continue;
      (officeAdapter ? office : extra).push(entry.address);
    }
  }
  return { office, extra, all: ["127.0.0.1", ...office, ...extra] };
}

function certCovers(ips) {
  if (!existsSync(certPath) || !existsSync(keyPath)) return false;
  try {
    const san = new X509Certificate(readFileSync(certPath)).subjectAltName ?? "";
    const names = san.split(",").map((part) => part.trim().toLowerCase());
    if (!names.includes("dns:localhost")) return false;
    return ips.every((ip) => names.includes(`ip address:${ip}`));
  } catch {
    return false;
  }
}

const addresses = lanIps();
const ips = addresses.all;
if (!certCovers(ips)) {
  mkdirSync(dir, { recursive: true });
  const san = ["DNS=localhost", ...ips.map((ip) => `IPAddress=${ip}`)].join("&");
  execFileSync(
    "powershell",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(root, "scripts", "dev-cert.ps1"), "-Dir", dir, "-San", san],
    { stdio: "inherit" },
  );
}

function phoneRank(address) {
  if (address.startsWith("169.254.")) return 3;
  if (address.startsWith("192.168.0.") || address.startsWith("10.")) return 0;
  if (address.startsWith("192.168.")) return 1;
  return 2;
}
const phone = [...addresses.office, ...addresses.extra].sort((a, b) => phoneRank(a) - phoneRank(b))[0];
if (phone) {
  console.log(`Phone: https://${phone}:3000`);
}

const child = spawn(
  process.execPath,
  [
    path.join(root, "node_modules", "next", "dist", "bin", "next"),
    "dev",
    "--experimental-https",
    "--experimental-https-key",
    keyPath,
    "--experimental-https-cert",
    certPath,
  ],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_TLS_REJECT_UNAUTHORIZED: "0",
      KODI_DEV_BOOT: String(Date.now()),
    },
  },
);

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
