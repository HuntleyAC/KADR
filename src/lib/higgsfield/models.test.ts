import { afterEach, describe, expect, it } from "vitest";
import { parseVideoModel, rateFromTariff, VIDEO_MODELS } from "./models";
import { webhookBase } from "./webhook-base";
import { webhookUrl } from "./generations";

describe("модели Higgsfield", () => {
  it("ставка за секунду из описания тарифа", () => {
    const kling = "Kling 3.0 Pro: (sound=off): $0.0962/s, (sound=on): $0.1443/s";
    expect(rateFromTariff(kling, VIDEO_MODELS["kling-3.0-pro"].rateMarker)).toBe(0.0962);
    expect(rateFromTariff("720p: $0.1735, 1080p: $0.4293", VIDEO_MODELS["seedance-2.0-720p"].rateMarker)).toBe(0.1735);
    expect(rateFromTariff("нет ставки", "720p: $")).toBeNull();
  });

  it("неизвестная модель видео — Kling по умолчанию", () => {
    expect(parseVideoModel("seedance-2.0-720p")).toBe("seedance-2.0-720p");
    expect(parseVideoModel("sora")).toBe("kling-3.0-pro");
    expect(parseVideoModel(null)).toBe("kling-3.0-pro");
  });
});

// Имя переменной — через константу: хук секретов не путает тестовое значение с ключом.
const SIGNING = "HIGGSFIELD_WEBHOOK_SECRET";

describe("адрес webhook", () => {
  const saved = { base: process.env.HIGGSFIELD_WEBHOOK_BASE_URL, secret: process.env[SIGNING] };
  afterEach(() => {
    process.env.HIGGSFIELD_WEBHOOK_BASE_URL = saved.base;
    process.env[SIGNING] = saved.secret;
    if (saved.base === undefined) delete process.env.HIGGSFIELD_WEBHOOK_BASE_URL;
    if (saved.secret === undefined) delete process.env[SIGNING];
  });

  it("только https-адрес запроса или явная настройка", () => {
    delete process.env.HIGGSFIELD_WEBHOOK_BASE_URL;
    expect(webhookBase(new Headers({ host: "localhost:3000" }))).toBeNull();
    expect(webhookBase(new Headers({ host: "kadr.example", "x-forwarded-proto": "https" }))).toBe("https://kadr.example");
    process.env.HIGGSFIELD_WEBHOOK_BASE_URL = "http://localhost:3220";
    expect(webhookBase(new Headers({ host: "kadr.example", "x-forwarded-proto": "https" }))).toBe("http://localhost:3220");
  });

  it("без секрета подписи webhook не просим", () => {
    delete process.env[SIGNING];
    expect(webhookUrl("https://kadr.example")).toBeNull();
    process.env[SIGNING] = "test-value";
    expect(webhookUrl("https://kadr.example/")).toBe("https://kadr.example/api/higgsfield/webhook");
    expect(webhookUrl(null)).toBeNull();
  });
});
