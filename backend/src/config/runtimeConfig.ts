import { z } from "zod";

const booleanFromEnvironment = z.enum(["true", "false"]).transform((value) => value === "true");

const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  AI_AGENT_DEMO_MODE: booleanFromEnvironment.default("false"),
  AI_PROVIDER: z.enum(["openai", "openrouter"]).default("openrouter"),
  CALENDAR_SYNC_WINDOW_DAYS: z.coerce.number().int().min(1).max(90).default(30),
});

export type RuntimeConfig = z.infer<typeof environmentSchema>;

/** Parses only the shared runtime settings; provider secrets stay at their integration boundary. */
export function readRuntimeConfig(environment: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  return environmentSchema.parse(environment);
}
