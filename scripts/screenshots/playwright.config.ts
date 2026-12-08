import { defineConfig, devices } from "@playwright/test";
import { turnstileTestEnv } from "../../e2e/turnstile-test-keys";
import { existsSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = 3230;

// Скриншоты страниц (scripts/screenshots/screenshots.spec.ts). Не входит в npm run check.
export default defineConfig({
  testDir: ".",
  testMatch: "screenshots.spec.ts",
  workers: 1,
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${PORT}` },
  // Два сервера: заказы открыты (мастер) и закрыты (главная как сейчас на сайте — с листом ожидания).
  webServer: [
    { port: PORT, open: "true", dist: ".next-shots" },
    { port: PORT + 1, open: "false", dist: ".next-shots-closed" },
  ].map((s) => ({
    command: `npx next dev -p ${s.port} > ${s.dist}.log 2>&1`,
    env: { ...turnstileTestEnv, ORDERS_OPEN: s.open, NEXT_DIST_DIR: s.dist, TELEGRAM_BOT_TOKEN: "", HIGGSFIELD_API_KEY: "", ANTHROPIC_API_KEY: "" },
    cwd: ROOT,
    url: `http://localhost:${s.port}/login`,
    timeout: 180_000,
    reuseExistingServer: false,
  })),
});
