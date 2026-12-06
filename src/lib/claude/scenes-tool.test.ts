import { describe, expect, it } from "vitest";
import { planSceneUpdate, type SceneRow } from "./scenes-tool";

const heroes = [
  { id: "h1", name: "Асель" },
  { id: "h2", name: "Болат" },
];
const existing: SceneRow[] = [
  { number: 1, description: "Каток", prompt: "old prompt", voiceover_text: "Голос", overlay_text: "2019", hero_ids: ["h1"] },
];

describe("update_scenes", () => {
  it("новые сцены и частичная правка: непереданные поля сохраняются", () => {
    const r = planSceneUpdate(
      { scenes: [{ number: 1, prompt: "new prompt" }, { number: 2, description: "Предложение", heroes: ["асель", "Болат"] }] },
      { sceneCount: 3, heroes, existing },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rows[0]).toEqual({ ...existing[0], prompt: "new prompt" });
    expect(r.rows[1]).toMatchObject({ number: 2, description: "Предложение", prompt: "", hero_ids: ["h1", "h2"] });
    expect(r.summary).toBe("Сохранено сцен: 2 (1, 2) из 3.");
  });

  it("номер вне длины ролика и неизвестный герой — ошибка, ничего не сохраняется", () => {
    const r = planSceneUpdate(
      { scenes: [{ number: 2 }, { number: 4 }, { number: 3, heroes: ["Айгерим"] }] },
      { sceneCount: 3, heroes, existing },
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toContain("сцена 4: в этом ролике сцены с 1 по 3");
    expect(r.error).toContain("нет героев с именами Айгерим");
  });

  it("неверный формат и дубли — ошибка", () => {
    expect(planSceneUpdate({ scenes: [] }, { sceneCount: 3, heroes, existing }).ok).toBe(false);
    expect(planSceneUpdate({ scene: 1 }, { sceneCount: 3, heroes, existing }).ok).toBe(false);
    const dup = planSceneUpdate({ scenes: [{ number: 1 }, { number: 1 }] }, { sceneCount: 3, heroes, existing });
    expect(dup.ok).toBe(false);
  });
});
