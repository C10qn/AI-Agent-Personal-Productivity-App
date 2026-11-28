import { z } from "zod";

import { createWebBriefing } from "../../lib/webSearch.js";
import { trace } from "../trace/actionTrace.js";
import type { AgentTool } from "./toolTypes.js";

const searchInputSchema = z.object({ query: z.string().trim().min(3).max(500) });
const sourceSchema = z.object({ title: z.string(), url: z.string().url() });
const resultSchema = sourceSchema.extend({ excerpt: z.string() });

/** Firecrawl retrieves sources; OpenAI's main agent only writes from tool output. */
export const searchWebTool: AgentTool<z.infer<typeof searchInputSchema>, unknown> = {
  name: "search_web",
  description: "Search current public web information with Firecrawl. Use only after the place, product, or question is clear.",
  inputSchema: searchInputSchema,
  outputSchema: z.object({ summary: z.string(), sources: z.array(sourceSchema), results: z.array(resultSchema) }),
  async execute(_context, input) {
    const briefing = await createWebBriefing(input.query);
    return {
      data: briefing,
      trace: [
        trace("calling_tool", "Searching current web sources", "search_web"),
        trace("tool_completed", `${briefing.sources.length} source${briefing.sources.length === 1 ? "" : "s"} found`, "search_web"),
      ],
    };
  },
};
