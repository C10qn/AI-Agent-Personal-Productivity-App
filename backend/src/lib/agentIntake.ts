import { z } from "zod";

const nullableString = z.string().nullable();

export const agentDraftSchema = z.object({
  title: nullableString,
  description: nullableString,
  planType: z.enum(["payment", "activity"]).nullable(),
  amount: z.number().positive().nullable(),
  currency: z.string().length(3).nullable(),
  frequency: z.enum(["daily", "weekly", "monthly", "yearly", "custom"]).nullable(),
  startsAt: nullableString,
  durationMinutes: z.number().int().min(5).max(1_440).nullable(),
  allDay: z.boolean().nullable(),
  endsAt: nullableString,
  dueDay: z.number().int().min(1).max(31).nullable(),
  reminderOffsets: z.array(z.number().int().nonnegative()).max(10),
  calendarSyncEnabled: z.boolean().nullable(),
});

export const emptyAgentDraft: AgentDraft = {
  title: null,
  description: null,
  planType: null,
  amount: null,
  currency: null,
  frequency: null,
  startsAt: null,
  durationMinutes: null,
  allDay: null,
  endsAt: null,
  dueDay: null,
  reminderOffsets: [],
  calendarSyncEnabled: null,
};

export const oneTimeItemDraftSchema = z.object({
  title: nullableString,
  itemType: z.enum(["task", "appointment", "payment"]).nullable(),
  scheduledAt: nullableString,
  durationMinutes: z.number().int().min(5).max(1_440).nullable(),
  allDay: z.boolean().nullable(),
  notes: nullableString,
  reminderOffsets: z.array(z.number().int().nonnegative()).max(10),
});

export const emptyOneTimeItemDraft: OneTimeItemDraft = {
  title: null,
  itemType: null,
  scheduledAt: null,
  durationMinutes: null,
  allDay: null,
  notes: null,
  reminderOffsets: [],
};

export const savingsGoalDraftSchema = z.object({
  title: nullableString,
  targetAmount: z.number().positive().nullable(),
  savedAmount: z.number().nonnegative().nullable(),
  currency: z.string().length(3).nullable(),
  monthlyContribution: z.number().positive().nullable(),
  targetDate: nullableString,
  description: nullableString,
  referenceUrl: nullableString,
});

export const emptySavingsGoalDraft: SavingsGoalDraft = {
  title: null,
  targetAmount: null,
  savedAmount: null,
  currency: null,
  monthlyContribution: null,
  targetDate: null,
  description: null,
  referenceUrl: null,
};

export const financialTransactionDraftSchema = z.object({
  transactionType: z.enum(["expense", "income"]).nullable(),
  title: nullableString,
  amount: z.number().positive().nullable(),
  currency: z.string().length(3).nullable(),
  category: nullableString,
  occurredAt: z.string().datetime({ offset: true }).nullable(),
  notes: nullableString,
});

export const emptyFinancialTransactionDraft: FinancialTransactionDraft = {
  transactionType: null,
  title: null,
  amount: null,
  currency: null,
  category: null,
  occurredAt: null,
  notes: null,
};

const agentOptionSchema = z.object({
  label: z.string().min(1).max(80),
  value: z.string().min(1).max(120),
});

export const agentIntakeOutputSchema = z.object({
  action: z.enum([
    "ask_question",
    "propose_recurring_plan",
    "propose_savings_goal",
    "propose_financial_transaction",
    "propose_one_time_item",
    "propose_defer_occurrence",
    "answer_conversation",
    "cannot_help",
  ]),
  question: z.string().min(1).max(500),
  field: z
    .enum([
      "title",
      "description",
      "planType",
      "amount",
      "currency",
      "frequency",
      "startsAt",
      "durationMinutes",
      "allDay",
      "endsAt",
      "dueDay",
      "reminderOffsets",
      "calendarSyncEnabled",
      "itemType",
      "scheduledAt",
      "notes",
      "targetAmount",
      "savedAmount",
      "monthlyContribution",
      "targetDate",
      "referenceUrl",
      "transactionType",
      "category",
      "occurredAt",
    ])
    .nullable(),
  options: z.array(agentOptionSchema).max(4),
  allowFreeText: z.boolean(),
  occurrenceId: z.string().uuid().nullable().default(null),
  reminderSource: z.enum(["recurring", "single"]).nullable().optional(),
  deferDays: z.number().int().min(1).max(31).nullable().default(null),
  draft: agentDraftSchema,
  oneTimeDraft: oneTimeItemDraftSchema,
  savingsGoalDraft: savingsGoalDraftSchema,
  financialTransactionDraft: financialTransactionDraftSchema.optional(),
}).superRefine((response, context) => {
  if (response.action === "propose_defer_occurrence") {
    if (!response.occurrenceId || !response.reminderSource || !response.deferDays) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "A deferral proposal requires an occurrence and number of days.",
      });
    }
    return;
  }

  if (response.action === "propose_one_time_item") {
    if (!response.oneTimeDraft.title || !response.oneTimeDraft.itemType || !response.oneTimeDraft.scheduledAt) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "A one-time item needs a title, type, and scheduled date." });
    }
    return;
  }

  if (response.action === "propose_savings_goal") {
    if (!response.savingsGoalDraft.title || !response.savingsGoalDraft.targetAmount || !response.savingsGoalDraft.currency) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "A savings goal needs a title, target amount, and currency." });
    }
    return;
  }

  if (response.action === "propose_financial_transaction") {
    const transaction = response.financialTransactionDraft;
    if (!transaction?.transactionType || !transaction.title || !transaction.amount || !transaction.currency || !transaction.occurredAt) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "A financial transaction needs a type, title, amount, currency, and date." });
    }
    return;
  }

  if (response.occurrenceId !== null || response.reminderSource !== null && response.reminderSource !== undefined || response.deferDays !== null) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Only a deferral proposal may include occurrence data.",
    });
  }
});

