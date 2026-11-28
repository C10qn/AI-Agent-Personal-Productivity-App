import { describe, expect, it } from "vitest";

import {
  agentIntakeOutputSchema,
  buildDeferralSafetyGuidance,
  buildClearOneTimeReminder,
  buildShortTermDeferral,
  completePendingReminderDetails,
  emptyAgentDraft,
  emptySavingsGoalDraft,
  emptyOneTimeItemDraft,
  hideInternalTypeQuestion,
  openRouterStructuredResponseFormat,
  openRouterResponseFormats,
  normalizeAgentOutput,
  shouldRetryOpenRouterWithJsonObject,
} from "../lib/agentIntake.js";
import {
  asksForTodaySchedule,
  asksForFinanceSummary,
  buildFinanceSummaryAnswer,
  buildTodayScheduleAnswer,
  hasPendingOneTimeIntake,
  hasPendingProductivityFollowUp,
  selectedSearchResultFromMessage,
} from "./agentIntake.js";

describe("agent intake response", () => {
  it("uses OpenRouter's JSON Schema response format for structured agent actions", () => {
    expect(openRouterStructuredResponseFormat).toMatchObject({
      type: "json_schema",
      json_schema: { name: "agent_intake_response", strict: true },
    });
  });

  it("keeps a JSON-mode fallback for imperfect free-model schema support", () => {
    expect(openRouterResponseFormats.map((format) => format.type)).toEqual(["json_schema", "json_object"]);
  });

  it("retries JSON-object mode when an OpenRouter provider rejects strict schemas", () => {
    expect(shouldRetryOpenRouterWithJsonObject(
      400,
      openRouterStructuredResponseFormat,
      "Model does not support 'json_schema' response format. Supported formats: json_object.",
    )).toBe(true);
    expect(shouldRetryOpenRouterWithJsonObject(
      429,
      openRouterStructuredResponseFormat,
      "Rate limited",
    )).toBe(false);
  });

  it("fills harmless omitted fields from a free-model proposal before validation", () => {
    const normalized = normalizeAgentOutput({
      action: "propose_one_time_item",
      question: "I will remind you about your appointment tomorrow at 10 AM.",
      draft: {},
      oneTimeDraft: {
        title: "doctor appointment",
        itemType: "appointment",
        scheduledAt: "2026-10-08T10:00:00+08:00",
        notes: "Dermatology consultation at Klinik Kesihatan Shah Alam.",
      },
    });

    expect(agentIntakeOutputSchema.safeParse(normalized).success).toBe(true);
  });

  it("preserves all-day intent through the agent intake contract", () => {
    const normalized = normalizeAgentOutput({
      action: "propose_one_time_item",
      question: "I’ll add Submit Capstone Chapter 4 as an all-day task.",
      draft: {},
      oneTimeDraft: {
        title: "Submit Capstone Chapter 4",
        itemType: "task",
        scheduledAt: "2026-11-20T00:00:00+08:00",
        durationMinutes: 1_440,
        allDay: true,
        notes: null,
      },
    });

    const parsed = agentIntakeOutputSchema.parse(normalized);
    expect(parsed.oneTimeDraft).toMatchObject({ durationMinutes: 1_440, allDay: true });
  });

  it("keeps a place reply inside an in-progress appointment intake", () => {
    expect(hasPendingOneTimeIntake({
      title: "doctor appointment",
      scheduledAt: "2026-10-08T10:00:00+08:00",
      notes: null,
    })).toBe(true);
    expect(hasPendingOneTimeIntake({
      title: "doctor appointment",
      scheduledAt: "2026-10-08T10:00:00+08:00",
      notes: "Dermatology at Sunway Medical Centre",
    })).toBe(false);
  });

  it("keeps an appointment-detail reply in the planning flow even if notes were already extracted", () => {
    expect(hasPendingProductivityFollowUp([
      { role: "user", content: "I have a doctor appointment tomorrow at 10 AM." },
      { role: "agent", content: "Would you like to add any details such as the clinic name or purpose for this doctor appointment?" },
      { role: "user", content: "Dermatology consultation at Klinik Kesihatan Shah Alam." },
    ])).toBe(true);
  });

  it("links a follow-up pronoun to the newest web search instead of older conversation", () => {
    const macbook = {
      title: "Buy MacBook Air - Apple (MY)",
      url: "https://www.apple.com/my/macbook-air/",
      excerpt: "MacBook Air pricing",
    };
    expect(selectedSearchResultFromMessage("I want to save for this over one year.", [macbook]))
      .toEqual(macbook);
  });

  it("answers today's schedule directly from database records", () => {
    const now = new Date("2026-10-07T01:00:00.000Z");
    expect(asksForTodaySchedule("What reminders do I have today?")).toBe(true);
    const answer = buildTodayScheduleAnswer([
      { title: "Pay rent", effectiveFor: "2026-10-07T01:00:00.000Z" },
      { title: "Tomorrow's class", effectiveFor: "2026-10-08T01:00:00.000Z" },
    ], [
      { title: "Take vitamin D", scheduledAt: "2026-10-07T08:00:00.000Z" },
    ], now);

    expect(answer).toContain("Your schedule for today:\n\n");
    expect(answer).toContain("9:00 AM\nPay rent");
    expect(answer).toContain("4:00 PM\nTake vitamin D");
    expect(answer).not.toContain("Tomorrow's class");
  });

  it("answers this month's food spending only from saved transactions", () => {
    expect(asksForFinanceSummary("How much did I spend on food this month?")).toBe(true);
    expect(buildFinanceSummaryAnswer("How much did I spend on food this month?", [
      { transaction_type: "expense", amount: "13", currency: "MYR", category: "Food" },
      { transaction_type: "expense", amount: "25", currency: "MYR", category: "Transport" },
      { transaction_type: "income", amount: "500", currency: "MYR", category: "Allowance" },
    ])).toBe("Your recorded food spending for this month:\n\nMYR 13");
  });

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
      savingsGoalDraft: emptySavingsGoalDraft,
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
      savingsGoalDraft: emptySavingsGoalDraft,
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
      reminderSource: "recurring",
      deferDays: 1,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
      savingsGoalDraft: emptySavingsGoalDraft,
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
      savingsGoalDraft: emptySavingsGoalDraft,
    });

    expect(result.success).toBe(true);
  });

  it("accepts a product-backed savings goal separately from recurring plans", () => {
    const result = agentIntakeOutputSchema.safeParse({
      action: "propose_savings_goal",
      question: "I can set up your MacBook savings goal.",
      field: null,
      options: [],
      allowFreeText: true,
      occurrenceId: null,
      reminderSource: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
      savingsGoalDraft: {
        title: "MacBook Pro",
        targetAmount: 7999,
        savedAmount: 0,
        currency: "MYR",
        monthlyContribution: 300,
        targetDate: "2027-10-01",
        description: "Product selected from web research.",
        referenceUrl: "https://www.apple.com/my/macbook-pro/",
      },
    });

    expect(result.success).toBe(true);
  });

  it("accepts an immediate expense transaction from conversational intake", () => {
    const result = agentIntakeOutputSchema.safeParse(normalizeAgentOutput({
      action: "propose_financial_transaction",
      question: "I’ll record that dinner expense.",
      field: null,
      options: [],
      allowFreeText: true,
      occurrenceId: null,
      reminderSource: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
      savingsGoalDraft: emptySavingsGoalDraft,
      financialTransactionDraft: {
        transactionType: "expense",
        title: "Dinner",
        amount: 13,
        currency: "MYR",
        category: "Food",
        occurredAt: "2026-10-08T12:00:00.000Z",
        notes: null,
      },
    }));

    expect(result.success).toBe(true);
    if (result.success) expect(result.data.financialTransactionDraft).toMatchObject({
      transactionType: "expense", title: "Dinner", amount: 13, currency: "MYR",
    });
  });

  it("accepts a savings-goal target question from the free model", () => {
    const result = agentIntakeOutputSchema.safeParse({
      action: "ask_question",
      question: "What's your target amount for the iPhone 16?",
      field: "targetAmount",
      options: [
        { label: "RM 3,000", value: "3000" },
        { label: "Other", value: "other" },
      ],
      allowFreeText: true,
      occurrenceId: null,
      reminderSource: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
      savingsGoalDraft: emptySavingsGoalDraft,
    });

    expect(result.success).toBe(true);
  });

  it("repairs an empty free-text option value in a savings-goal question", () => {
    const normalized = normalizeAgentOutput({
      action: "ask_question",
      question: "What's your target amount in MYR for the iPhone 16?",
      field: "targetAmount",
      options: [{ label: "Other - enter exact amount", value: "" }],
      allowFreeText: true,
      occurrenceId: null,
      reminderSource: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
      savingsGoalDraft: {
        title: "iPhone 16",
        targetAmount: null,
        savedAmount: 0,
        currency: "MYR",
        monthlyContribution: null,
        targetDate: "2027-11-01",
        description: "Based on Apple pricing.",
        referenceUrl: "https://www.apple.com/shop/buy-iphone/iphone-16",
      },
    });
    const result = agentIntakeOutputSchema.safeParse(normalized);

    expect(result.success).toBe(true);
    if (result.success) expect(result.data.options[0].value).toBe("Other - enter exact amount");
  });

  it("repairs a null free-model question when a savings goal is ready to save", () => {
    const normalized = normalizeAgentOutput({
      action: "propose_savings_goal",
      question: null,
      field: null,
      options: [],
      allowFreeText: true,
      occurrenceId: null,
      reminderSource: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: emptyOneTimeItemDraft,
      savingsGoalDraft: {
        title: "iPhone 16",
        targetAmount: 4499,
        savedAmount: 0,
        currency: "MYR",
        monthlyContribution: null,
        targetDate: "2027-10-08",
        description: "Save for the iPhone 16 over one year.",
        referenceUrl: "https://www.apple.com/shop/buy-iphone/iphone-16",
      },
    });
    const result = agentIntakeOutputSchema.safeParse(normalized);

    expect(result.success).toBe(true);
    if (result.success) expect(result.data.question).toBe("Saving goal ready for iPhone 16.");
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

  it("asks naturally for useful medication details", () => {
    expect(buildClearOneTimeReminder("remind me take a med later 5 pm", new Date("2026-10-04T03:00:00.000Z")))
      .toMatchObject({
        action: "ask_question",
        question: "What dose are you taking, and should I note any instructions such as after breakfast?",
        oneTimeDraft: {
          title: "take a med",
          itemType: "task",
          scheduledAt: "2026-10-04T17:00:00+08:00",
        },
      });
  });

  it("recognizes a vitamin reminder next Monday and offers to reuse its details", () => {
    const previousDetails = [{
      title: "take vitamin D",
      itemType: "task" as const,
      notes: "Medication details: 1000 IU after breakfast.",
      scheduledAt: "2026-10-08T08:00:00+08:00",
    }];

    expect(buildClearOneTimeReminder(
      "Remind me to take vitamin D next Monday at 8 AM.",
      new Date("2026-10-07T03:00:00.000Z"),
      previousDetails,
    )).toMatchObject({
      action: "ask_question",
      question: "I found a previous take vitamin D with these details: “Medication details: 1000 IU after breakfast.”. Is this the same kind of reminder?",
      oneTimeDraft: { scheduledAt: "2026-10-12T08:00:00+08:00" },
    });
  });

  it("turns the user's answer into a helpful reminder description before proposing the save", () => {
    expect(completePendingReminderDetails({
      title: "take a med", itemType: "task", scheduledAt: "2026-10-04T17:00:00+08:00", durationMinutes: 60, allDay: false, notes: null, reminderOffsets: [0],
    }, "Panadol")).toMatchObject({
      action: "propose_one_time_item",
      oneTimeDraft: { notes: "Medication details: Panadol" },
    });
  });

  it("asks for an appointment purpose and location", () => {
    expect(buildClearOneTimeReminder("I have a doctor appointment tomorrow at 10 AM.", new Date("2026-10-04T03:00:00.000Z")))
      .toMatchObject({
        action: "ask_question",
        question: "What is the appointment for, and where will it be?",
        oneTimeDraft: { title: "doctor appointment", itemType: "appointment" },
      });
  });

  it("offers to reuse matching saved appointment details before asking again", () => {
    const previousDetails = [{
      title: "doctor appointment",
      itemType: "appointment" as const,
      notes: "Appointment details: Dermatology consultation at City Clinic.",
      scheduledAt: "2026-09-10T10:00:00+08:00",
    }];
    const response = buildClearOneTimeReminder(
      "I have a doctor appointment tomorrow at 10 AM.",
      new Date("2026-10-04T03:00:00.000Z"),
      previousDetails,
    );

    expect(response).toMatchObject({
      action: "ask_question",
      question: "I found a previous doctor appointment with these details: “Appointment details: Dermatology consultation at City Clinic.”. Is this the same kind of appointment?",
      options: [{ label: "Yes, use these details" }, { label: "No, add new details" }],
    });

    expect(completePendingReminderDetails(response?.oneTimeDraft ?? emptyOneTimeItemDraft, "Yes, use these details", previousDetails))
      .toMatchObject({
        action: "propose_one_time_item",
        oneTimeDraft: { notes: "Appointment details: Dermatology consultation at City Clinic." },
      });
  });

  it("silently infers a meeting type instead of asking the user to classify it", () => {
    expect(hideInternalTypeQuestion({
      action: "ask_question",
      question: "Is this a task or appointment?",
      field: "itemType",
      options: [{ label: "Task", value: "task" }, { label: "Appointment", value: "appointment" }],
      allowFreeText: true,
      occurrenceId: null,
      deferDays: null,
      draft: emptyAgentDraft,
      oneTimeDraft: { title: "meeting", itemType: null, scheduledAt: null, durationMinutes: null, allDay: null, notes: null, reminderOffsets: [] },
      savingsGoalDraft: emptySavingsGoalDraft,
    })).toMatchObject({
      question: "What time is your meeting?",
      field: "scheduledAt",
      options: [],
      oneTimeDraft: { itemType: "appointment" },
    });
  });

  it("asks before moving a forgotten short-term reminder, then proposes tomorrow", () => {
    const reminders = [{
      id: "123e4567-e89b-12d3-a456-426614174000",
      title: "Take medicine",
      scheduledAt: "2026-10-04T17:00:00+08:00",
      status: "scheduled",
    }];

    expect(buildShortTermDeferral("I forgot to take my medicine today", reminders)).toMatchObject({
      action: "ask_question",
      question: "I found your reminder for Take medicine. Would you like me to move it to tomorrow?",
    });
    expect(buildShortTermDeferral("Move Take medicine to tomorrow", reminders)).toMatchObject({
      action: "propose_defer_occurrence",
      occurrenceId: "123e4567-e89b-12d3-a456-426614174000",
      reminderSource: "single",
      deferDays: 1,
    });
  });
});
