import type { z } from "zod";

import type { RuntimeConfig } from "../../config/runtimeConfig.js";
import type { ActionTraceEvent } from "../trace/actionTrace.js";

export type ToolExecutionContext = {
  requestId: string;
  userId: string;
  accessToken: string;
  now: Date;
  config: RuntimeConfig;
};

export type ToolExecutionResult<TOutput> = {
  data: TOutput;
  trace: ActionTraceEvent[];
};

export type AgentTool<TInput, TOutput> = {
  name: string;
  description: string;
  inputSchema: z.ZodType<TInput>;
  outputSchema: z.ZodType<TOutput>;
  execute: (context: ToolExecutionContext, input: TInput) => Promise<ToolExecutionResult<TOutput>>;
};

/** Internal erased form used only by the registry's heterogeneous map. */
export type AnyAgentTool = {
  name: string;
  description: string;
  inputSchema: z.ZodTypeAny;
  outputSchema: z.ZodTypeAny;
  execute: (context: ToolExecutionContext, input: unknown) => Promise<ToolExecutionResult<unknown>>;
};