export type AgentDraft = z.infer<typeof agentDraftSchema>;
export type OneTimeItemDraft = z.infer<typeof oneTimeItemDraftSchema>;
export type SavingsGoalDraft = z.infer<typeof savingsGoalDraftSchema>;
export type FinancialTransactionDraft = z.infer<typeof financialTransactionDraftSchema>;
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
  due_day: number | null;
};

type ExistingOccurrence = {
  id: string;
  title: string;
  planType: string;
  scheduledFor: string;
  effectiveFor: string;
  status: string;
  dueDay: number | null;
};

type ExistingSingleReminder = {
  id: string;
  title: string;
  scheduledAt: string;
  status: string;
};

type PreviousReminderDetails = {
  title: string;
  itemType: "task" | "appointment" | "payment";
  notes: string;
  scheduledAt: string;
};

type RecentConversationMessage = {
  role: "user" | "agent";
  content: string;
  createdAt: string;
};

export type SelectedSearchResult = {
  title: string;
  url: string;
  excerpt: string;
};

function requestedDeferralDays(message: string) {
  if (/\btomorrow\b/i.test(message)) return 1;

  const match = message.match(/\b(?:after|in)\s+(\d{1,2})\s+days?\b|\b(\d{1,2})\s+days?\s+later\b/i);
  const days = Number(match?.[1] ?? match?.[2]);
  return Number.isInteger(days) && days >= 1 && days <= 31 ? days : null;
}

function meaningfulWords(value: string) {
  const ignored = new Set(["i", "me", "my", "the", "a", "an", "to", "for", "of", "it", "this", "that", "forgot", "forget", "remind", "reminder", "move", "today", "tomorrow", "after", "later", "days", "day"]);
  return value.toLowerCase().match(/[a-z0-9]+/g)?.filter((word) => !ignored.has(word) && word.length > 2) ?? [];
}

