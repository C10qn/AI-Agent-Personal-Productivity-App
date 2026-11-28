import { describe, expect, it } from "vitest";

import { calendarSyncPolicy } from "./calendarSyncPolicy.js";

describe("calendar sync policy", () => {
  it("keeps the agreed 30-day default and excludes sensitive device-calendar fields", () => {
    const policy = calendarSyncPolicy({ NODE_ENV: "test", PORT: 3000, AI_AGENT_DEMO_MODE: false, AI_PROVIDER: "openrouter", CALENDAR_SYNC_WINDOW_DAYS: 30 });
    expect(policy.importWindowDays).toBe(30);
    expect(policy.importedEventsAreReadOnly).toBe(true);
    expect(policy.excludedFields).toContain("attendees");
  });
});
