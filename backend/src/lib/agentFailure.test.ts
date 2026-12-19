import { describe, expect, it } from "vitest";

import { classifyAgentFailure } from "./agentFailure.js";

describe("agent provider failures", () => {
  it("returns a retryable response when Firecrawl is unavailable", () => {
    expect(classifyAgentFailure("Firecrawl search is temporarily unavailable.")).toEqual({
      status: 503,
      message: "Web search is temporarily unavailable. Please try again.",
    });
  });

  it("distinguishes no sources from a provider outage", () => {
    expect(classifyAgentFailure("Firecrawl search returned no usable sources.")).toEqual({
      status: 422,
      message: "I couldn't find reliable current sources for that. Try a more specific search.",
    });
  });

  it("reports a Firecrawl timeout without returning a generic agent error", () => {
    expect(classifyAgentFailure("Firecrawl search timed out.")).toEqual({
      status: 504,
      message: "Web search took too long to respond. Please try again.",
    });
  });

  it("maps active OpenAI orchestration failures without exposing provider details", () => {
    expect(classifyAgentFailure("OpenAI orchestrator request timed out.")).toEqual({
      status: 504,
      message: "Agent is taking longer than usual. Check whether your requested changes were saved before trying again.",
    });
    expect(classifyAgentFailure("OpenAI orchestrator request failed with status 503.")).toEqual({
      status: 503,
      message: "Agent is temporarily unavailable. Please try again in a few minutes.",
    });
  });
});
