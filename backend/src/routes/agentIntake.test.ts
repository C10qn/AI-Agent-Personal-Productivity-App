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
      draft: emptyAgentDraft,
    });

    expect(result.success).toBe(false);
  });
});
