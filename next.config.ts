import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Session-scoped pages read cookies and the tenant database on every request.
  cacheComponents: false,
  partialPrefetching: false,
  // Phones on the office Wi-Fi open the dev server by its network address.
  // Without this, Next blocks the scripts, so buttons do nothing off localhost.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  experimental: {
    serverActions: {
      allowedOrigins: ["192.168.*.*:3000", "10.*.*.*:3000"],
    },
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
      {
        source: "/app-version",
        headers: [{ key: "Cache-Control", value: "no-store, no-cache, must-revalidate" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
