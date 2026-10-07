import { describe, expect, it } from "vitest";

import { inferAgentRoute, isExplicitWebSearchRequest } from "./agentRouter.js";

describe("agent routing fallback", () => {
  it("routes public current-information requests to web search", () => {
    expect(inferAgentRoute("What is the price of a MacBook Air?")).toBe("web_search");
    expect(inferAgentRoute("Find a cafe near campus")).toBe("web_search");
    expect(isExplicitWebSearchRequest("How much is MacBook Pro now?")).toBe(true);
  });

  it("keeps personal commitments in the productivity workflow", () => {
    expect(inferAgentRoute("Remind me about my doctor appointment tomorrow")).toBe("productivity");
  });
});
