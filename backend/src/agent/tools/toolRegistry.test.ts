import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ToolInputError, ToolNotFoundError } from "../../shared/errors/applicationError.js";
import { trace } from "../trace/actionTrace.js";
import { ToolRegistry } from "./toolRegistry.js";
import type { ToolExecutionContext } from "./toolTypes.js";

const context: ToolExecutionContext = {
  requestId: "test-request",
  userId: "test-user",
  accessToken: "test-token",
  now: new Date("2026-10-13T00:00:00.000Z"),
  config: { NODE_ENV: "test", PORT: 3000, AI_AGENT_DEMO_MODE: false, AI_PROVIDER: "openrouter", CALENDAR_SYNC_WINDOW_DAYS: 30 },
};

describe("ToolRegistry", () => {
  const echoTool = {
    name: "echo",
    description: "Returns approved text for a registry test.",
    inputSchema: z.object({ text: z.string().min(1) }),
    outputSchema: z.object({ text: z.string().min(1) }),
    execute: async (_context: ToolExecutionContext, input: { text: string }) => ({
      data: input,
      trace: [trace("tool_completed", "Echo completed", "echo")],
    }),
  };

  it("validates input and returns only validated output and trace events", async () => {
    const result = await new ToolRegistry().register(echoTool).execute("echo", { text: "hello" }, context);
    expect(result).toEqual({ data: { text: "hello" }, trace: [trace("tool_completed", "Echo completed", "echo")] });
  });

  it("rejects unknown tools and invalid input", async () => {
    await expect(new ToolRegistry().execute("missing", {}, context)).rejects.toBeInstanceOf(ToolNotFoundError);
    await expect(new ToolRegistry().register(echoTool).execute("echo", { text: "" }, context)).rejects.toBeInstanceOf(ToolInputError);
  });
});
