import { describe, expect, it } from "vitest";

import {
  agentIntakeOutputSchema,
  buildDeferralSafetyGuidance,
  buildClearOneTimeReminder,
  completePendingReminderDetails,
  emptyAgentDraft,
  emptyOneTimeItemDraft,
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
      deferDays: null,
      draft: { ...emptyAgentDraft, title: "Rent", planType: "payment" },
      oneTimeDraft: emptyOneTimeItemDraft,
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
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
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
      deferDays: 1,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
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
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
    });

    expect(result.success).toBe(true);
  });

  it("flags a requested payment deferral that would pass the due date", () => {
    expect(buildDeferralSafetyGuidance("Remind me after 5 days", [{
      id: "123e4567-e89b-12d3-a456-426614174000",
      title: "Rent",
      planType: "payment",
      scheduledFor: "2026-11-01T00:00:00+08:00",
      effectiveFor: "2026-11-01T00:00:00+08:00",
      status: "scheduled",
      dueDay: 5,
    }])).toEqual([{
      occurrenceId: "123e4567-e89b-12d3-a456-426614174000",
      requestedDeferDays: 5,
      requestedDate: "2026-11-06",
      dueDate: "2026-11-05",
      isAfterDueDate: true,
    }]);
  });

  it("asks which medication to include after recognizing a medicine reminder", () => {
    expect(buildClearOneTimeReminder("remind me take a med later 5 pm", new Date("2026-10-04T03:00:00.000Z")))
      .toMatchObject({
        action: "ask_question",
        question: "Which medication should I include in the reminder?",
        oneTimeDraft: {
          title: "take a med",
          itemType: "task",
          scheduledAt: "2026-10-04T17:00:00+08:00",
        },
      });
  });

  it("uses the user's answer as reminder detail before proposing the save", () => {
    expect(completePendingReminderDetails({
      title: "take a med", itemType: "task", scheduledAt: "2026-10-04T17:00:00+08:00", notes: null, reminderOffsets: [0],
    }, "Panadol")).toMatchObject({
      action: "propose_one_time_item",
      oneTimeDraft: { notes: "Panadol" },
    });
  });
});
