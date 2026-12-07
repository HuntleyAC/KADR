import { defineConfig, devices } from "@playwright/test";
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
  webServer: {
    command: `npx next dev -p ${PORT} > .screenshots-server.log 2>&1`,
    env: { ORDERS_OPEN: "true", NEXT_DIST_DIR: ".next-shots", TELEGRAM_BOT_TOKEN: "", HIGGSFIELD_API_KEY: "", ANTHROPIC_API_KEY: "" },
    cwd: ROOT,
    url: `http://localhost:${PORT}/login`,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
