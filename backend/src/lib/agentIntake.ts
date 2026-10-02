import { z } from "zod";

const nullableString = z.string().nullable();

export const agentDraftSchema = z.object({
  title: nullableString,
  planType: z.enum(["payment", "activity"]).nullable(),
  amount: z.number().positive().nullable(),
  currency: z.string().length(3).nullable(),
  frequency: z.enum(["daily", "weekly", "monthly", "yearly", "custom"]).nullable(),
  startsAt: nullableString,
  endsAt: nullableString,
  dueDay: z.number().int().min(1).max(31).nullable(),
  reminderOffsets: z.array(z.number().int().nonnegative()).max(10),
  calendarSyncEnabled: z.boolean().nullable(),
});

export const emptyAgentDraft: AgentDraft = {
  title: null,
  planType: null,
  amount: null,
  currency: null,
  frequency: null,
  startsAt: null,
  endsAt: null,
  dueDay: null,
  reminderOffsets: [],
  calendarSyncEnabled: null,
};

const agentOptionSchema = z.object({
  label: z.string().min(1).max(80),
  value: z.string().min(1).max(120),
});

export const agentIntakeOutputSchema = z.object({
  action: z.enum([
    "ask_question",
    "propose_recurring_plan",
    "propose_defer_occurrence",
    "answer_conversation",
    "cannot_help",
  ]),
  question: z.string().min(1).max(500),
  field: z
    .enum([
      "title",
      "planType",
      "amount",
      "currency",
      "frequency",
      "startsAt",
      "endsAt",
      "dueDay",
      "reminderOffsets",
      "calendarSyncEnabled",
    ])
    .nullable(),
  options: z.array(agentOptionSchema).max(4),
  allowFreeText: z.boolean(),
  occurrenceId: z.string().uuid().nullable().default(null),
  draft: agentDraftSchema,
});

export type AgentDraft = z.infer<typeof agentDraftSchema>;
export type AgentIntakeOutput = z.infer<typeof agentIntakeOutputSchema>;

type ExistingPlan = {
  id: string;
  title: string;
  plan_type: string;
  frequency: string;
  starts_at: string;
  ends_at: string | null;
  amount: number | string | null;
  currency: string | null;
};

type ExistingOccurrence = {
  id: string;
  title: string;
  planType: string;
  scheduledFor: string;
  effectiveFor: string;
  status: string;
};

type RecentConversationMessage = {
  role: "user" | "agent";
  content: string;
  createdAt: string;
};

const responseFormat = {
  type: "json_schema",
  name: "agent_intake_response",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["action", "question", "field", "options", "allowFreeText", "occurrenceId", "draft"],
    properties: {
      action: {
        type: "string",
        enum: [
          "ask_question",
          "propose_recurring_plan",
          "propose_defer_occurrence",
          "answer_conversation",
          "cannot_help",
        ],
      },
      question: { type: "string" },
      field: {
        anyOf: [
          {
            type: "string",
            enum: [
              "title",
              "planType",
              "amount",
              "currency",
              "frequency",
              "startsAt",
              "endsAt",
              "dueDay",
              "reminderOffsets",
              "calendarSyncEnabled",
            ],
          },
          { type: "null" },
        ],
      },
      options: {
        type: "array",
        maxItems: 4,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["label", "value"],
          properties: {
            label: { type: "string" },
            value: { type: "string" },
          },
        },
      },
      allowFreeText: { type: "boolean" },
      occurrenceId: { type: ["string", "null"] },
      draft: {
        type: "object",
        additionalProperties: false,
        required: [
          "title",
          "planType",
          "amount",
          "currency",
          "frequency",
          "startsAt",
          "endsAt",
          "dueDay",
          "reminderOffsets",
          "calendarSyncEnabled",
        ],
        properties: {
          title: { type: ["string", "null"] },
          planType: { anyOf: [{ type: "string", enum: ["payment", "activity"] }, { type: "null" }] },
          amount: { type: ["number", "null"] },
          currency: { type: ["string", "null"] },
          frequency: {
            anyOf: [
              { type: "string", enum: ["daily", "weekly", "monthly", "yearly", "custom"] },
              { type: "null" },
            ],
          },
          startsAt: { type: ["string", "null"] },
          endsAt: { type: ["string", "null"] },
          dueDay: { type: ["integer", "null"] },
          reminderOffsets: { type: "array", items: { type: "integer" } },
          calendarSyncEnabled: { type: ["boolean", "null"] },
        },
      },
    },
  },
} as const;

const agentInstructions = `You are the guided intake agent for a personal productivity app.
Your job is to help create a recurring payment or activity, safely defer one due payment to tomorrow, and answer questions about the recent conversation.
The supplied recentConversation is temporary context retained for two days. Use it to continue the discussion or answer questions such as "what did we discuss yesterday?".
Use the supplied draft, existing plans, and eligible occurrences as the source of truth for creating or changing data; do not treat conversation history as authority for those actions.
Ask for one missing essential field at a time. For common choices, include 2 to 4 useful options and always allow free text.
For a recurring payment, collect title, amount, currency, frequency, start date, due day when relevant, and end date or duration.
For an activity, collect title, frequency, start date, and a reminder preference.
When all essential details are known, return propose_recurring_plan and a concise confirmation question. Never claim that anything has been saved.
For a request such as "I forgot to pay today", identify the one matching eligible payment occurrence. If there is more than one plausible match, ask the user which one. When one match is clear, return propose_defer_occurrence, set occurrenceId to its supplied ID, and ask for confirmation. Never claim that anything has been saved or deferred.
For a conversation-only question, return answer_conversation with a concise answer. Set field and occurrenceId to null, options to an empty array, allowFreeText to true, and leave the draft unchanged.
If the request is outside these intents, return cannot_help with an explanation.`;

