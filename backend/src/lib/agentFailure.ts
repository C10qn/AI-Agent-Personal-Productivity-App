export type AgentFailureResponse = {
  status: number;
  message: string;
};

/**
 * Converts provider details into stable, actionable API responses. Provider
 * messages remain available to development logs but must not leak through the
 * client or make a web-search outage look like an invented answer.
 */
export function classifyAgentFailure(message: string): AgentFailureResponse {
  const webSearchConfiguration = [
    "OPENAI_API_KEY is not configured.",
    "FIRECRAWL_API_KEY is not configured.",
    "OPENROUTER_API_KEY is not configured.",
    "OPENROUTER_MODEL is not configured.",
  ].includes(message) || message.startsWith("WEB_SEARCH_PROVIDER must");

  if (message.includes("OpenAI web search failed with status 429.") || message.includes("Firecrawl search failed with status 429.")) {
    return { status: 503, message: "Web search is temporarily unavailable. Try again later. If it keeps happening, contact support." };
  }
  if (webSearchConfiguration) {
    return { status: 503, message: "Web search isn’t available in this app yet. Please contact support." };
  }
  if (message === "Firecrawl search returned no usable sources.") {
    return { status: 422, message: "I couldn't find reliable current sources for that. Try a more specific search." };
  }
  if (message === "Firecrawl search timed out.") {
    return { status: 504, message: "Web search took too long to respond. Please try again." };
  }
  if (message === "Firecrawl search is temporarily unavailable." || message.startsWith("Firecrawl search failed with status")) {
    return { status: 503, message: "Web search is temporarily unavailable. Please try again." };
  }
  if (message.includes("OpenAI request failed with status 429.") || message.includes("OpenAI orchestrator request failed with status 429.")) {
    return { status: 503, message: "Agent is temporarily unavailable. Try again later. If it keeps happening, contact support." };
  }
  if (message === "OpenAI orchestrator request timed out.") {
    return { status: 504, message: "Agent is taking longer than usual. Check whether your requested changes were saved before trying again." };
  }
  if (message === "OpenAI orchestrator is temporarily unavailable." || message.startsWith("OpenAI orchestrator request failed with status")) {
    return { status: 503, message: "Agent is temporarily unavailable. Please try again in a few minutes." };
  }
  if (message === "OpenAI orchestrator returned an invalid response.") {
    return { status: 502, message: "Agent couldn’t finish its reply. Check whether your requested changes were saved before trying again." };
  }
  if (message === "The agent exceeded its safe tool-call limit.") {
    return { status: 502, message: "I couldn't finish that request safely. Please try again with a simpler request." };
  }
  if (message === "OpenRouter request timed out.") {
    return { status: 504, message: "Agent is taking longer than usual. Check whether your requested changes were saved before trying again." };
  }
  if (message === "OpenRouter returned an invalid agent response.") {
    return { status: 502, message: "Agent couldn’t finish its reply. Check whether your requested changes were saved before trying again." };
  }
  if (message.endsWith("is not configured.") || message.startsWith("AI_PROVIDER must")) {
    return { status: 503, message: "Agent isn’t available in this app yet. Please contact support." };
  }
  return { status: 502, message: "Agent couldn’t respond. Try again in a few minutes. If you requested a change, check whether it was saved first." };
}