export function buildShortTermDeferral(
  message: string,
  reminders: ExistingSingleReminder[],
): AgentIntakeOutput | null {
  const deferDays = requestedDeferralDays(message);
  const mentionsForgottenReminder = /\b(?:forgot|forget|missed)\b/i.test(message);
  if (!deferDays && !mentionsForgottenReminder) return null;

  const messageWords = meaningfulWords(message);
  const matches = reminders
    .map((reminder) => ({
      reminder,
      score: meaningfulWords(reminder.title).filter((word) => messageWords.includes(word)).length,
    }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score);

  if (matches.length === 0) return null;
  const [bestMatch] = matches;
  if (matches.length > 1 && matches[1].score === bestMatch.score) {
    return {
      action: "ask_question",
      question: "Which reminder would you like to move?",
      field: null,
      options: matches.slice(0, 4).map(({ reminder }) => ({
        label: reminder.title,
        value: `Move ${reminder.title} to tomorrow`,
      })),
      allowFreeText: true,
      occurrenceId: null,
      reminderSource: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
      savingsGoalDraft: emptySavingsGoalDraft,
    };
  }

  if (!deferDays) {
    return {
      action: "ask_question",
      question: `I found your reminder for ${bestMatch.reminder.title}. Would you like me to move it to tomorrow?`,
      field: null,
      options: [
        { label: "Move to tomorrow", value: `Move ${bestMatch.reminder.title} to tomorrow` },
        { label: "Keep its current time", value: "Keep its current time" },
      ],
      allowFreeText: true,
      occurrenceId: null,
      reminderSource: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
      savingsGoalDraft: emptySavingsGoalDraft,
    };
  }

  const dayLabel = deferDays === 1 ? "tomorrow" : `in ${deferDays} days`;
  return {
    action: "propose_defer_occurrence",
    question: `Move your reminder for ${bestMatch.reminder.title} to ${dayLabel}?`,
    field: null,
    options: [],
    allowFreeText: true,
    occurrenceId: bestMatch.reminder.id,
    reminderSource: "single",
    deferDays,
    draft: emptyAgentDraft,
    oneTimeDraft: emptyOneTimeItemDraft,
    savingsGoalDraft: emptySavingsGoalDraft,
  };
}

function malaysiaDateParts(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

function dateKey({ year, month, day }: { year: number; month: number; day: number }) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function detailQuestionForReminder(draft: Pick<OneTimeItemDraft, "title" | "itemType">) {
  const lowerTitle = draft.title?.toLowerCase() ?? "";
  if (isMedicationRelated(lowerTitle)) {
    return "What dose are you taking, and should I note any instructions such as after breakfast?";
  }

  if (draft.itemType === "appointment" || /\b(?:doctor|clinic|appointment|meeting|interview|class|session)\b/.test(lowerTitle)) {
    return "What is the appointment for, and where will it be?";
  }

  return "What would you like me to remember about this? You can include any useful details.";
}

function isMedicationRelated(title: string) {
  return /\b(?:med|medicine|medication|vitamin|supplement|tablet|capsule|pill)\b/.test(title);
}

function normalizeReminderTitle(title: string) {
  return title.toLowerCase().replace(/\b(?:a|an|the)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
}

function findPreviousReminderDetails(
  draft: Pick<OneTimeItemDraft, "title" | "itemType">,
  previousReminderDetails: PreviousReminderDetails[],
) {
  if (!draft.title || !draft.itemType) return null;
  const normalizedTitle = normalizeReminderTitle(draft.title);
  return previousReminderDetails.find((previous) => (
    previous.itemType === draft.itemType
    && normalizeReminderTitle(previous.title) === normalizedTitle
  )) ?? null;
}

export function buildClearOneTimeReminder(
  message: string,
  now = new Date(),
  previousReminderDetails: PreviousReminderDetails[] = [],
): AgentIntakeOutput | null {
  const match = message.trim().match(
    /^(?:(?:please\s+)?remind me\s+(?:to\s+)?|(?:and\s+)?i have\s+(?:an?\s+)?)(.+?)\s+(?:(today|tomorrow|later|next\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\s+)?(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\.?$/i,
  );
  if (!match) return null;

  const [, rawTitle, relativeDay, hourText, minuteText, meridiem] = match;
  const hour = Number(hourText);
  const minute = minuteText ? Number(minuteText) : 0;
  if (hour < 1 || hour > 12 || minute > 59) return null;

  const malaysiaToday = malaysiaDateParts(now.toISOString());
  const date = new Date(Date.UTC(malaysiaToday.year, malaysiaToday.month - 1, malaysiaToday.day));
  if (relativeDay?.toLowerCase() === "tomorrow") date.setUTCDate(date.getUTCDate() + 1);
  const weekday = relativeDay?.toLowerCase().match(/^next\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/)?.[1];
  if (weekday) {
    const weekdayNumbers: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
    const daysUntilNextWeekday = (weekdayNumbers[weekday] - date.getUTCDay() + 7) % 7 || 7;
    date.setUTCDate(date.getUTCDate() + daysUntilNextWeekday);
  }
  const hour24 = (hour % 12) + (meridiem.toLowerCase() === "pm" ? 12 : 0);
  const scheduledAt = `${dateKey({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  })}T${String(hour24).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+08:00`;
  const title = rawTitle.replace(/\s+/g, " ").trim();
  if (!title) return null;

  const lowerTitle = title.toLowerCase();
  const isAppointment = /\b(?:doctor|clinic|appointment|meeting|interview|class|session)\b/.test(lowerTitle);
  const itemType = isAppointment ? "appointment" : "task";
  const draft: OneTimeItemDraft = {
    title,
    itemType,
    scheduledAt,
    durationMinutes: 60,
    allDay: false,
    notes: null,
    reminderOffsets: [0],
  };
  const previousDetails = findPreviousReminderDetails(draft, previousReminderDetails);

  if (previousDetails) {
    const comparison = itemType === "appointment" ? "same kind of appointment" : "same kind of reminder";
    return {
      action: "ask_question",
      question: `I found a previous ${title} with these details: “${previousDetails.notes}”. Is this the ${comparison}?`,
      field: "notes",
      options: [
        { label: "Yes, use these details", value: "Yes, use these details" },
        { label: "No, add new details", value: "No, add new details" },
      ],
      allowFreeText: true,
      occurrenceId: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: draft,
      savingsGoalDraft: emptySavingsGoalDraft,
    };
  }

  return {
    action: "ask_question",
    question: detailQuestionForReminder(draft),
    field: "notes",
    options: [],
    allowFreeText: true,
    occurrenceId: null,
    deferDays: null,
    draft: emptyAgentDraft,
    oneTimeDraft: draft,
    savingsGoalDraft: emptySavingsGoalDraft,
  };
}

export function completePendingReminderDetails(
  draft: OneTimeItemDraft,
  message: string,
  previousReminderDetails: PreviousReminderDetails[] = [],
): AgentIntakeOutput | null {
  if (!draft.title || !draft.itemType || !draft.scheduledAt || draft.notes !== null) return null;
  const answer = message.trim();
  const previousDetails = findPreviousReminderDetails(draft, previousReminderDetails);

  if (previousDetails && /^(?:yes|yes,?\s*use\s+these\s+details)$/i.test(answer)) {
    return {
      action: "propose_one_time_item",
      question: "Thanks — I’ll include those details with your reminder.",
      field: null,
      options: [],
      allowFreeText: true,
      occurrenceId: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: { ...draft, notes: previousDetails.notes },
      savingsGoalDraft: emptySavingsGoalDraft,
    };
  }

  if (previousDetails && /^(?:no|no,?\s*add\s+new\s+details)$/i.test(answer)) {
    return {
      action: "ask_question",
      question: detailQuestionForReminder(draft),
      field: "notes",
      options: [],
      allowFreeText: true,
      occurrenceId: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: draft,
      savingsGoalDraft: emptySavingsGoalDraft,
    };
  }

  const details = /^(?:skip|no|none)$/i.test(answer) ? null : answer;
  const lowerTitle = draft.title.toLowerCase();
  const isMedicine = isMedicationRelated(lowerTitle);
  const notes = details
    ? isMedicine
      ? `Medication details: ${details}`
      : draft.itemType === "appointment"
        ? `Appointment details: ${details}`
        : `Details: ${details}`
    : null;
  return {
    action: "propose_one_time_item",
    question: "Thanks — I’ll include those details with your reminder.",
    field: null,
    options: [],
    allowFreeText: true,
    occurrenceId: null,
    deferDays: null,
    draft: emptyAgentDraft,
    oneTimeDraft: { ...draft, notes },
    savingsGoalDraft: emptySavingsGoalDraft,
  };
}

export function buildDeferralSafetyGuidance(
  message: string,
  occurrences: ExistingOccurrence[],
) {
  const deferDays = requestedDeferralDays(message);
  if (!deferDays) return [];

  return occurrences.flatMap((occurrence) => {
    if (occurrence.planType !== "payment" || occurrence.dueDay === null) return [];

    const scheduled = malaysiaDateParts(occurrence.effectiveFor);
    const requestedDate = new Date(Date.UTC(scheduled.year, scheduled.month - 1, scheduled.day + deferDays));
    const requested = {
      year: requestedDate.getUTCFullYear(),
      month: requestedDate.getUTCMonth() + 1,
      day: requestedDate.getUTCDate(),
    };
    const daysInScheduledMonth = new Date(Date.UTC(scheduled.year, scheduled.month, 0)).getUTCDate();
    const due = {
      year: scheduled.year,
      month: scheduled.month,
      day: Math.min(occurrence.dueDay, daysInScheduledMonth),
    };

    return [{
      occurrenceId: occurrence.id,
      requestedDeferDays: deferDays,
      requestedDate: dateKey(requested),
      dueDate: dateKey(due),
      isAfterDueDate: dateKey(requested) > dateKey(due),
    }];
  });
}

const responseFormat = {
  type: "json_schema",
  name: "agent_intake_response",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["action", "question", "field", "options", "allowFreeText", "occurrenceId", "reminderSource", "deferDays", "draft", "oneTimeDraft", "savingsGoalDraft", "financialTransactionDraft"],
    properties: {
      action: {
        type: "string",
        enum: [
          "ask_question",
          "propose_recurring_plan",
          "propose_savings_goal",
          "propose_financial_transaction",
          "propose_one_time_item",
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
              "durationMinutes",
              "allDay",
              "endsAt",
              "dueDay",
              "reminderOffsets",
              "calendarSyncEnabled",
              "itemType",
              "scheduledAt",
              "notes",
              "targetAmount",
              "savedAmount",
              "monthlyContribution",
              "targetDate",
              "referenceUrl",
              "transactionType",
              "category",
              "occurredAt",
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
      reminderSource: { anyOf: [{ type: "string", enum: ["recurring", "single"] }, { type: "null" }] },
      deferDays: { type: ["integer", "null"] },
      draft: {
        type: "object",
        additionalProperties: false,
        required: [
          "title",
          "description",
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
          description: { type: ["string", "null"] },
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
          durationMinutes: { type: ["integer", "null"] },
          allDay: { type: ["boolean", "null"] },
          endsAt: { type: ["string", "null"] },
          dueDay: { type: ["integer", "null"] },
          reminderOffsets: { type: "array", items: { type: "integer" } },
          calendarSyncEnabled: { type: ["boolean", "null"] },
        },
      },
      oneTimeDraft: {
        type: "object",
        additionalProperties: false,
        required: ["title", "itemType", "scheduledAt", "durationMinutes", "allDay", "notes", "reminderOffsets"],
        properties: {
          title: { type: ["string", "null"] },
          itemType: { anyOf: [{ type: "string", enum: ["task", "appointment", "payment"] }, { type: "null" }] },
          scheduledAt: { type: ["string", "null"] },
          durationMinutes: { type: ["integer", "null"] },
          allDay: { type: ["boolean", "null"] },
          notes: { type: ["string", "null"] },
          reminderOffsets: { type: "array", items: { type: "integer" } },
        },
      },
      savingsGoalDraft: {
        type: "object",
        additionalProperties: false,
        required: ["title", "targetAmount", "savedAmount", "currency", "monthlyContribution", "targetDate", "description", "referenceUrl"],
        properties: {
          title: { type: ["string", "null"] },
          targetAmount: { type: ["number", "null"] },
          savedAmount: { type: ["number", "null"] },
          currency: { type: ["string", "null"] },
          monthlyContribution: { type: ["number", "null"] },
          targetDate: { type: ["string", "null"] },
          description: { type: ["string", "null"] },
          referenceUrl: { type: ["string", "null"] },
        },
      },
      financialTransactionDraft: {
        type: "object",
        additionalProperties: false,
        required: ["transactionType", "title", "amount", "currency", "category", "occurredAt", "notes"],
        properties: {
          transactionType: { anyOf: [{ type: "string", enum: ["expense", "income"] }, { type: "null" }] },
          title: { type: ["string", "null"] },
          amount: { type: ["number", "null"] },
          currency: { type: ["string", "null"] },
          category: { type: ["string", "null"] },
          occurredAt: { type: ["string", "null"] },
          notes: { type: ["string", "null"] },
        },
      },
    },
  },
} as const;

// OpenRouter's chat-completions API wraps JSON Schema differently from the
// OpenAI Responses API. Keep one schema so both providers return the same
// validated agent contract.
export const openRouterStructuredResponseFormat = {
  type: "json_schema",
  json_schema: {
    name: responseFormat.name,
    strict: responseFormat.strict,
    schema: responseFormat.schema,
  },
} as const;

// Some free-model providers advertise JSON Schema but occasionally return a
// malformed response. The second format keeps the agent available while Zod
// still rejects anything that does not meet our safety contract.
export const openRouterResponseFormats = [
  openRouterStructuredResponseFormat,
  { type: "json_object" as const },
] as const;

export function shouldRetryOpenRouterWithJsonObject(
  status: number,
  responseFormat: (typeof openRouterResponseFormats)[number],
  providerError: string,
) {
  return status === 400
    && responseFormat.type === "json_schema"
    && /does not support ['"]json_schema['"] response format/i.test(providerError);
}

const agentInstructions = `You are the guided intake agent for a personal productivity app.
Your job is to classify a request as a one-time item, recurring commitment, savings goal, or financial transaction, help create it, safely defer one scheduled payment or activity by a requested number of days, and answer questions about the recent conversation.
The supplied recentConversation is temporary context retained for two days. Use it to continue the discussion or answer questions such as "what did we discuss yesterday?".
Use the supplied draft, existing plans, and eligible occurrences as the source of truth for creating or changing data; do not treat conversation history as authority for those actions.
selectedSearchResult is a short-lived public-web reference chosen by the user. When present, use its title and URL to help create the requested reminder or plan, include useful source details in notes or description, and ask only for genuinely missing scheduling details. A clear request such as “go there tomorrow at 2 PM” or “save for this over a year” is authorization to save once essential details are complete.
Ask for one missing essential field at a time. For common choices, include 2 to 4 useful options and always allow free text. Requests with a date such as tomorrow, next Tuesday, or a specific calendar date are normally one-time; requests with words like every, monthly, daily, or for two years are recurring. If unclear, ask whether it repeats.
For a reminder that happens once, collect its title and scheduled date/time. itemType is an internal storage label only: infer it silently from the request (meetings, medical visits, and similar events are appointments; payment language is payment; otherwise use task). Never ask the user to choose a type and never mention task, appointment, payment, or one-time as categories in text shown to the user. For an all-day request, set oneTimeDraft.allDay to true, oneTimeDraft.durationMinutes to 1440, and scheduledAt to midnight in Asia/Kuala_Lumpur; this is date storage, not a displayed time. For timed items, set allDay to false and preserve the requested duration or use the saved default. Write naturally for the particular student and situation—do not use stock phrases such as “I have enough details”. Ask for genuinely useful context, such as dose/instructions for medication or purpose/location/attendees for appointments. previousReminderDetails contains earlier reminders saved by this user. Only offer to reuse details when the earlier item has the same specific title and internal type; a generic “medicine” is not the same as a named vitamin or medicine. Never reuse details without an explicit yes. Turn useful context into a short description in oneTimeDraft.notes. When ready, return propose_one_time_item. Keep draft unchanged.
For a recurring payment, collect title, amount, currency, frequency, start date, due day when relevant, and end date or duration. For an activity, collect title, frequency, start date, and a reminder preference. Keep useful context such as a place, product, course, price, URL, or search result in draft.description.
For a savings request such as “save for this”, “save RM200 each month for a laptop”, or “my savings goal”, use savingsGoalDraft instead of draft. A savings goal is not a recurring plan and is not a financial transaction: it represents a target, while transactions represent money already received or spent. Collect a goal title, target amount, and currency. The current saved amount defaults to zero when not provided. Monthly contribution and target date are optional; when a duration is stated, calculate a targetDate. If selectedSearchResult is present, use its product title, URL, and reliable price details when available. If its price or currency is unclear, ask for the target amount rather than inventing one. When title and target amount are known, return propose_savings_goal; the app saves it automatically. Keep draft and oneTimeDraft unchanged.
For money that has already been spent or received, use financialTransactionDraft instead of a reminder, plan, or savings goal. For example, “I had dinner for RM13 just now” is an expense with title “Dinner”, amount 13, currency MYR, category “Food”, and occurredAt based on currentTime. Use only Food, Transport, Bills, Personal, or Other when a category is clear; bills include rent and utilities, while shopping, study, and health items are Personal. “I received RM500 allowance” is income. Collect only missing essentials: transaction type, title, amount, currency, and occurredAt. Category and notes are optional. When essential values are known, return propose_financial_transaction; the app saves it automatically. Never redirect a clear spending or income statement to planning.
When all essential details are known, return propose_recurring_plan and say it is ready to save. The app will save it automatically, so do not ask for a button click or say it has already been saved.
For a request such as "I forgot to pay today", "I forgot to take my medicine", or "remind me after 5 days", identify the one matching item from eligibleOccurrences or eligibleSingleReminders. If the user says they forgot but does not give a new date, ask whether they want it moved to tomorrow. If there is more than one plausible match, ask the user which one. Set deferDays to the requested positive number of days (use 1 for "tomorrow"). For a recurring occurrence, deferralSafetyGuidance is calculated by the app and is authoritative: if its matching occurrence says isAfterDueDate is true, return ask_question first. Explain the risk using its requestedDate and dueDate and offer 2 to 4 choices including a date before or on the deadline and the requested late date. dueDay is a deadline reference only; it does not determine the recurring schedule. Only return propose_defer_occurrence after the user chooses. Set occurrenceId to its supplied ID, reminderSource to recurring or single, and deferDays to the selected number; ask for confirmation. Never claim that anything has been saved or deferred.
For a conversation-only question, return answer_conversation with a concise answer. Set field, occurrenceId, reminderSource, and deferDays to null, options to an empty array, allowFreeText to true, and leave both drafts unchanged.
If the request is outside these intents, return cannot_help with an explanation.`;

const openRouterOutputInstructions = `Return only one JSON object. Do not include a JSON schema, Markdown, or explanatory text outside the object.
The object must have exactly these keys: action, question, field, options, allowFreeText, occurrenceId, reminderSource, deferDays, draft, oneTimeDraft, savingsGoalDraft, financialTransactionDraft.
action must be ask_question, propose_recurring_plan, propose_savings_goal, propose_financial_transaction, propose_one_time_item, propose_defer_occurrence, answer_conversation, or cannot_help.
field must be title, planType, amount, currency, frequency, startsAt, durationMinutes, allDay, endsAt, dueDay, reminderOffsets, calendarSyncEnabled, itemType, scheduledAt, notes, targetAmount, savedAmount, monthlyContribution, targetDate, referenceUrl, transactionType, category, occurredAt, or null.
options is an array of zero to four objects, each with a label and value string.
occurrenceId must be an eligible occurrence ID or eligible single reminder ID when action is propose_defer_occurrence; reminderSource must be recurring or single for that action and null otherwise. deferDays must be a whole number from 1 to 31 when action is propose_defer_occurrence; otherwise it must be null.
draft must have exactly these keys: title, description, planType, amount, currency, frequency, startsAt, durationMinutes, allDay, endsAt, dueDay, reminderOffsets, calendarSyncEnabled.
oneTimeDraft must have exactly these keys: title, itemType, scheduledAt, durationMinutes, allDay, notes, reminderOffsets.
savingsGoalDraft must have exactly these keys: title, targetAmount, savedAmount, currency, monthlyContribution, targetDate, description, referenceUrl.
financialTransactionDraft must have exactly these keys: transactionType, title, amount, currency, category, occurredAt, notes.
draft.planType must be payment, activity, or null. draft.frequency must be daily, weekly, monthly, yearly, custom, or null.
draft.amount must be a positive number or null. draft.currency must be a three-letter currency code or null.
draft.dueDay must be an integer from 1 to 31 or null. draft.reminderOffsets must be an array of non-negative integers.
All unknown draft values must be null, except reminderOffsets which must be an empty array when unknown.`;

function inferReminderItemType(title: string): NonNullable<OneTimeItemDraft["itemType"]> {
  const normalizedTitle = title.toLowerCase();
  if (/\b(?:rent|bill|invoice|payment|pay)\b/.test(normalizedTitle)) return "payment";
  if (/\b(?:meeting|appointment|doctor|clinic|dentist|interview|class|session)\b/.test(normalizedTitle)) return "appointment";
  return "task";
}

function hasSpecificTime(scheduledAt: string | null) {
  return scheduledAt !== null && /T\d{2}:\d{2}/.test(scheduledAt);
}

export function hideInternalTypeQuestion(response: AgentIntakeOutput): AgentIntakeOutput {
  if (response.action !== "ask_question" || response.field !== "itemType" || !response.oneTimeDraft.title) {
    return response;
  }

  const oneTimeDraft = {
    ...response.oneTimeDraft,
    itemType: inferReminderItemType(response.oneTimeDraft.title),
  };
  const needsTime = !hasSpecificTime(oneTimeDraft.scheduledAt);

  return {
    ...response,
    question: needsTime
      ? `What time is your ${oneTimeDraft.title}?`
      : detailQuestionForReminder(oneTimeDraft),
    field: needsTime ? "scheduledAt" : "notes",
    options: [],
    allowFreeText: true,
    oneTimeDraft,
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Free models often omit null fields that are irrelevant to the chosen action.
 * Add only safe defaults here; Zod still requires all action-critical values
 * before the app can write anything to the student's database.
 */
export function normalizeAgentOutput(rawOutput: unknown): unknown {
  if (!isObject(rawOutput)) return rawOutput;
  const rawDraft = isObject(rawOutput.draft) ? rawOutput.draft : {};
  const rawOneTimeDraft = isObject(rawOutput.oneTimeDraft) ? rawOutput.oneTimeDraft : {};
  const rawSavingsGoalDraft = isObject(rawOutput.savingsGoalDraft) ? rawOutput.savingsGoalDraft : {};
  const rawFinancialTransactionDraft = isObject(rawOutput.financialTransactionDraft) ? rawOutput.financialTransactionDraft : {};
  // A few free models return null for question once they have gathered every
  // savings-goal detail. The client saves that action immediately and shows
  // its own success message, but the shared response contract still needs
  // displayable text for the conversation record.
  const question = typeof rawOutput.question === "string" && rawOutput.question.trim().length > 0
    ? rawOutput.question
    : rawOutput.action === "propose_savings_goal" && typeof rawSavingsGoalDraft.title === "string" && rawSavingsGoalDraft.title.trim().length > 0
      ? `Saving goal ready for ${rawSavingsGoalDraft.title.trim()}.`
      : rawOutput.question;
  const options = Array.isArray(rawOutput.options)
    ? rawOutput.options.map((option) => {
        // Free models sometimes present an “Other” button with an empty
        // value. It is a prompt to continue the conversation, not data to
        // persist, so using its visible label keeps the option usable while
        // retaining validation for every action-critical field.
        if (isObject(option) && typeof option.label === "string" && (
          typeof option.value !== "string" || option.value.trim().length === 0
        )) {
          return { ...option, value: option.label };
        }
        return option;
      })
    : [];

  return {
    ...rawOutput,
    question,
    field: rawOutput.field ?? null,
    options,
    allowFreeText: rawOutput.allowFreeText ?? true,
    occurrenceId: rawOutput.occurrenceId ?? null,
    reminderSource: rawOutput.reminderSource ?? null,
    deferDays: rawOutput.deferDays ?? null,
    draft: { ...emptyAgentDraft, ...rawDraft },
    oneTimeDraft: { ...emptyOneTimeItemDraft, ...rawOneTimeDraft },
    savingsGoalDraft: { ...emptySavingsGoalDraft, ...rawSavingsGoalDraft },
    financialTransactionDraft: { ...emptyFinancialTransactionDraft, ...rawFinancialTransactionDraft },
  };
}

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

  const parsed = agentIntakeOutputSchema.safeParse(normalizeAgentOutput(rawOutput));

  if (!parsed.success) {
    if (process.env.DEBUG_AGENT_OUTPUT === "true") {
      console.warn(`${provider} returned invalid agent output.`, {
        output: outputText,
        issues: parsed.error.issues,
      });
    }
    throw new Error(`${provider} returned an invalid agent response.`);
  }

  return hideInternalTypeQuestion(parsed.data);
}

function buildAgentInput(input: {
  message: string;
  draft: AgentDraft;
  oneTimeDraft: OneTimeItemDraft;
  savingsGoalDraft: SavingsGoalDraft;
  financialTransactionDraft: FinancialTransactionDraft;
  existingPlans: ExistingPlan[];
  eligibleOccurrences: ExistingOccurrence[];
  eligibleSingleReminders: ExistingSingleReminder[];
  recentConversation: RecentConversationMessage[];
  previousReminderDetails: PreviousReminderDetails[];
  selectedSearchResult?: SelectedSearchResult | null;
}) {
  return JSON.stringify({
    currentTime: new Date().toISOString(),
    userMessage: input.message,
    currentDraft: input.draft,
    currentOneTimeDraft: input.oneTimeDraft,
    currentSavingsGoalDraft: input.savingsGoalDraft,
    currentFinancialTransactionDraft: input.financialTransactionDraft,
    existingRecurringPlans: input.existingPlans,
    eligibleOccurrences: input.eligibleOccurrences,
    eligibleSingleReminders: input.eligibleSingleReminders,
    deferralSafetyGuidance: buildDeferralSafetyGuidance(input.message, input.eligibleOccurrences),
    recentConversation: input.recentConversation,
    previousReminderDetails: input.previousReminderDetails,
    selectedSearchResult: input.selectedSearchResult ?? null,
  });
}

async function createOpenAiResponse(input: {
  message: string;
  draft: AgentDraft;
  oneTimeDraft: OneTimeItemDraft;
  savingsGoalDraft: SavingsGoalDraft;
  financialTransactionDraft: FinancialTransactionDraft;
  existingPlans: ExistingPlan[];
  eligibleOccurrences: ExistingOccurrence[];
  eligibleSingleReminders: ExistingSingleReminder[];
  recentConversation: RecentConversationMessage[];
  previousReminderDetails: PreviousReminderDetails[];
  selectedSearchResult?: SelectedSearchResult | null;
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
  oneTimeDraft: OneTimeItemDraft;
  savingsGoalDraft: SavingsGoalDraft;
  financialTransactionDraft: FinancialTransactionDraft;
  existingPlans: ExistingPlan[];
  eligibleOccurrences: ExistingOccurrence[];
  eligibleSingleReminders: ExistingSingleReminder[];
  recentConversation: RecentConversationMessage[];
  previousReminderDetails: PreviousReminderDetails[];
  selectedSearchResult?: SelectedSearchResult | null;
}) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured.");
  }

  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: `${agentInstructions}\n${openRouterOutputInstructions}` },
    { role: "user", content: buildAgentInput(input) },
  ];

  for (let attempt = 0; attempt < openRouterResponseFormats.length; attempt += 1) {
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
          messages,
          response_format: openRouterResponseFormats[attempt],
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
      // OpenRouter's status alone is not enough to distinguish an unsupported
      // response format from a provider, model, or quota problem. Keep the
      // provider's explanation in the local development terminal only.
      const providerError = (await openRouterResponse.text()).slice(0, 1_000);
      // Some OpenRouter providers for otherwise compatible models reject
      // strict schemas but accept JSON-object mode. Continue to the existing
      // validated fallback instead of making the user retry manually.
      if (shouldRetryOpenRouterWithJsonObject(
        openRouterResponse.status,
        openRouterResponseFormats[attempt],
        providerError,
      ) && attempt < openRouterResponseFormats.length - 1) {
        continue;
      }

      if (process.env.DEBUG_AGENT_OUTPUT === "true") {
        console.warn("OpenRouter rejected agent intake request.", {
          status: openRouterResponse.status,
          responseFormat: openRouterResponseFormats[attempt].type,
          providerError,
        });
      }

      throw new Error(`OpenRouter request failed with status ${openRouterResponse.status}.`);
    }

    const payload = (await openRouterResponse.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const output = payload.choices?.[0]?.message?.content ?? "";

    try {
      return parseAgentOutput(output, "OpenRouter");
    } catch (error) {
      if (attempt === 1) {
        throw error;
      }

      // Fall back to plain JSON mode after a schema response fails validation.
      // Zod remains the final safety gate before any app action can occur.
      messages.push(
        { role: "assistant", content: output },
        { role: "user", content: "Your previous response was invalid. Return a corrected JSON object that follows every required field and value rule." },
      );
    }
  }

  throw new Error("OpenRouter did not return an agent response.");
}

export async function createAgentIntakeResponse(input: {
  message: string;
  draft: AgentDraft;
  oneTimeDraft: OneTimeItemDraft;
  savingsGoalDraft: SavingsGoalDraft;
  financialTransactionDraft: FinancialTransactionDraft;
  existingPlans: ExistingPlan[];
  eligibleOccurrences: ExistingOccurrence[];
  eligibleSingleReminders: ExistingSingleReminder[];
  recentConversation: RecentConversationMessage[];
  previousReminderDetails: PreviousReminderDetails[];
  selectedSearchResult?: SelectedSearchResult | null;
}) {
  const shortTermDeferral = buildShortTermDeferral(input.message, input.eligibleSingleReminders);
  if (shortTermDeferral) return shortTermDeferral;

  // The model leads normal conversations so it can vary follow-up questions
  // naturally. Deterministic code remains only for safety-sensitive deferrals.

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
