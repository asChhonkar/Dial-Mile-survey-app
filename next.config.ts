import type { NextConfig } from "next";

// Source: SURVEY-SETUP-GUIDE.md §3.4 (tested), dashboard headers extended to /api/dashboard.
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  // Serve the static survey at "/" while the browser URL stays "/?src=...".
  // "/?design=b" is the Lumen design (Design B); anything else is the Editorial design (Design C).
  // Order matters: once the first rule rewrites the path, the second no longer matches "/".
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", has: [{ type: "query", key: "design", value: "(?:b|B)" }], destination: "/survey-lumen.html" },
        { source: "/", destination: "/survey.html" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },

  async headers() {
    const noStore = [
      { key: "Cache-Control", value: "no-store" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      // Never let a CDN or browser cache dashboard pages, data or CSVs.
      { source: "/dashboard/:path*", headers: noStore },
      { source: "/dashboard", headers: noStore },
      { source: "/api/dashboard/:path*", headers: noStore },
    ];
  },
};

export default nextConfig;
