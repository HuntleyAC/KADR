import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { turnstileTestEnv } from "./e2e/turnstile-test-keys";

// Ключи для создания временного пользователя — из .env.local (как у Next.js).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

// Два отдельных next dev со своими папками сборки — не мешают `npm run dev`:
//   open   — ORDERS_OPEN=true: главный путь клиента через мастер (без входа);
//   closed — ORDERS_OPEN=false: «скоро откроем» и лист ожидания.
// Telegram выключен (пустой токен): тесты не шлют уведомления владельцу.
// Лог каждого сервера пишется в файл: тесты проверяют, что в нём нет ошибок.
const OPEN_PORT = 3220;
const CLOSED_PORT = 3221;
// Заглушка Claude API (e2e/mock-anthropic.mjs): сайт в тестах ходит к ней, а не к Anthropic.
const MOCK_ANTHROPIC_PORT = 3299;
const mockClaude = { ANTHROPIC_BASE_URL: `http://localhost:${MOCK_ANTHROPIC_PORT}`, ANTHROPIC_API_KEY: "mock", ANTHROPIC_MODEL: "claude-opus-5-5" };
// Заглушка Higgsfield (e2e/mock-higgsfield.mjs). Секрет webhook — случайный на каждый прогон
// (в process.env, чтобы его видели и процессы тестов); webhook идёт на сервер «open».
const MOCK_HF_PORT = 3298;
process.env.E2E_HF_WEBHOOK_SECRET ??= ["whsec", randomBytes(24).toString("base64")].join("_");
const signKey = process.env.E2E_HF_WEBHOOK_SECRET;
const mockHiggsfield = (port: number) => ({
  HIGGSFIELD_BASE_URL: `http://localhost:${MOCK_HF_PORT}`,
  HIGGSFIELD_API_KEY: "mock-id:mock-secret",
  HIGGSFIELD_WEBHOOK_SECRET: signKey,
  HIGGSFIELD_WEBHOOK_BASE_URL: `http://localhost:${port}`,
});

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    locale: "ru-RU",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  projects: [
    { name: "open", testMatch: "order-wizard.spec.ts", use: { baseURL: `http://localhost:${OPEN_PORT}` } },
    { name: "closed", testMatch: ["orders-closed.spec.ts", "public-site.spec.ts"], use: { baseURL: `http://localhost:${CLOSED_PORT}` } },
  ],
  webServer: [
    {
      command: `node e2e/mock-anthropic.mjs`,
      env: { MOCK_ANTHROPIC_PORT: String(MOCK_ANTHROPIC_PORT) },
      url: `http://localhost:${MOCK_ANTHROPIC_PORT}/__health`,
      timeout: 30_000,
      reuseExistingServer: false,
    },
    {
      command: `node e2e/mock-higgsfield.mjs`,
      env: { MOCK_HF_PORT: String(MOCK_HF_PORT), MOCK_HF_WEBHOOK_SECRET: signKey },
      url: `http://localhost:${MOCK_HF_PORT}/__health`,
      timeout: 30_000,
      reuseExistingServer: false,
    },
    {
      command: `npx next dev -p ${OPEN_PORT} > .e2e-server.log 2>&1`,
      env: { ORDERS_OPEN: "true", NEXT_DIST_DIR: ".next-e2e", TELEGRAM_BOT_TOKEN: "", ...turnstileTestEnv, ...mockClaude, ...mockHiggsfield(OPEN_PORT) },
      url: `http://localhost:${OPEN_PORT}/login`,
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      command: `npx next dev -p ${CLOSED_PORT} > .e2e-closed-server.log 2>&1`,
      env: { ORDERS_OPEN: "false", NEXT_DIST_DIR: ".next-e2e-closed", TELEGRAM_BOT_TOKEN: "", ...turnstileTestEnv, ...mockClaude, ...mockHiggsfield(CLOSED_PORT) },
      url: `http://localhost:${CLOSED_PORT}/login`,
      timeout: 180_000,
      reuseExistingServer: false,
    },
  ],
});
