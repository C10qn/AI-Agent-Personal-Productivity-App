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
  action: z.enum(["ask_question", "propose_recurring_plan", "cannot_help"]),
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
  draft: agentDraftSchema,
});

export type AgentDraft = z.infer<typeof agentDraftSchema>;
export type AgentIntakeOutput = z.infer<typeof agentIntakeOutputSchema>;

type ExistingPlan = {
  title: string;
  plan_type: string;
  frequency: string;
  starts_at: string;
  ends_at: string | null;
  amount: number | string | null;
  currency: string | null;
};

const responseFormat = {
  type: "json_schema",
  name: "agent_intake_response",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["action", "question", "field", "options", "allowFreeText", "draft"],
    properties: {
      action: {
        type: "string",
        enum: ["ask_question", "propose_recurring_plan", "cannot_help"],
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

export async function createAgentIntakeResponse(input: {
  message: string;
  draft: AgentDraft;
  existingPlans: ExistingPlan[];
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
      instructions: `You are the guided intake agent for a personal productivity app.
Your only job in this request is to help create one recurring payment or activity.
Use the supplied draft and existing plans as the source of truth; do not invent facts.
Ask for one missing essential field at a time. For common choices, include 2 to 4 useful options and always allow free text.
For a recurring payment, collect title, amount, currency, frequency, start date, due day when relevant, and end date or duration.
For an activity, collect title, frequency, start date, and a reminder preference.
When all essential details are known, return propose_recurring_plan and a concise confirmation question. Never claim that anything has been saved.
If the request is outside these two intents, return cannot_help with an explanation.`,
      input: JSON.stringify({
        userMessage: input.message,
        currentDraft: input.draft,
        existingRecurringPlans: input.existingPlans,
      }),
      text: { format: responseFormat },
    }),
  });

  if (!openAiResponse.ok) {
    throw new Error(`OpenAI request failed with status ${openAiResponse.status}.`);
  }

  const payload = (await openAiResponse.json()) as { output_text?: string };
  const parsed = agentIntakeOutputSchema.safeParse(JSON.parse(payload.output_text ?? ""));

  if (!parsed.success) {
    throw new Error("OpenAI returned an invalid agent response.");
  }

  return parsed.data;
}
