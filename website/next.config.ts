import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Pictures uploaded in the blog editor are served at /media/<id> (app/media/[id]/route.ts).
  images: { localPatterns: [{ pathname: "/media/**", search: "" }] },
  experimental: {
    // The blog editor uploads pictures (up to 5 MB) through a Server Action.
    serverActions: { bodySizeLimit: "6mb" },
  },
  // Basic security headers on every page (HTTPS-only HSTS is added by the host).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  poweredByHeader: false,
  // News is part of the Blog now. Old links keep working (the ?keyword= query is carried over).
  async redirects() {
    return [
      { source: "/news", destination: "/blog", permanent: true },
      { source: "/news/:slug", destination: "/blog/:slug", permanent: true },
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
