export type WebSource = {
  title: string;
  url: string;
};

type UnknownRecord = Record<string, unknown>;

type FirecrawlResult = {
  title?: unknown;
  description?: unknown;
  snippet?: unknown;
  markdown?: unknown;
  url?: unknown;
};

/** Keeps current-information requests separate from planning and reminders. */
export function isWebSearchRequest(message: string) {
  const normalized = message.toLowerCase();
  const asksForFreshInformation = /\b(?:news|headlines|latest|current|what(?:'s|s|\s+is)\s+new|what happened|trending|trend|search|look up|find out|research)\b/.test(normalized);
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

async function createOpenAiWebBriefing(query: string) {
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

function normalizeFirecrawlResults(payload: unknown) {
  if (!isRecord(payload) || !isRecord(payload.data)) return [];
  const web = Array.isArray(payload.data.web) ? payload.data.web : [];
  const news = Array.isArray(payload.data.news) ? payload.data.news : [];

  return [...news, ...web].flatMap((result): Array<{ title: string; url: string; excerpt: string }> => {
    if (!isRecord(result) || typeof result.url !== "string") return [];
    const item = result as FirecrawlResult;
    const title = typeof item.title === "string" && item.title.trim()
      ? item.title.trim()
      : new URL(result.url).hostname;
    const excerpt = [item.snippet, item.description, item.markdown]
      .find((value): value is string => typeof value === "string" && value.trim().length > 0) ?? "";

    return [{ title, url: result.url, excerpt: excerpt.slice(0, 1_400) }];
  }).filter((result, index, all) => all.findIndex((candidate) => candidate.url === result.url) === index).slice(0, 6);
}

async function searchWithFirecrawl(query: string) {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) throw new Error("FIRECRAWL_API_KEY is not configured.");

  const response = await fetch("https://api.firecrawl.dev/v2/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, limit: 6, sources: ["web"], highlights: true, timeout: 45_000 }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`Firecrawl search failed with status ${response.status}.`);

  const results = normalizeFirecrawlResults(await response.json());
  if (results.length === 0) throw new Error("Firecrawl search returned no usable sources.");
  return results;
}

async function summarizeWithOpenRouter(query: string, results: Array<{ title: string; url: string; excerpt: string }>) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.OPENROUTER_MODEL;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not configured.");
  if (!model) throw new Error("OPENROUTER_MODEL is not configured.");

  const sourceMaterial = results.map((result, index) => (
    `[${index + 1}] ${result.title}\n${result.url}\n${result.excerpt}`
  )).join("\n\n");
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: "You write concise, neutral web briefings for a personal productivity app. Use only the supplied source material. Do not invent facts or cite sources not supplied. Mention uncertainty when the source material conflicts. Do not create reminders or plans. Keep the answer under 300 words.",
        },
        { role: "user", content: `Request: ${query}\n\nSources:\n${sourceMaterial}` },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`OpenRouter briefing failed with status ${response.status}.`);

  const payload = await response.json() as { choices?: Array<{ message?: { content?: string | null } }> };
  const summary = payload.choices?.[0]?.message?.content?.trim() ?? "";
  if (!summary) throw new Error("OpenRouter returned an empty web briefing.");
  return summary;
}

async function createFirecrawlWebBriefing(query: string) {
  const results = await searchWithFirecrawl(query);
  return {
    summary: await summarizeWithOpenRouter(query, results),
    sources: results.map(({ title, url }) => ({ title, url })),
  };
}

export async function createWebBriefing(query: string) {
  const provider = process.env.WEB_SEARCH_PROVIDER ?? "firecrawl";
  if (provider === "firecrawl") return createFirecrawlWebBriefing(query);
  if (provider === "openai") return createOpenAiWebBriefing(query);
  throw new Error("WEB_SEARCH_PROVIDER must be either firecrawl or openai.");
}
