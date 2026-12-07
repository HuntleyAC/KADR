import { describe, expect, it } from "vitest";
import { paramsSchema, pricesSchema, readSettings } from "./settings";

describe("настройки админки", () => {
  it("читает значения из базы и подставляет умолчания", () => {
    const s = readSettings([
      { key: "kaspi", value: { recipient: "ИП Тест", phone: "+7 700 000 00 00", note: "" } },
      { key: "usd_kzt_rate", value: null },
      { key: "turnaround_text", value: "5–7 рабочих дней" },
      { key: "default_video_takes", value: 3 },
    ]);
    expect(s.kaspi.recipient).toBe("ИП Тест");
    expect(s.usd_kzt_rate).toBeNull();
    expect(s.default_video_takes).toBe(3);
    expect(s.default_keyframe_variants).toBe(4);
    expect([s.order_spend_limit_usd_30, s.order_spend_limit_usd_60, s.order_spend_limit_usd_120]).toEqual([10, 18, 35]);
    expect(s.higgsfield_video_model).toBe("kling-3.0-pro");
    expect(readSettings([{ key: "higgsfield_video_model", value: "seedance-2.0-720p" }]).higgsfield_video_model).toBe("seedance-2.0-720p");
    expect(readSettings([{ key: "higgsfield_video_model", value: "unknown" }]).higgsfield_video_model).toBe("kling-3.0-pro");
  });

  it("пустой курс — null, отрицательный лимит и дробные дубли — ошибка", () => {
    const base = {
      usd_kzt_rate: "",
      default_keyframe_variants: "2",
      default_video_takes: "2",
      order_spend_limit_usd_30: "10",
      order_spend_limit_usd_60: "18",
      order_spend_limit_usd_120: "35",
      turnaround_text: "5–7 рабочих дней",
      photo_retention_days: "30",
    };
    const ok = paramsSchema.safeParse(base);
    expect(ok.success && ok.data.usd_kzt_rate).toBeNull();
    expect(paramsSchema.safeParse({ ...base, usd_kzt_rate: "495.5" }).data?.usd_kzt_rate).toBe(495.5);
    expect(paramsSchema.safeParse({ ...base, order_spend_limit_usd_60: "-1" }).success).toBe(false);
    expect(paramsSchema.safeParse({ ...base, default_video_takes: "1.5" }).success).toBe(false);
    expect(ok.success && ok.data.higgsfield_video_model).toBe("kling-3.0-pro");
    expect(paramsSchema.safeParse({ ...base, higgsfield_video_model: "seedance-2.0-720p" }).data?.higgsfield_video_model).toBe("seedance-2.0-720p");
    expect(paramsSchema.safeParse({ ...base, higgsfield_video_model: "sora" }).success).toBe(false);
  });

  it("цены — целые неотрицательные", () => {
    expect(pricesSchema.safeParse({ price_30: "22500", price_60: "45000", price_120: "90000" }).success).toBe(true);
    expect(pricesSchema.safeParse({ price_30: "-5", price_60: "45000", price_120: "90000" }).success).toBe(false);
    expect(pricesSchema.safeParse({ price_30: "abc", price_60: "45000", price_120: "90000" }).success).toBe(false);
  });
});
