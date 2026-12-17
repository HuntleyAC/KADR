import { afterEach, describe, expect, it, vi } from "vitest";
import { listPosts, getPost } from "./news";

afterEach(() => vi.unstubAllEnvs());

describe("news posts", () => {
  it("has 7 posts in each language with the same slugs", () => {
    vi.stubEnv("NODE_ENV", "development");
    const ru = listPosts("ru").map((p) => p.slug).sort();
    const en = listPosts("en").map((p) => p.slug).sort();
    expect(ru).toHaveLength(7);
    expect(en).toEqual(ru);
  });

  it("hides drafts in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const drafts = listPosts("ru").filter((p) => p.draft);
    expect(drafts).toEqual([]);
    expect(getPost("ru", "why-kadr")).toBeNull();
  });
});
