import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    // Подхватываем .env.local, как Next.js.
    env: loadEnv("test", process.cwd(), ""),
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    // Тесты RLS ходят в настоящий Supabase — даём им время.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
