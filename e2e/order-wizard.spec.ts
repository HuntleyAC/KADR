/**
 * Главный путь клиента в настоящем браузере:
 * (сервер с ORDERS_OPEN=true — см. playwright.config.ts)
 * вход → 8 шагов мастера → 2 героя с фото → итог → оформление →
 * страница заказа с номером, суммой и сообщением про реквизиты Kaspi.
 * Падает и на ошибках в консоли браузера, и на ошибках в логе next dev.
 * Запуск: npm run test:e2e
 */
import { expect, test, type BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";

import { readFileSync } from "node:fs";
import { admin, png, testUsers } from "../tests/helpers";

const users = testUsers("e2e-test");
const browserErrors: string[] = [];

// Вход без письма: создаём пользователя и кладём в браузер cookie сессии
// ровно такие, какие ставит сайт после перехода по ссылке.
async function signIn(context: BrowserContext) {
  const user = await users.make("client");
  const jar = new Map<string, string>();
  const ssr = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  // Пароль временного пользователя знает только helpers — проще выпустить ссылку.
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
  if (link.error) throw link.error;
  const verified = await ssr.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "magiclink" });
  if (verified.error) throw verified.error;
  await context.addCookies([...jar].map(([name, value]) => ({ name, value, domain: "localhost", path: "/", sameSite: "Lax" as const })));
  return user;
}

test.beforeAll(async () => {
  await users.cleanupStale();
});

test.afterAll(async () => {
  await users.cleanup();
});

