/**
 * Режим «до запуска» (сервер с ORDERS_OPEN=false — см. playwright.config.ts):
 * на главной листа ожидания нет, кнопка «Оформить заказ» ведёт в /orders/new,
 * где гость (без входа и без анонимной сессии) видит «Скоро откроем заказы»
 * и записывается в лист ожидания.
 * Запуск: npm run test:e2e
 */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { admin } from "../tests/helpers";

const PREFIX = "e2e-test-waitlist-";
const browserErrors: string[] = [];

async function cleanup() {
  await admin.from("waitlist").delete().like("email", `${PREFIX}%`);
}

test.beforeAll(cleanup);
test.afterAll(cleanup);

test("главная без листа ожидания; гость записывается в него из /orders/new", async ({ page }) => {
  const main = () => page.getByRole("main");
  page.on("console", (m) => {
    if (m.type() === "error") browserErrors.push(m.text());
  });
  page.on("pageerror", (e) => browserErrors.push(e.message));

  // Гость: на главной кнопка «Оформить заказ», формы листа ожидания нет.
  await page.goto("/");
  await expect(main().getByTestId("waitlist")).toHaveCount(0);
  await main().getByTestId("hero-order").click();

  // Заказы закрыты — в /orders/new лист ожидания вместо мастера, без входа.
  await expect(page).toHaveURL(/\/orders\/new$/);
  const waitlist = main().getByTestId("waitlist");
  await expect(waitlist.getByRole("heading", { name: "Скоро откроем заказы" })).toBeVisible();
  await expect(main().getByTestId("start-order")).toHaveCount(0);
  // Анонимная сессия не создавалась.
  expect((await page.context().cookies()).filter((c) => c.name.startsWith("sb-"))).toEqual([]);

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
