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
