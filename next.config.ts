import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Отдельная папка сборки для автоматической проверки (tests/smoke.test.ts),
  // чтобы она не мешала уже запущенному `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  // Два корневых layout (RU в app/(ru), EN в app/en) — общей 404 нужен global-not-found.
  experimental: { globalNotFound: true },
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
