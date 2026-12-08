/**
 * Режим «до запуска» (сервер с ORDERS_OPEN=false — см. playwright.config.ts):
 * на главной листа ожидания нет, кнопка «Оформить заказ» ведёт в /orders/new,
 * где клиент (не админ) видит «Скоро откроем заказы» и записывается в лист ожидания.
 * Запуск: npm run test:e2e
 */
import { expect, test, type BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { readFileSync } from "node:fs";
import { admin, testUsers } from "../tests/helpers";

const PREFIX = "e2e-test-waitlist-";
const users = testUsers("e2e-closed");
const browserErrors: string[] = [];

async function cleanup() {
  await admin.from("waitlist").delete().like("email", `${PREFIX}%`);
}

// Вход без письма — как в order-wizard.spec.ts.
async function signIn(context: BrowserContext) {
  const user = await users.make("client");
  const jar = new Map<string, string>();
  const ssr = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
  if (link.error) throw link.error;
  const verified = await ssr.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "magiclink" });
  if (verified.error) throw verified.error;
  await context.addCookies([...jar].map(([name, value]) => ({ name, value, domain: "localhost", path: "/", sameSite: "Lax" as const })));
  return user;
}

test.beforeAll(async () => {
  await cleanup();
  await users.cleanupStale();
});
test.afterAll(async () => {
  await cleanup();
  await users.cleanup();
});

test("главная без листа ожидания; клиент записывается в него из /orders/new", async ({ page, context }) => {
  const main = () => page.getByRole("main");
  page.on("console", (m) => {
    if (m.type() === "error") browserErrors.push(m.text());
  });
  page.on("pageerror", (e) => browserErrors.push(e.message));

  // Гость: на главной кнопка «Оформить заказ», формы листа ожидания нет; кнопка ведёт ко входу.
  await page.goto("/");
  await expect(main().getByTestId("waitlist")).toHaveCount(0);
  await main().getByTestId("hero-order").click();
  await expect(page).toHaveURL(/\/login/);

  // Клиент: заказы закрыты — в /orders/new лист ожидания вместо мастера.
  await signIn(context);
  await page.goto("/");
  await main().getByTestId("hero-order").click();
  await expect(page).toHaveURL(/\/orders\/new$/);
  const waitlist = main().getByTestId("waitlist");
  await expect(waitlist.getByRole("heading", { name: "Скоро откроем заказы" })).toBeVisible();
  await expect(main().getByRole("button", { name: "Начать" })).toHaveCount(0);

  // Ошибка в адресе: браузер не отправит type=email, поэтому проверяем серверную
  // проверку через адрес, который браузер пропускает, а zod — нет.
  await waitlist.getByLabel("Email").fill("a@b");
  await waitlist.getByRole("button", { name: "Сообщить мне" }).click();
  await expect(waitlist.getByText("Проверьте email")).toBeVisible();

  const email = `${PREFIX}${Date.now()}@example.com`;
  await waitlist.getByLabel("Email").fill(email.toUpperCase());
  await waitlist.getByRole("button", { name: "Сообщить мне" }).click();
  await expect(waitlist.getByText("Готово! Напишем, когда откроем заказы.")).toBeVisible();

  // В базе — один адрес в нижнем регистре.
  const { data } = await admin.from("waitlist").select("email").eq("email", email);
  expect(data).toEqual([{ email }]);

  expect(browserErrors, "ошибки в консоли браузера").toEqual([]);
});

test("лог сервера без ошибок (заказы закрыты)", async () => {
  await new Promise((r) => setTimeout(r, 1500));
  const log = readFileSync(".e2e-closed-server.log", "utf8");
  const errors = log.split("\n").filter((l) => /\bError\b|⨯/.test(l));
  expect(errors, log).toEqual([]);
});