test("клиент создаёт заказ с фото и видит цену и реквизиты", async ({ page, context }) => {
  // Next.js 16 хранит скрытые копии открытых ранее страниц (для мгновенного
  // «назад»), поэтому ищем только в видимом <main> текущей страницы.
  const main = () => page.getByRole("main");
  page.on("console", (m) => {
    if (m.type() === "error") browserErrors.push(m.text());
  });
  page.on("pageerror", (e) => browserErrors.push(e.message));

  const user = await signIn(context);

  // Начало
  await page.goto("/");
  await page.getByRole("link", { name: "Создать ролик" }).first().click();
  await expect(page).toHaveURL(/\/orders\/new$/);
  await main().getByRole("button", { name: "Начать" }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]+\/step\/1$/);
  const orderId = page.url().match(/orders\/([0-9a-f-]+)\//)![1];

  // 1. Повод: без выбора — ошибка, затем выбор
  await main().getByRole("button", { name: "Далее" }).click();
  await expect(main().getByText("Выберите вариант")).toBeVisible();
  await main().getByText("Годовщина").click();
  await main().getByRole("button", { name: "Далее" }).click();

  // 2. История: слишком коротко — ошибка
  await expect(page).toHaveURL(/step\/2$/);
  await main().getByLabel("Расскажите свободно").fill("Коротко.");
  await main().getByRole("button", { name: "Далее" }).click();
  await expect(main().getByText("Расскажите чуть подробнее")).toBeVisible();
  await main().getByLabel("Как вы познакомились?").fill("На катке Медеу в Алматы, она учила меня кататься, а я всё время падал.");
  await main().getByLabel("Расскажите свободно").fill("Через три года я сделал ей предложение там же, на льду, под снегопадом.");
  await main().getByRole("button", { name: "Далее" }).click();

  // 3. Герои: без героя дальше нельзя; два героя без фото — ошибка называет обоих;
  // одному 2 фото, другому 1 (минимум) — можно дальше.
  await expect(page).toHaveURL(/step\/3$/);
  await main().getByRole("button", { name: "Далее" }).click();
  await expect(main().getByText("Добавьте хотя бы одного героя")).toBeVisible();
  for (const [name, age, role] of [["Асель", "29", "partner"], ["Болат", "31", "me"]]) {
    await main().getByLabel("Имя").fill(name);
    await main().getByLabel("Возраст").fill(age);
    await main().getByLabel("Кто это").selectOption(role);
    await main().getByRole("button", { name: "Добавить героя" }).click();
    await expect(main().getByTestId("hero-card").filter({ hasText: name })).toBeVisible();
  }
  const asel = main().getByTestId("hero-card").filter({ hasText: "Асель" });
  const bolat = main().getByTestId("hero-card").filter({ hasText: "Болат" });
  await expect(asel.getByTestId("photo-count")).toHaveText("Фото пока нет — добавьте хотя бы одно");
  await main().getByRole("button", { name: "Далее" }).click();
  await expect(main().getByText("Добавьте хотя бы одно фото каждому из героев: Асель, Болат")).toBeVisible();

  await asel.getByTestId("photo-input").setInputFiles([
    { name: "asel-1.png", mimeType: "image/png", buffer: png },
    { name: "asel-2.png", mimeType: "image/png", buffer: png },
  ]);
  await expect(asel.getByTestId("photo-count")).toHaveText("2 фото — отлично. Можно добавить ещё 3");
  await expect(asel.locator("img")).toHaveCount(2);
  await main().getByRole("button", { name: "Далее" }).click();
  await expect(main().getByText("Добавьте хотя бы одно фото героя: Болат")).toBeVisible();

  await bolat.getByTestId("photo-input").setInputFiles([{ name: "bolat-1.png", mimeType: "image/png", buffer: png }]);
  await expect(bolat.getByTestId("photo-count")).toContainText("с 2–3 фото герой получится похожее");
  await main().getByRole("button", { name: "Далее" }).click();

  // 4. Стиль
  await expect(page).toHaveURL(/step\/4$/);
  await main().getByText("Pixar-3D анимация").click();
  await main().getByRole("button", { name: "Далее" }).click();

  // 5. Длина — с ценой
  await expect(page).toHaveURL(/step\/5$/);
  await expect(main().getByText(/45\s000 ₸/)).toBeVisible();
  await main().getByText("60 секунд · 6 сцен").click();
  await main().getByRole("button", { name: "Далее" }).click();

  // 6. Озвучка и текст
  await expect(page).toHaveURL(/step\/6$/);
  await main().getByText("На русском").click();
  await main().getByText("Да", { exact: true }).click();
  await main().getByRole("button", { name: "Далее" }).click();

  // 7. Контакты: email из входа
  await expect(page).toHaveURL(/step\/7$/);
  await expect(main()).toContainText(user.email);
  await main().getByText("Telegram", { exact: true }).click();
  await main().getByLabel("Ник в Telegram или номер телефона").fill("@asel_test");
  await main().getByRole("button", { name: "Далее" }).click();

  // 8. Согласие обязательно
  await expect(page).toHaveURL(/step\/8$/);
  await main().getByRole("button", { name: "К итогу" }).click();
  await expect(main().getByText("Заполните это поле")).toBeVisible();
  await main().getByRole("checkbox").first().check();
  await main().getByRole("button", { name: "К итогу" }).click();

  // Итог
  await expect(page).toHaveURL(/review$/);
  await expect(main().getByText(/Стоимость: 45\s000 ₸/)).toBeVisible();
  await expect(main()).toContainText("Асель");
  await expect(main()).toContainText("Болат");
  await main().getByRole("button", { name: "Оформить заказ" }).click();

  // Страница заказа
  await expect(page).toHaveURL(new RegExp(`/orders/${orderId}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Заказ KADR-\d+/);
  await expect(main().getByTestId("order-status")).toHaveText("Ждёт оплаты");
  await expect(main().getByTestId("order-amount")).toHaveText(/45\s000 ₸/);
  await expect(main().getByTestId("kaspi-pending")).toContainText("Реквизиты пришлёт администратор");
  await expect(main().getByText("5–7 рабочих дней", { exact: false })).toBeVisible();

  // В базе: статус, цена, 3 фото
  const { data: order } = await admin.from("orders").select("status, price_kzt, contact_email").eq("id", orderId).single();
  expect(order).toEqual({ status: "awaiting_payment", price_kzt: 45000, contact_email: user.email });
  const { count } = await admin.from("hero_photos").select("id", { count: "exact", head: true }).eq("order_id", orderId);
  expect(count).toBe(3);

  // Оформленный заказ больше не редактируется: шаг мастера уводит на страницу заказа
  await page.goto(`/orders/${orderId}/step/1`);
  await expect(page).toHaveURL(new RegExp(`/orders/${orderId}$`));

  expect(browserErrors, "ошибки в консоли браузера").toEqual([]);
});

test("лог сервера без ошибок", async () => {
  await new Promise((r) => setTimeout(r, 1500));
  const log = readFileSync(".e2e-server.log", "utf8");
  const errors = log.split("\n").filter((l) => /\bError\b|⨯/.test(l));
  expect(errors, log).toEqual([]);
});


