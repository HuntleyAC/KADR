/**
 * Публичный сайт глазами посетителя (сервер «closed»): меню, переключение RU/EN,
 * лендинг из футера, UTM до кнопки заказа, лендинг партнёров → контакты, визитка.
 * Запуск: npm run test:e2e
 */
import { expect, test } from "@playwright/test";

test("меню, язык, лендинги, UTM и визитка", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const main = () => page.locator("main:visible");

  // Меню шапки ведёт в разделы.
  await page.goto("/");
  const nav = page.locator("header nav:visible");
  for (const [name, url] of [["О проекте", /\/about$/], ["О нас", /\/team$/], ["Новости", /\/news$/], ["Контакты", /\/contacts$/]] as const) {
    await nav.getByRole("link", { name }).click();
    await expect(page).toHaveURL(url);
  }

  // Переключатель языка: та же страница на английском и обратно.
  await page.getByTestId("lang-switch").first().click();
  await expect(page).toHaveURL(/\/en\/contacts$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(main().getByRole("heading", { level: 1 })).toHaveText("Contacts");
  await page.getByTestId("lang-switch").first().click();
  await expect(page).toHaveURL(/\/contacts$/);

  // Визитка: .vcf скачивается.
  const download = page.waitForEvent("download");
  await main().getByTestId("save-contact").click();
  expect((await download).suggestedFilename()).toMatch(/\.vcf$/);

  // Лендинг из футера; пришли по ссылке с UTM — метки у кнопки заказа.
  await page.goto("/?utm_source=instagram&utm_medium=bio&utm_campaign=e2e");
  await page.getByTestId("site-footer").getByRole("link", { name: "Паре" }).click();
  await expect(page).toHaveURL(/\/l\/couples$/);
  await expect(main().getByTestId("landing-title")).toContainText("Ваша история любви");
  await expect(main().getByTestId("landing-cta")).toHaveAttribute("href", "/orders/new?utm_source=instagram&utm_medium=bio&utm_campaign=e2e");
  expect((await context.cookies()).find((c) => c.name === "kadr_utm")?.value).toContain("instagram");

  // Партнёрам — кнопка на контакты (с метками), не в мастер.
  await page.goto("/en/l/partners");
  await main().getByTestId("landing-cta").click();
  await expect(page).toHaveURL(/\/en\/contacts\?.*utm_source=instagram/);

  expect(errors).toEqual([]);
});
