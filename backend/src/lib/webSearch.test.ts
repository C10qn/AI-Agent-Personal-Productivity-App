import { describe, expect, it } from "vitest";

import { isWebSearchRequest } from "./webSearch.js";

describe("web-search request detection", () => {
  it("recognizes a request for current news on a supported topic", () => {
    expect(isWebSearchRequest("Give me the latest AI news")).toBe(true);
    expect(isWebSearchRequest("What is trending in politics today?")).toBe(true);
    expect(isWebSearchRequest("whats new on AI today")).toBe(true);
    expect(isWebSearchRequest("what news about Malaysia today")).toBe(true);
    expect(isWebSearchRequest("whats trending on GitHub today")).toBe(true);
  });

  it("leaves planning requests with the normal productivity agent", () => {
    expect(isWebSearchRequest("Remind me to take my medicine tomorrow at 5 PM")).toBe(false);
    expect(isWebSearchRequest("I need to pay rent for two years")).toBe(false);
  });
});
