import type { NextConfig } from "next";

// Every page in Sellmerge is per-user and live (stock, orders, running tasks),
// so we use plain dynamic rendering rather than Cache Components.
const nextConfig: NextConfig = {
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
