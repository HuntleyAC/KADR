/**
 * Главный путь клиента в настоящем браузере:
 * (сервер с ORDERS_OPEN=true — см. playwright.config.ts)
 * главная → «Оформить заказ» → без входа (Turnstile с тестовыми ключами Cloudflare
 * + анонимная сессия) → 8 шагов мастера → 2 героя с фото → контакты → итог →
 * оформление → реквизиты Kaspi и личная ссылка → ссылка открывается на «другом устройстве».
 * Падает и на ошибках в консоли браузера, и на ошибках в логе next dev.
 * Запуск: npm run test:e2e
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";

import { readFileSync } from "node:fs";
import { admin, cleanupUsers, png, testUsers } from "../tests/helpers";
import { ipHash } from "../src/lib/security/ip-hash";
import { parseAdminEmails } from "../src/lib/auth/admin-emails";

const users = testUsers("e2e-test");
const MOCK_CLAUDE = "http://localhost:3299";
const MOCK_HF = "http://localhost:3298";
const browserErrors: string[] = [];

// Сессия НАСТОЯЩЕГО админа из ADMIN_EMAILS (как в smoke-тесте): письмо не уходит,
// в конце закрывается только эта сессия.
const adminSignOuts: Array<() => Promise<unknown>> = [];
async function signInAdmin(browser: Browser): Promise<Page> {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const emails = parseAdminEmails(process.env.ADMIN_EMAILS);
  const user = data.users.find((u) => u.email && emails.includes(u.email.toLowerCase()) && u.email_confirmed_at);
  if (!user?.email) throw new Error("Нет подтверждённого пользователя из ADMIN_EMAILS — войдите на сайт с этим адресом.");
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
  adminSignOuts.push(() => ssr.auth.signOut({ scope: "local" }));
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL, locale: "ru-RU" });
  await context.addCookies([...jar].map(([name, value]) => ({ name, value, domain: "localhost", path: "/", sameSite: "Lax" as const })));
  return context.newPage();
}

test.afterAll(async () => {
  for (const signOut of adminSignOuts) await signOut();
});

// Анонимные клиенты, созданные в браузере, — удаляются в конце.
const anonymousIds: string[] = [];

test.beforeAll(async () => {
  await users.cleanupStale();
  // Лимиты с IP: локальные прогоны не должны упираться в попытки прошлых прогонов.
  const local = ["::1", "127.0.0.1", "::ffff:127.0.0.1", "unknown"].map(ipHash);
  await admin.from("rate_limit_hits").delete().in("ip_hash", local);
});

test.afterAll(async () => {
  await cleanupUsers(anonymousIds);
});

// Временный стиль заказа: проверка снимка промпта меняет его шаблон, не трогая настоящие Справочники.
let tempStyleId: string | null = null;

test.afterAll(async () => {
  await users.cleanup();
  if (tempStyleId) await admin.from("styles").delete().eq("id", tempStyleId);
});

test("клиент создаёт заказ с фото, админ отмечает оплату и меняет статус", async ({ page, browser }) => {
  // Весь путь от мастера до генераций и отмены — длинный сценарий.
  test.setTimeout(300_000);
  // Next.js 16 хранит скрытые копии открытых ранее страниц (для мгновенного
  // «назад»), поэтому ищем только в видимом <main> текущей страницы.
  const main = () => page.getByRole("main");
  page.on("console", (m) => {
    if (m.type() === "error") browserErrors.push(m.text());
  });
  page.on("pageerror", (e) => browserErrors.push(e.message));

  // Начало: без входа — «Оформить заказ» сразу ведёт в первый шаг мастера.
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Войти" })).toBeVisible();
  await main().getByTestId("hero-order").click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]+\/step\/1$/, { timeout: 30_000 });
  await expect(page).not.toHaveURL(/login/);
  const orderId = page.url().match(/orders\/([0-9a-f-]+)\//)![1];
  const { data: owner } = await admin.from("orders").select("user_id").eq("id", orderId).single();
  const user = { id: owner!.user_id };
  anonymousIds.push(user.id);
  const { data: authUser } = await admin.auth.admin.getUserById(user.id);
  expect(authUser.user?.is_anonymous).toBe(true);
  // В шапке — «Мои заказы» и «Войти» (вход по email необязателен).
  await expect(page.getByRole("link", { name: "Мои заказы" })).toBeVisible();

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
  // Первый активный стиль из базы (названия админ меняет в Справочниках).
  const { data: firstStyle } = await admin.from("styles").select("name").eq("is_active", true).order("sort").limit(1).single();
  await main().getByText(firstStyle!.name, { exact: true }).first().click();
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

  // 7. Контакты: имя + телефон или Telegram (хотя бы одно), email — по желанию
  await expect(page).toHaveURL(/step\/7$/);
  await main().getByRole("button", { name: "Далее" }).click();
  await expect(main().getByText("Заполните это поле")).toBeVisible();
  await expect(main().getByRole("alert").filter({ hasText: "Укажите телефон или Telegram — хотя бы что-то одно" })).toBeVisible();
  await main().getByLabel("Ваше имя").fill("Ерлан");
  await main().getByLabel("Телефон").fill("+7 701 12");
  await main().getByRole("button", { name: "Далее" }).click();
  await expect(main().getByText("Номер в формате +7XXXXXXXXXX")).toBeVisible();
  await main().getByLabel("Телефон").fill("");
  await main().getByLabel("Telegram").fill("erlan_e2e");
  await main().getByLabel("Email (необязательно)").fill("erlan-e2e@example.com");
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
  // Реквизиты — из справочника: если заполнены, клиент видит их, иначе — «пришлёт администратор».
  const { data: kaspiRow } = await admin.from("settings").select("value").eq("key", "kaspi").single();
  const kaspi = (kaspiRow?.value ?? {}) as { recipient?: string; phone?: string };
  if (kaspi.recipient?.trim() && kaspi.phone?.trim()) {
    await expect(main().getByTestId("kaspi-details")).toContainText(kaspi.recipient.trim());
    await expect(main().getByTestId("kaspi-details")).toContainText(kaspi.phone.trim());
    await expect(main().getByTestId("kaspi-pending")).toHaveCount(0);
  } else {
    await expect(main().getByTestId("kaspi-pending")).toContainText("Реквизиты пришлёт администратор");
  }
  await expect(main().getByText("5–7 рабочих дней", { exact: false })).toBeVisible();

  // В базе: статус, цена, 3 фото
  const { data: order } = await admin
    .from("orders")
    .select("status, price_kzt, contact_email, contact_name, contact_phone, contact_telegram, access_token")
    .eq("id", orderId)
    .single();
  expect(order).toMatchObject({
    status: "awaiting_payment",
    price_kzt: 45000,
    contact_email: "erlan-e2e@example.com",
    contact_name: "Ерлан",
    contact_phone: null,
    contact_telegram: "@erlan_e2e",
  });

  // Личная ссылка: показана с подсказкой «Сохраните ссылку» и открывается
  // на «другом устройстве» (новый браузер без cookie) — без входа.
  const link = main().getByTestId("order-link");
  await expect(link).toContainText("Сохраните ссылку");
  const sharedUrl = await link.getByTestId("order-link-url").inputValue();
  expect(sharedUrl).toMatch(new RegExp(`/o/${order!.access_token}$`));
  const otherDevice = await browser.newContext({ locale: "ru-RU" });
  const shared = await otherDevice.newPage();
  await shared.goto(sharedUrl);
  await expect(shared.getByRole("main").getByRole("heading", { level: 1 })).toHaveText(/Заказ KADR-\d+/);
  await expect(shared.getByRole("main").getByTestId("order-status")).toHaveText("Ждёт оплаты");
  await expect(shared.getByRole("main").getByTestId("order-amount")).toHaveText(/45\s000 ₸/);
  await expect(shared.getByRole("main")).not.toContainText("Болат");
  await otherDevice.close();
  const { count } = await admin.from("hero_photos").select("id", { count: "exact", head: true }).eq("order_id", orderId);
  expect(count).toBe(3);

  // Оформленный заказ больше не редактируется: шаг мастера уводит на страницу заказа
  await page.goto(`/orders/${orderId}/step/1`);
  await expect(page).toHaveURL(new RegExp(`/orders/${orderId}$`));

  // Админ: отмечает оплату, переводит в работу; клиент видит новый статус.
  const adminPage = await signInAdmin(browser);
  adminPage.on("console", (m) => {
    if (m.type() === "error") browserErrors.push(`[админ] ${m.text()}`);
  });
  adminPage.on("pageerror", (e) => browserErrors.push(`[админ] ${e.message}`));
  const adminMain = () => adminPage.getByRole("main");

  const { data: numbered } = await admin.from("orders").select("number").eq("id", orderId).single();
  await adminPage.goto("/admin");
  await adminMain().getByRole("link", { name: `KADR-${numbered!.number}`, exact: true }).click();
  await expect(adminPage).toHaveURL(new RegExp(`/admin/orders/${orderId}$`));
  const status = adminMain().getByTestId("admin-order-status");
  await expect(status).toHaveText("Ждёт оплаты");
  await expect(adminMain()).toContainText("Асель");
  await expect(adminMain()).toContainText("Ерлан · @erlan_e2e");
  await expect(adminMain()).toContainText("erlan-e2e@example.com");

  const payForm = adminMain().getByTestId("pay-form");
  await expect(payForm.getByLabel("Сумма, ₸")).toHaveValue("45000");
  await payForm.getByLabel("Комментарий (необязательно)").fill("e2e: перевод получен");
  await payForm.getByRole("button", { name: "Оплата получена" }).click();
  await expect(status).toHaveText("Оплачен");
  await expect(adminMain().getByTestId("payments")).toContainText(/45\s000 ₸/);
  await expect(adminMain().getByTestId("events")).toContainText("e2e: перевод получен");
  // В журнале автор — по аккаунту: оформил клиент, оплату отметил админ.
  const eventRows = adminMain().getByTestId("events").locator("li");
  await expect(eventRows.nth(0)).toContainText("· клиент");
  await expect(eventRows.nth(1)).toContainText("· админ");
  // В блоке смены статуса нет поля ввода — его не спутать с чатом.
  await expect(adminMain().getByTestId("advance-form").getByRole("textbox")).toHaveCount(0);

  await adminMain().getByRole("button", { name: "Перевести в «Пишем сценарий»" }).click();
  await expect(status).toHaveText("Пишем сценарий");

  // Стиль заказа — временный (скрытый от клиентов): его шаблон поменяем ниже.
  const { data: tempStyle, error: styleError } = await admin
    .from("styles")
    .insert({ name: "e2e-стиль", prompt_template: "Шаблон стиля A", is_active: false, sort: 999 })
    .select("id")
    .single();
  if (styleError) throw styleError;
  tempStyleId = tempStyle.id;
  await admin.from("orders").update({ style_id: tempStyleId }).eq("id", orderId);
  await adminPage.reload();
  await expect(adminMain().getByTestId("prompt-snapshot")).toContainText("Снимка пока нет");

  // Чат с Claude (заглушка e2e/mock-anthropic.mjs): ответ печатается, сцены появляются в редакторе.
  await fetch(`${MOCK_CLAUDE}/__reset`, { method: "POST" });
  const chat = adminMain().getByTestId("chat");
  const chatBox = chat.getByRole("textbox", { name: "Сообщение для Claude…" });
  // Отправить и дождаться конца ответа: «висящее» сообщение исчезло, поле снова доступно.
  // stored — сообщение сохранено и пришло из базы (не так при остановке по лимиту).
  const send = async (message: string, stored = true) => {
    await chatBox.fill(message);
    await chat.getByRole("button", { name: "Отправить" }).click();
    await expect(chat.getByTestId("chat-pending")).toHaveCount(0, { timeout: 60_000 });
    await expect(chatBox).toBeEnabled();
    if (stored) await expect(chat.getByTestId("chat-user").filter({ hasText: message })).toBeVisible();
  };
  await expect(chat).toContainText("Переписки пока нет");
  await send("Предложи сценарий");
  await expect(chat.getByTestId("chat-claude").filter({ hasText: "Предлагаю сценарий из 6 сцен." })).toBeVisible();
  await expect(chat.getByTestId("chat-claude").filter({ hasText: "Сцены записаны." })).toBeVisible();
  await expect(chat.getByTestId("chat-user")).toHaveText(/Предложи сценарий/);
  // Markdown в ответе Claude: жирный и список, без звёздочек.
  const firstAnswer = chat.getByTestId("chat-claude").filter({ hasText: "Предлагаю сценарий из 6 сцен." });
  await expect(firstAnswer.locator("strong")).toHaveText("сценарий");
  await expect(firstAnswer.locator("li")).toHaveCount(2);
  await expect(firstAnswer).not.toContainText("**");
  const scene = (n: number) => adminMain().getByTestId(`scene-${n}`);
  await expect(scene(1).getByLabel("Описание")).toHaveValue("Сцена 1: Асель в кадре");
  await expect(scene(1).getByLabel("Текст озвучки")).toHaveValue("Это история о любви.");
  await expect(scene(6).getByTestId("scene-source")).toHaveText("изменил Claude");
  await expect(scene(1).getByRole("checkbox", { name: "Асель" })).toBeChecked();
  await expect(scene(1).getByRole("checkbox", { name: "Болат" })).not.toBeChecked();
  await expect(adminMain().getByTestId("cost-claude")).not.toHaveText("$0.00");

  // Ручная правка сцены — Claude получит её со следующим сообщением.
  await scene(2).getByLabel("Описание").fill("Предложение на льду под снегопадом");
  await scene(2).getByRole("checkbox", { name: "Болат" }).check();
  await scene(2).getByRole("button", { name: "Сохранить" }).click();
  await expect(scene(2).getByTestId("scene-source")).toHaveText("изменено вручную");
  await send("Учти мою правку во второй сцене");
  const sent = (await (await fetch(`${MOCK_CLAUDE}/__requests`)).json()) as Array<{
    cache_control?: unknown;
    system: { cache_control?: unknown }[];
    messages: { role: string; content: { type: string; text?: string; cache_control?: unknown }[] }[];
  }>;
  // Запрос, в котором ушло сообщение админа (после него заглушка снова вызывает инструмент).
  const lastRequest = sent.find((r) =>
    r.messages.at(-1)!.content.some((b) => b.text === "Учти мою правку во второй сцене"),
  )!;
  expect(lastRequest).toBeDefined();
  const lastUser = lastRequest.messages.at(-1)!.content.map((b) => b.text ?? "");
  expect(lastUser[0]).toContain("Сцена 2 (герои: Асель, Болат)");
  expect(lastUser[0]).toContain("Предложение на льду под снегопадом");
  expect(lastUser.at(-1)).toBe("Учти мою правку во второй сцене");
  // Метки кэша на месте: системный промпт, данные заказа с фото, авто-метка на хвосте.
  expect(lastRequest.cache_control).toEqual({ type: "ephemeral" });
  expect(lastRequest.system.at(-1)!.cache_control).toEqual({ type: "ephemeral" });
  expect(lastRequest.messages[0].content.at(-1)).toMatchObject({ type: "image", cache_control: { type: "ephemeral" } });
  // Блок рассуждений из прошлого ответа ушёл обратно с подписью.
  expect(JSON.stringify(lastRequest.messages)).toContain("mock-signature-1");

  // Лимит ролика 60 с — $18: дорогой ответ ($20) → чат остановлен → «Продолжить сверх лимита» (+$18).
  await send("[дорого]");
  await expect(adminMain().getByTestId("raise-limit")).toBeVisible();
  await send("Ещё одно сообщение", false);
  await expect(chat.getByRole("alert")).toContainText("Достигнут лимит расходов");
  adminPage.once("dialog", (d) => void d.accept());
  await adminMain().getByTestId("raise-limit").getByRole("button", { name: /Продолжить сверх лимита/ }).click();
  await expect(adminMain().getByTestId("cost-limit")).toHaveText("$36.00");
  await expect(adminMain().getByTestId("events")).toContainText("Продолжить сверх лимита");
  await send("Продолжим");
  await expect(chat.getByTestId("chat-user").filter({ hasText: "Продолжим" })).toBeVisible();
  await expect(chat.getByRole("alert")).toHaveCount(0);

  // Снимок промпта: правка Справочников не меняет промпт начатого чата.
  type MockRequest = { system: { text: string }[]; messages: { role: string; content: { type: string; text?: string }[] }[] };
  const mockRequests = async () => (await (await fetch(`${MOCK_CLAUDE}/__requests`)).json()) as MockRequest[];
  const systemText = (r: MockRequest) => r.system.map((b) => b.text).join("\n");
  const promptBox = adminMain().getByTestId("prompt-snapshot");
  await expect(promptBox).toContainText("Снимок совпадает с текущими Справочниками");
  await admin.from("styles").update({ prompt_template: "Шаблон стиля B" }).eq("id", tempStyleId);
  await fetch(`${MOCK_CLAUDE}/__reset`, { method: "POST" });
  await send("Проверка снимка");
  await expect(chat.getByRole("alert")).toHaveCount(0);
  let afterChange = await mockRequests();
  expect(afterChange.length).toBeGreaterThan(0);
  expect(afterChange.every((r) => systemText(r).includes("Шаблон стиля A") && !systemText(r).includes("Шаблон стиля B"))).toBe(true);

  // «Обновить промпт до текущего»: новый шаблон, старые рассуждения убраны — без 400.
  await adminPage.reload();
  await expect(promptBox).toContainText("Справочники изменились");
  adminPage.once("dialog", (d) => void d.accept());
  await adminMain().getByTestId("refresh-prompt").getByRole("button", { name: "Обновить промпт до текущего" }).click();
  await expect(promptBox).toContainText("Снимок совпадает с текущими Справочниками");
  await expect(adminMain().getByTestId("events")).toContainText("Промпт обновлён до текущего");
  await fetch(`${MOCK_CLAUDE}/__reset`, { method: "POST" });
  await send("После обновления промпта");
  await expect(chat.getByRole("alert")).toHaveCount(0);
  await send("И ещё одно сообщение");
  await expect(chat.getByRole("alert")).toHaveCount(0);
  await expect(chat.getByTestId("chat-claude").filter({ hasText: "Сцены записаны." }).last()).toBeVisible();
  afterChange = await mockRequests();
  expect(afterChange.every((r) => systemText(r).includes("Шаблон стиля B"))).toBe(true);
  // В первом запросе после обновления нет ни одного рассуждения со старой подписью.
  const firstAfter = afterChange[0];
  expect(firstAfter.messages.flatMap((m) => m.content).filter((b) => b.type === "thinking")).toEqual([]);

  // Генерации (заглушка e2e/mock-higgsfield.mjs): Claude предлагает → админ запускает →
  // кадр выбран → видео из него → файлы в Storage, стоимость в расходах.
  await fetch(`${MOCK_HF}/__reset`, { method: "POST" });
  const gens = adminMain().getByTestId("generations");
  const scene1 = gens.getByTestId("generations-scene-1");
  await send("[кадр]");
  await expect(chat.getByTestId("chat-claude").filter({ hasText: "Предложение ждёт вашей кнопки" }).last()).toBeVisible();
  let proposal = gens.getByTestId("generation-proposal");
  await expect(proposal).toContainText("Сцена 1: кадр, 2 вар.");
  // Деньги не тратятся до кнопки: у Higgsfield ничего не запущено.
  expect((await (await fetch(`${MOCK_HF}/__state`)).json()).submits).toEqual([]);
  await expect(proposal.getByTestId("proposal-estimate")).toHaveText(/^Оценка \$0\.\d\d$/);
  await proposal.getByRole("button", { name: "Сгенерировать" }).click();
  await expect(scene1.locator('[data-kind="keyframe"][data-status="completed"]')).toHaveCount(2, { timeout: 30_000 });
  await expect(gens.getByTestId("generation-proposal")).toHaveCount(0);
  await expect(adminMain().getByTestId("cost-higgsfield")).not.toHaveText("$0.00");
  await expect(scene1.locator('[data-kind="keyframe"] img')).toHaveCount(2);
  await scene1.locator('[data-kind="keyframe"]').first().getByRole("button", { name: "Выбрать" }).click();
  await expect(scene1.locator('[data-kind="keyframe"][data-selected="true"]')).toHaveCount(1);

  await send("[видео]");
  proposal = gens.getByTestId("generation-proposal");
  await expect(proposal).toContainText("Сцена 1: видео 10 с, 1 дубл.");
  await expect(proposal.getByTestId("proposal-estimate")).toHaveText("Оценка $0.96");
  await proposal.getByRole("button", { name: "Сгенерировать" }).click();
  await expect(scene1.locator('[data-kind="video"][data-status="completed"]')).toHaveCount(1, { timeout: 30_000 });
  await expect(scene1.locator('[data-kind="video"] video')).toHaveCount(1);

  const { data: genRows } = await admin.from("generations").select("kind, status, cost_usd, file_path, source_id").eq("order_id", orderId);
  expect(genRows?.map((g) => g.status).sort()).toEqual(["completed", "completed", "completed"]);
  expect(genRows?.every((g) => g.file_path && Number(g.cost_usd) > 0)).toBe(true);
  const { data: genFiles } = await admin.storage.from("generations").list(`${orderId}/1`);
  expect(genFiles?.map((f) => f.name.split(".").pop()).sort()).toEqual(["jpg", "jpg", "mp4"]);
  // Каждый webhook пришёл дважды, но файл скачан один раз; задачи у Higgsfield удалены.
  const hf = (await (await fetch(`${MOCK_HF}/__state`)).json()) as {
    submits: unknown[];
    webhooks: { status: number }[];
    downloads: Record<string, number>;
    deleted: string[];
  };
  expect(hf.submits).toHaveLength(3);
  expect(hf.webhooks.map((w) => w.status)).toEqual([200, 200, 200, 200, 200, 200]);
  expect(Object.values(hf.downloads)).toEqual([1, 1, 1]);
  expect(new Set(hf.deleted).size).toBe(3);

  await page.reload();
  await expect(main().getByTestId("order-status")).toHaveText("Пишем сценарий");
  await expect(main().getByTestId("order-note")).toContainText("Оплата получена");

  // Отмена: без причины нельзя; с причиной — «Отменён», клиент видит сообщение.
  adminPage.on("dialog", (d) => void d.accept());
  const cancelForm = adminMain().getByTestId("cancel-form");
  await cancelForm.getByRole("button", { name: "Отменить заказ" }).click();
  await expect(cancelForm.getByRole("alert")).toContainText("Причина");
  await cancelForm.getByLabel("Причина (видна только в журнале)").fill("e2e: проверка отмены");
  await cancelForm.getByRole("button", { name: "Отменить заказ" }).click();
  await expect(status).toHaveText("Отменён");
  await expect(adminMain().getByTestId("cancel-form")).toHaveCount(0);

  // Фото отменённого заказа удалены сразу: ни записей, ни файлов.
  await expect(adminMain().getByTestId("photos-state")).toHaveText("Фото героев удалены после отмены.");
  const { count: photosLeft } = await admin.from("hero_photos").select("id", { count: "exact", head: true }).eq("order_id", orderId);
  expect(photosLeft).toBe(0);
  const { data: files } = await admin.storage.from("hero-photos").list(`${user.id}/${orderId}`);
  expect(files ?? []).toEqual([]);
  // Файлы генераций тоже удалены; записи (со стоимостью) остались.
  const { data: genFilesLeft } = await admin.storage.from("generations").list(`${orderId}/1`);
  expect(genFilesLeft ?? []).toEqual([]);
  const { data: genAfter } = await admin.from("generations").select("file_path, cost_usd").eq("order_id", orderId);
  expect(genAfter?.every((g) => g.file_path === null && Number(g.cost_usd) > 0)).toBe(true);

  await page.reload();
  await expect(main().getByTestId("order-status")).toHaveText("Отменён");
  await expect(main().getByTestId("order-note")).toContainText("Заказ отменён");

  const { data: events } = await admin.from("order_events").select("to_status").eq("order_id", orderId).order("created_at");
  // «Продолжить сверх лимита» и «Обновить промпт» — записи без смены статуса (scripting → scripting).
  expect(events?.map((e) => e.to_status)).toEqual(["awaiting_payment", "paid", "scripting", "scripting", "scripting", "cancelled"]);

  // Справочники: сохранение без изменений проходит и ничего не меняет.
  await adminPage.goto("/admin/settings");
  const prices = adminMain().getByTestId("prices-form");
  await expect(prices.getByLabel("60 секунд")).toHaveValue("45000");
  await prices.getByRole("button", { name: "Сохранить" }).click();
  await expect(prices.getByRole("status")).toHaveText("Сохранено");
  // Неверное значение — понятная ошибка, в базу не попадает.
  const params = adminMain().getByTestId("params-form");
  const takes = params.getByLabel("Дублей видео на сцену");
  const takesBefore = await takes.inputValue();
  await takes.evaluate((el: HTMLInputElement) => {
    el.removeAttribute("min");
    el.value = "0";
  });
  await params.getByRole("button", { name: "Сохранить" }).click();
  await expect(params.getByRole("alert")).toContainText("Дублей видео на сцену");
  const { data: takesRow } = await admin.from("settings").select("value").eq("key", "default_video_takes").single();
  expect(String(takesRow?.value)).toBe(takesBefore);

  // Лист ожидания открывается.
  await adminPage.goto("/admin/waitlist");
  await expect(adminMain().getByTestId("waitlist-total")).toBeVisible();

  expect(browserErrors, "ошибки в консоли браузера").toEqual([]);
});

test("лог сервера без ошибок", async () => {
  await new Promise((r) => setTimeout(r, 1500));
  const log = readFileSync(".e2e-server.log", "utf8");
  const errors = log.split("\n").filter((l) => /\bError\b|⨯/.test(l));
  expect(errors, log).toEqual([]);
});


