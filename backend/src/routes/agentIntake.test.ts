import { describe, expect, it } from "vitest";

import {
  agentIntakeOutputSchema,
  emptyAgentDraft,
} from "../lib/agentIntake.js";

describe("agent intake response", () => {
  it("accepts a question with selectable options", () => {
    const result = agentIntakeOutputSchema.safeParse({
      action: "ask_question",
      question: "How often do you pay rent?",
      field: "frequency",
      options: [
        { label: "Monthly", value: "monthly" },
        { label: "Weekly", value: "weekly" },
        { label: "Other", value: "other" },
      ],
      allowFreeText: true,
      occurrenceId: null,
      draft: { ...emptyAgentDraft, title: "Rent", planType: "payment" },
    });

    expect(result.success).toBe(true);
  });

  it("rejects an option without a value", () => {
    const result = agentIntakeOutputSchema.safeParse({
      action: "ask_question",
      question: "How often?",
      field: "frequency",
      options: [{ label: "Monthly" }],
      allowFreeText: true,
      occurrenceId: null,
      draft: emptyAgentDraft,
    });

    expect(result.success).toBe(false);
  });

  it("accepts a confirmed deferral proposal for one occurrence", () => {
    const result = agentIntakeOutputSchema.safeParse({
      action: "propose_defer_occurrence",
      question: "Defer your rent payment to tomorrow?",
      field: null,
      options: [],
      allowFreeText: false,
      occurrenceId: "123e4567-e89b-12d3-a456-426614174000",
      draft: emptyAgentDraft,
    });

    expect(result.success).toBe(true);
  });

  it("accepts a conversation-only answer without a proposed data change", () => {
    const result = agentIntakeOutputSchema.safeParse({
      action: "answer_conversation",
      question: "Yesterday, we discussed setting up your monthly rent plan.",
      field: null,
      options: [],
      allowFreeText: true,
      occurrenceId: null,
      draft: emptyAgentDraft,
    });

    expect(result.success).toBe(true);
  });
});
