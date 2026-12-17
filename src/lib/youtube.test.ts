import { describe, expect, it } from "vitest";
import { youtubeId } from "./youtube";

describe("youtubeId", () => {
  it("accepts an 11-char id and rejects the rest", () => {
    expect(youtubeId(" dQw4w9WgXcQ ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("")).toBeNull();
    expect(youtubeId(undefined)).toBeNull();
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ")).toBeNull();
  });
});
