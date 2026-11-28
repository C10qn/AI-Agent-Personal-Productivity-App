import type { z } from "zod";

import type { ActionTraceEvent } from "../trace/actionTrace.js";

/** Provider adapters normalize model responses; the orchestrator owns all tool execution. */
export type StructuredAgentProvider<TDecision> = {
  decide: (input: {
    message: string;
    availableTools: Array<{ name: string; description: string }>;
    context: unknown;
  }) => Promise<{ decision: TDecision; trace: ActionTraceEvent[] }>;
  decisionSchema: z.ZodType<TDecision>;
};
