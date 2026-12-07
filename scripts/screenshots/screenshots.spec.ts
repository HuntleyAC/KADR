/**
 * Скриншоты для проверки вида: главная (заказы закрыты — как на сайте сейчас — и открыты),
 * мастер заказа (шаги «Повод» и «Герои»),
 * кабинет «Мои заказы» — на телефоне и на компьютере.
 * Плюс «первый экран» главной — ровно то, что видно без прокрутки (и на маленьком телефоне 375×667).
 * Запуск: SHOTS_DIR=<папка> npm run screenshots   (по умолчанию .screenshots/)
 * Свои next dev (заказы открыты и закрыты); временный клиент …-test-…@example.com удаляется.
 */
import { test, type BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { admin, makeOrder, testUsers } from "../../tests/helpers";

const users = testUsers("shots-test");
const OUT = process.env.SHOTS_DIR || ".screenshots";
const SIZES = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

async function signIn(context: BrowserContext, email: string) {
  const jar = new Map<string, string>();
  const ssr = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw link.error;
  const verified = await ssr.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "magiclink" });
  if (verified.error) throw verified.error;
  await context.addCookies([...jar].map(([name, value]) => ({ name, value, domain: "localhost", path: "/", sameSite: "Lax" as const })));
}

test.beforeAll(async () => users.cleanupStale());
test.afterAll(async () => users.cleanup());

test("первый экран на маленьком телефоне", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, locale: "ru-RU", reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("http://localhost:3231/");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${OUT}/home-fold-phone-small.png` });
  await context.close();
});

test("скриншоты", async ({ browser }) => {
  test.setTimeout(240_000);
  const user = await users.make("client");
  const { orderId } = await makeOrder(user, { photos: 1 });

  for (const size of SIZES) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, locale: "ru-RU", reducedMotion: "reduce" });
    const page = await context.newPage();
    const shot = async (path: string, name: string) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${OUT}/${name}-${size.name}.png`, fullPage: true });
    };
    await page.goto("http://localhost:3231/");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${OUT}/home-fold-${size.name}.png` });
    // Ответы FAQ раскрыты — чтобы их было видно на снимке.
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    await page.screenshot({ path: `${OUT}/home-${size.name}.png`, fullPage: true });
    await shot("/", "home-open");
    await signIn(context, user.email);
    await shot(`/orders/${orderId}/step/1`, "wizard-occasion");
    await shot(`/orders/${orderId}/step/3`, "wizard-heroes");
    await shot("/orders", "orders");
    await context.close();
  }
});
