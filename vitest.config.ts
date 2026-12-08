import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "node:path";

export default defineConfig({
  // "server-only" в Next.js не даёт импортировать модуль в браузер; в тестах это не нужно.
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "tests/server-only-stub.ts") } },
  test: {
    // Подхватываем .env.local, как Next.js.
    env: loadEnv("test", process.cwd(), ""),
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    // Тесты RLS ходят в настоящий Supabase — даём им время.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
