import { describe, expect, it } from "vitest";

import { readRuntimeConfig } from "./runtimeConfig.js";

describe("runtime configuration", () => {
  it("uses safe defaults for the shared agent runtime", () => {
    expect(readRuntimeConfig({})).toMatchObject({
      PORT: 3000,
      AI_AGENT_DEMO_MODE: false,
      AI_PROVIDER: "openrouter",
      CALENDAR_SYNC_WINDOW_DAYS: 30,
    });
  });

  it("rejects an unsafe calendar import window", () => {
    expect(() => readRuntimeConfig({ CALENDAR_SYNC_WINDOW_DAYS: "0" })).toThrow();
  });
});
