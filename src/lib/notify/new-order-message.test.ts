import { describe, expect, it } from "vitest";
import { newOrderMessage } from "./new-order-message";

describe("newOrderMessage", () => {
  it("номер, сумма, длина, стиль, клиент и ссылка на карточку", () => {
    const text = newOrderMessage({
      id: "abc",
      number: 1081,
      priceKzt: 45000,
      durationSec: 60,
      styleName: "Pixar-3D анимация",
      contactName: "Асель",
      phone: "+77011234567",
      telegram: "@asel_k",
      origin: "https://kadr-beta.vercel.app/",
    });
    expect(text).toContain("Новый заказ KADR-1081");
    expect(text).toMatch(/45\s000 ₸ · 60 сек · Pixar-3D анимация/);
    expect(text).toContain("Клиент: Асель · +77011234567 · @asel_k");
    expect(text).toContain("https://kadr-beta.vercel.app/admin/orders/abc");
  });

  it("только телефон или только Telegram", () => {
    expect(newOrderMessage({ id: "x", number: 1, priceKzt: null, durationSec: null, styleName: null, contactName: "Болат", phone: "+77001112233", origin: "" }))
      .toContain("Клиент: Болат · +77001112233");
    expect(newOrderMessage({ id: "x", number: 1, priceKzt: null, durationSec: null, styleName: null, contactName: "Болат", telegram: "@bolat", origin: "" }))
      .toContain("Клиент: Болат · @bolat");
  });

  it("старый заказ — контакт из прежнего поля", () => {
    const text = newOrderMessage({ id: "x", number: 1, priceKzt: null, durationSec: null, styleName: null, legacyContact: "@old", origin: "" });
    expect(text).toContain("Клиент: @old");
  });

  it("пропускает пустые поля", () => {
    const text = newOrderMessage({ id: "x", number: 1, priceKzt: null, durationSec: null, styleName: null, origin: "http://localhost:3000" });
    expect(text.split("\n")).toHaveLength(3);
  });
});
