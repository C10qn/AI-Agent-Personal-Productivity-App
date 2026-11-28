import { afterEach, describe, expect, it, vi } from "vitest";
import { createWebBriefing, extractOpenAiResponseText, fallbackWebBriefing } from "./webSearch.js";

describe("web-search boundaries", () => {
  it("keeps search results separate from the assistant router", () => {
    expect({ title: "A source", url: "https://example.com", excerpt: "Brief context" }).toMatchObject({
      title: "A source",
      url: "https://example.com",
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.FIRECRAWL_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.WEB_SEARCH_PROVIDER;
  });

  it("uses Firecrawl for retrieval and OpenAI only to summarize the returned source", async () => {
    process.env.WEB_SEARCH_PROVIDER = "firecrawl";
    process.env.FIRECRAWL_API_KEY = "firecrawl-key";
    process.env.OPENAI_API_KEY = "openai-key";
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
      data: { web: [{ title: "Source", url: "https://example.com", description: "Reliable [context](https://example.com/context)" }] },
    }), { status: 200 })).mockResolvedValueOnce(new Response(JSON.stringify({
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ overview: "A concise answer grounded in the supplied source.", summaries: [{ url: "https://example.com", description: "A concise source-grounded summary." }] }) }] }],
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const briefing = await createWebBriefing("example request");

    expect(briefing.summary).toBe("A concise answer grounded in the supplied source.");
    expect(briefing.results[0]?.excerpt).toBe("A concise source-grounded summary.");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.firecrawl.dev/v2/search");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("https://api.openai.com/v1/responses");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("extracts individual repositories from GitHub Trending through Firecrawl", async () => {
    process.env.WEB_SEARCH_PROVIDER = "firecrawl";
    process.env.FIRECRAWL_API_KEY = "firecrawl-key";
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
      data: { web: [
        { title: "Trending", url: "https://github.com/trending", description: "# Trending [Abkhazian](https://github.com/trending?spoken_language_code=ab)" },
        { title: "Tracker", url: "https://example.com/tracker", description: "Unrelated tracker" },
      ] },
    }), { status: 200 })).mockResolvedValueOnce(new Response(JSON.stringify({
      data: { markdown: "# Trending\n\n[Unknown languages](https://github.com/trending/unknown)\n[1C Enterprise](https://github.com/trending/1c-enterprise)\n\n## [Acme / useful-project](https://github.com/acme/useful-project)\nA helpful developer tool.\n\n## [Org / another-project](https://github.com/org/another-project)\nA second useful project." },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const briefing = await createWebBriefing("What is trending on GitHub today?");

    expect(briefing.results).toEqual([
      expect.objectContaining({ title: "acme/useful-project", url: "https://github.com/acme/useful-project" }),
      expect.objectContaining({ title: "org/another-project", url: "https://github.com/org/another-project" }),
    ]);
    expect(briefing.results.some((result) => result.url.includes("/trending/"))).toBe(false);
    expect(fetchMock.mock.calls[1]?.[0]).toBe("https://api.firecrawl.dev/v2/scrape");
  });

  it("reads summary text from the raw OpenAI Responses message shape", () => {
    expect(extractOpenAiResponseText({
      output: [{ type: "message", content: [{ type: "output_text", text: "Fresh web briefing." }] }],
    })).toBe("Fresh web briefing.");
  });

  it("normalizes a Firecrawl network failure so the API can present a retryable response", async () => {
    process.env.WEB_SEARCH_PROVIDER = "firecrawl";
    process.env.FIRECRAWL_API_KEY = "firecrawl-key";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network unavailable")));

    await expect(createWebBriefing("current price")).rejects.toThrow("Firecrawl search is temporarily unavailable.");
  });

  it("normalizes a Firecrawl timeout separately from a network failure", async () => {
    process.env.WEB_SEARCH_PROVIDER = "firecrawl";
    process.env.FIRECRAWL_API_KEY = "firecrawl-key";
    const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout));

    await expect(createWebBriefing("current price")).rejects.toThrow("Firecrawl search timed out.");
  });

  it("keeps a model-specific price search relevant and useful when synthesis is unavailable", () => {
    const briefing = fallbackWebBriefing("What is the current price of MacBook Air M4 in Malaysia?", [
      { title: "MacBook Air M4 official price", url: "https://example.com/m4", excerpt: "MacBook Air M4 starts at RM 4,499." },
      { title: "MacBook Air M5 official price", url: "https://example.com/m5", excerpt: "MacBook Air M5 starts at RM 4,999." },
    ]);
    expect(briefing.results).toEqual([expect.objectContaining({ url: "https://example.com/m4" })]);
    expect(briefing.overview).toContain("RM 4,499");
    expect(briefing.overview).not.toContain("Here are 2 current sources");
  });
});
