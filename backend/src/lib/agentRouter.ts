export type AgentRoute = "web_search" | "productivity";

/**
 * A fast first pass keeps live-web requests out of the planning model. The
 * normal agent remains responsible for database questions and commitments.
 */
export function isExplicitWebSearchRequest(message: string) {
  return /\b(?:news|headlines|latest|current|what(?:'s|s|\s+is)\s+new|what happened|trending|trend|search|look up|find out|research|price|cost|near|nearby)\b|\bhow much (?:is|are|does|do)\b/i.test(message);
}

export function inferAgentRoute(message: string): AgentRoute {
  return isExplicitWebSearchRequest(message)
    ? "web_search"
    : "productivity";
}

export async function routeAgentMessage(message: string): Promise<AgentRoute> {
  const fallback = inferAgentRoute(message);
  // Clear live-information requests do not need a second AI classification.
  // This preserves free-model quota and prevents an unfinished plan from
  // blocking a student who has changed topic.
  if (fallback === "web_search") return fallback;

  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey || !model) return fallback;

  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: "Classify the user's message for a personal productivity assistant. Return only JSON: {\"route\":\"web_search\"} if it needs current public online information such as a place, product price, news, trend, or research. Otherwise return {\"route\":\"productivity\"}. A request to create, change, or ask about the user's own reminder, plan, calendar, or finance data is productivity unless it explicitly needs current public information first. Be tolerant of ordinary typos.",
          },
          { role: "user", content: message },
        ],
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return fallback;

    const payload = await response.json() as { choices?: Array<{ message?: { content?: string | null } }> };
    const content = payload.choices?.[0]?.message?.content ?? "";
    const parsed = JSON.parse(content) as { route?: unknown };
    return parsed.route === "web_search" ? "web_search" : "productivity";
  } catch {
    // Routing must never block a reminder because a free model is unavailable.
    return fallback;
  }
}
