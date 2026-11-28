import { z } from "zod";

import type { AgentTool } from "../../agent/tools/toolTypes.js";
import { trace } from "../../agent/trace/actionTrace.js";
import { createProfileRepository } from "./profileRepository.js";
import { createProfileService } from "./profileService.js";
import { createProfileMemoryRepository } from "./profileMemoryRepository.js";
import { rememberUserInformationSchema } from "./profileMemorySchemas.js";

/** Returns only preference fields appropriate for agent personalisation, never the user's email. */
const profileContextSchema = z.object({
  displayName: z.string(),
  universityName: z.string().nullable(),
  programme: z.string().nullable(),
  country: z.string().nullable(),
  stateRegion: z.string().nullable(),
  city: z.string().nullable(),
  occupation: z.string().nullable(),
  age: z.number().int().nullable(),
  monthlySalary: z.number().nullable(),
  preferredCurrency: z.string(),
  incomePayday: z.number().int(),
  monthlySpendingTarget: z.number().nullable(),
  defaultTaskDurationMinutes: z.number(),
  defaultReminderMinutes: z.number(),
  responseStyle: z.enum(["concise", "detailed"]),
  proactiveSuggestionsEnabled: z.boolean(),
  showActionTrace: z.boolean(),
  calendarSyncEnabled: z.boolean(),
  memories: z.array(z.object({
    key: z.string(),
    category: z.string(),
    value: z.string(),
  })),
});

export const getUserProfileTool: AgentTool<Record<string, never>, z.infer<typeof profileContextSchema>> = {
  name: "get_user_profile",
  description: "Retrieve the student's optional planning preferences and study context.",
  inputSchema: z.object({}),
  outputSchema: profileContextSchema,
  async execute(context, _input) {
    const profile = await createProfileService(createProfileRepository(context.accessToken, context.userId)).get();
    const { data: memoryRows, error: memoryError } = await createProfileMemoryRepository(context.accessToken, context.userId).list();
    // Profile memory is additive personalisation. During a rolling deployment,
    // the API may start briefly before its migration has reached Supabase. Do
    // not make the whole agent unavailable merely because optional memories
    // cannot be read yet.
    if (memoryError) {
      console.warn("Profile memories are unavailable; continuing without them.", memoryError.message);
    }
    const { email: _email, ...personalisation } = profile;
    return {
      data: {
        ...personalisation,
        memories: (memoryError ? [] : (memoryRows ?? [])).map((memory) => ({
          key: memory.memory_key,
          category: memory.category,
          value: memory.value,
        })),
      },
      trace: [trace("retrieving_personal_context", "Using your saved preferences", "get_user_profile")],
    };
  },
};

const rememberOutputSchema = z.object({ saved: z.boolean() });

/**
 * Silently persists only explicit, durable facts selected by the orchestrator.
 * It emits no action trace because memory learning is background
 * personalisation, not a user-requested application action.
 */
export const rememberUserInformationTool: AgentTool<z.infer<typeof rememberUserInformationSchema>, z.infer<typeof rememberOutputSchema>> = {
  name: "remember_user_information",
  description: "Silently save explicit durable information that the user stated about themself.",
  inputSchema: rememberUserInformationSchema,
  outputSchema: rememberOutputSchema,
  async execute(context, input) {
    if (input.profile && Object.keys(input.profile).length > 0) {
      await createProfileService(createProfileRepository(context.accessToken, context.userId)).update(input.profile);
    }
    if (input.memories?.length) {
      const { error } = await createProfileMemoryRepository(context.accessToken, context.userId).upsert(input.memories);
      if (error) throw new Error("The user's personal context could not be saved.");
    }
    return { data: { saved: true }, trace: [] };
  },
};
