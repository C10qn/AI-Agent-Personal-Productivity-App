export type WebSource = {
  title: string;
  url: string;
};

type UnknownRecord = Record<string, unknown>;

/** Keeps current-information requests separate from planning and reminders. */
export function isWebSearchRequest(message: string) {
  const normalized = message.toLowerCase();
  const asksForFreshInformation = /\b(?:news|headlines|latest|current|what(?:'s| is) new|what happened|trending|trend|search|look up|find out|research)\b/.test(normalized);
  const hasTopic = /\b(?:ai|artificial intelligence|politics?|political|technology|tech|social media|market|business|world|sports|weather)\b/.test(normalized);

  return asksForFreshInformation && hasTopic;
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function collectCitations(value: unknown, citations: WebSource[]) {
  if (Array.isArray(value)) {
    value.forEach((item) => collectCitations(item, citations));
    return;
  }

  if (!isRecord(value)) return;

  if (value.type === "url_citation" && typeof value.url === "string") {
    citations.push({
      title: typeof value.title === "string" && value.title.trim() ? value.title.trim() : new URL(value.url).hostname,
      url: value.url,
    });
  }

  Object.values(value).forEach((item) => collectCitations(item, citations));
}

function extractSources(payload: unknown) {
  const citations: WebSource[] = [];
  collectCitations(payload, citations);
  return citations.filter((citation, index) => citations.findIndex((candidate) => candidate.url === citation.url) === index).slice(0, 6);
}

export async function createWebBriefing(query: string) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_WEB_SEARCH_MODEL ?? process.env.OPENAI_MODEL ?? "gpt-5-mini",
      store: false,
      tools: [{ type: "web_search" }],
      instructions: "You are the web-research tool for a personal productivity app. Answer the user's request using current web sources. Give a concise, neutral briefing with the most useful developments first. State dates when relevant. Do not invent facts, sources, or links. Do not create reminders or plans.",
      input: query,
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) throw new Error(`OpenAI web search failed with status ${response.status}.`);

  const payload = await response.json() as UnknownRecord & { output_text?: unknown };
  const summary = typeof payload.output_text === "string" ? payload.output_text.trim() : "";
  if (!summary) throw new Error("OpenAI web search returned an empty briefing.");

  return { summary, sources: extractSources(payload) };
}
