import { actionTraceEventSchema } from "../trace/actionTrace.js";
import { ToolInputError, ToolNotFoundError } from "../../shared/errors/applicationError.js";

import type { AgentTool, AnyAgentTool, ToolExecutionContext, ToolExecutionResult } from "./toolTypes.js";

/**
 * The registry is the only entry point the future orchestrator uses to run a tool.
 * It validates tool input and output on both sides of the module boundary.
 */
export class ToolRegistry {
  private readonly tools = new Map<string, AnyAgentTool>();

  register<TInput, TOutput>(tool: AgentTool<TInput, TOutput>) {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool already registered: ${tool.name}`);
    }
    // Schema validation below makes this private type erasure safe while tool
    // implementations retain their exact input/output types at definition time.
    this.tools.set(tool.name, tool as unknown as AnyAgentTool);
    return this;
  }

  list() {
    return [...this.tools.values()].map(({ name, description }) => ({ name, description }));
  }

  async execute(toolName: string, rawInput: unknown, context: ToolExecutionContext): Promise<ToolExecutionResult<unknown>> {
    const tool = this.tools.get(toolName);
    if (!tool) throw new ToolNotFoundError(toolName);

    const parsedInput = tool.inputSchema.safeParse(rawInput);
    if (!parsedInput.success) throw new ToolInputError(toolName, parsedInput.error.flatten());

    const result = await tool.execute(context, parsedInput.data);
    const parsedOutput = tool.outputSchema.safeParse(result.data);
    if (!parsedOutput.success) throw new ToolInputError(toolName, { output: parsedOutput.error.flatten() });

    const parsedTrace = actionTraceEventSchema.array().safeParse(result.trace);
    if (!parsedTrace.success) throw new ToolInputError(toolName, { trace: parsedTrace.error.flatten() });

    return { data: parsedOutput.data, trace: parsedTrace.data };
  }
}