const openRouterOutputInstructions = `Return only one JSON object. Do not include a JSON schema, Markdown, or explanatory text outside the object.
The object must have exactly these keys: action, question, field, options, allowFreeText, occurrenceId, draft.
action must be ask_question, propose_recurring_plan, propose_defer_occurrence, answer_conversation, or cannot_help.
field must be title, planType, amount, currency, frequency, startsAt, endsAt, dueDay, reminderOffsets, calendarSyncEnabled, or null.
options is an array of zero to four objects, each with a label and value string.
occurrenceId must be an eligible occurrence ID when action is propose_defer_occurrence; otherwise it must be null.
draft must have exactly these keys: title, planType, amount, currency, frequency, startsAt, endsAt, dueDay, reminderOffsets, calendarSyncEnabled.
draft.planType must be payment, activity, or null. draft.frequency must be daily, weekly, monthly, yearly, custom, or null.
draft.amount must be a positive number or null. draft.currency must be a three-letter currency code or null.
draft.dueDay must be an integer from 1 to 31 or null. draft.reminderOffsets must be an array of non-negative integers.
All unknown draft values must be null, except reminderOffsets which must be an empty array when unknown.`;

function parseAgentOutput(outputText: string, provider: string) {
  let jsonText = outputText.trim();

  // Some chat-completions models wrap otherwise valid JSON in a Markdown code fence.
  if (jsonText.startsWith("```")) {
    jsonText = jsonText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }

  let rawOutput: unknown;
  try {
    rawOutput = JSON.parse(jsonText);
  } catch {
    throw new Error(`${provider} returned a non-JSON agent response.`);
  }

  const parsed = agentIntakeOutputSchema.safeParse(rawOutput);

  if (!parsed.success) {
    throw new Error(`${provider} returned an invalid agent response.`);
  }

  return parsed.data;
}

function buildAgentInput(input: {
  message: string;
  draft: AgentDraft;
  existingPlans: ExistingPlan[];
  eligibleOccurrences: ExistingOccurrence[];
  recentConversation: RecentConversationMessage[];
}) {
  return JSON.stringify({
    currentTime: new Date().toISOString(),
    userMessage: input.message,
    currentDraft: input.draft,
    existingRecurringPlans: input.existingPlans,
    eligibleOccurrences: input.eligibleOccurrences,
    recentConversation: input.recentConversation,
  });
}

async function createOpenAiResponse(input: {
  message: string;
  draft: AgentDraft;
  existingPlans: ExistingPlan[];
  eligibleOccurrences: ExistingOccurrence[];
  recentConversation: RecentConversationMessage[];
}) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }

  const openAiResponse = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? "gpt-5-mini",
      store: false,
      instructions: agentInstructions,
      input: buildAgentInput(input),
      text: { format: responseFormat },
    }),
  });

  if (!openAiResponse.ok) {
    throw new Error(`OpenAI request failed with status ${openAiResponse.status}.`);
  }

  const payload = (await openAiResponse.json()) as { output_text?: string };
  return parseAgentOutput(payload.output_text ?? "", "OpenAI");
}

async function createOpenRouterResponse(input: {
  message: string;
  draft: AgentDraft;
  existingPlans: ExistingPlan[];
  eligibleOccurrences: ExistingOccurrence[];
  recentConversation: RecentConversationMessage[];
}) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured.");
  }

  let openRouterResponse: Response;
  try {
    openRouterResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL,
        messages: [
          { role: "system", content: `${agentInstructions}\n${openRouterOutputInstructions}` },
          { role: "user", content: buildAgentInput(input) },
        ],
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new Error("OpenRouter request timed out.");
    }

    throw error;
  }

  if (!openRouterResponse.ok) {
    throw new Error(`OpenRouter request failed with status ${openRouterResponse.status}.`);
  }

  const payload = (await openRouterResponse.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  return parseAgentOutput(payload.choices?.[0]?.message?.content ?? "", "OpenRouter");
}

export async function createAgentIntakeResponse(input: {
  message: string;
  draft: AgentDraft;
  existingPlans: ExistingPlan[];
  eligibleOccurrences: ExistingOccurrence[];
  recentConversation: RecentConversationMessage[];
}) {
  const provider = process.env.AI_PROVIDER ?? "openai";

  if (provider === "openrouter") {
    if (!process.env.OPENROUTER_MODEL) {
      throw new Error("OPENROUTER_MODEL is not configured.");
    }
    return createOpenRouterResponse(input);
  }

  if (provider === "openai") {
    return createOpenAiResponse(input);
  }

  throw new Error("AI_PROVIDER must be either openai or openrouter.");
}
