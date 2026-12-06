import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

// Ключи для создания временного пользователя — из .env.local (как у Next.js).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = 3220;

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "ru-RU",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  // Отдельный next dev со своей папкой сборки — не мешает `npm run dev`.
  // Лог сервера пишется в файл: тест проверяет, что в нём нет ошибок.
  webServer: {
    command: `NEXT_DIST_DIR=.next-e2e npx next dev -p ${PORT} > .e2e-server.log 2>&1`,
    url: `http://localhost:${PORT}/login`,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
