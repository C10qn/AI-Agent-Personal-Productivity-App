import { describe, expect, it } from "vitest";

import { malaysiaTodayWindow } from "./dashboard.js";

describe("Malaysia dashboard day window", () => {
  it("uses the Malaysia calendar day even when UTC is on the previous date", () => {
    expect(malaysiaTodayWindow(new Date("2026-10-03T16:30:00.000Z"))).toEqual({
      start: "2026-10-03T16:00:00.000Z",
      end: "2026-10-04T16:00:00.000Z",
    });
  });
});
