import { describe, expect, it } from "vitest";

import { appendToolExchange, coachReadOnlyActionMessage, extractFunctionCalls, extractOutputText, formatAgendaAnswer, formatCoachAgendaBriefing, formatCoachFinanceBriefing, formatUnambiguousAgendaEndTimeAnswer, inferImmediateExpense, isDirectAgendaRequest, localSearchQuery, malaysiaNowContext, needsConversationContext, personalContextAnswer, recentScheduleMoveTime, savedScheduleMessage, shouldAbandonPendingAction, shouldUseDirectWebSearch } from "./openAiOrchestrator.js";
import { openAiFunctionTools } from "./openAiFunctionTools.js";
import { pendingDeleteActionSchema } from "./pendingActionStore.js";
import { agendaWindowForMessage, selectSqlRagTools } from "./sqlRagContext.js";

describe("OpenAI agent orchestrator boundaries", () => {
  it("extracts only complete Responses function calls", () => {
    expect(extractFunctionCalls({ output: [
      { type: "message", content: [] },
      { type: "function_call", call_id: "call_1", name: "get_finance_summary", arguments: "{}" },
      { type: "function_call", name: "bad", arguments: "{}" },
    ] })).toEqual([{ type: "function_call", call_id: "call_1", name: "get_finance_summary", arguments: "{}" }]);
  });

  it("reads assistant text from the raw Responses message payload", () => {
    expect(extractOutputText({ output: [
      { type: "reasoning", content: [] },
      { type: "message", content: [{ type: "output_text", text: "Your agenda is clear today." }] },
    ] })).toBe("Your agenda is clear today.");
  });

  it("continues a non-stored tool response by carrying the exchange forward", () => {
    const initialInput = [{ role: "user", content: "What is my agenda?" }];
    const response = { output: [{ type: "function_call", call_id: "call_1", name: "get_today_agenda", arguments: "{}" }] };
    const toolOutputs = [{ type: "function_call_output", call_id: "call_1", output: "{\"ok\":true}" }];

    expect(appendToolExchange(initialInput, response, toolOutputs)).toEqual([
      ...initialInput,
      ...response.output,
      ...toolOutputs,
    ]);
  });

  it("only exposes allow-listed functions to OpenAI", () => {
    const names = openAiFunctionTools.map((tool) => tool.name);
    expect(names).toContain("create_financial_transaction");
    expect(names).toContain("create_schedule_item");
    expect(names).toContain("ask_follow_up");
    expect(names).toContain("search_web");
    expect(names).toContain("cancel_recurring_plan");
    expect(names).toContain("cancel_recurring_occurrence");
    expect(names).toContain("delete_financial_transaction");
    expect(names).toContain("delete_savings_goal");
    expect(names).not.toContain("archive_savings_goal");
    expect(names).not.toContain("run_sql");
  });

  it("allows confirmed savings-goal deletion but rejects the retired archive action", () => {
    const action = {
      id: "11111111-1111-4111-8111-111111111111",
      summary: "Delete the Laptop savings goal",
    };

    expect(pendingDeleteActionSchema.safeParse({
      ...action,
      operation: "delete_savings_goal",
    }).success).toBe(true);
    expect(pendingDeleteActionSchema.safeParse({
      ...action,
      operation: "archive_savings_goal",
    }).success).toBe(false);
  });

  it("selects least-privilege SQL-RAG reads for personal questions", () => {
    const finance = selectSqlRagTools("What did I spend this month?", new Date("2026-10-15T00:00:00.000Z"));
    const agenda = selectSqlRagTools("What is my agenda today?", new Date("2026-10-15T00:00:00.000Z"));
    expect(finance).toContainEqual({ tool: "get_finance_summary", input: {} });
    expect(agenda).toContainEqual(expect.objectContaining({ tool: "get_today_agenda" }));
  });

  it("answers a plain agenda request from one verified agenda snapshot", () => {
    expect(isDirectAgendaRequest("What's on my agenda today?")).toBe(true);
    expect(isDirectAgendaRequest("What time can I have lunch today?")).toBe(false);
    expect(formatAgendaAnswer({ items: [] })).toContain("no items on your agenda today");
    expect(formatAgendaAnswer({ items: [{ title: "Lunch", effectiveFor: "2026-11-09T04:00:00.000Z", durationMinutes: 60 }] }))
      .toContain("Lunch");
  });

  it("answers an end-time follow-up only when the verified agenda has one timed item", () => {
    expect(formatUnambiguousAgendaEndTimeAnswer({
      items: [
        { title: "Submit report", allDay: true },
        { title: "Exercise", effectiveFor: "2026-12-07T09:00:00.000Z", durationMinutes: 60 },
      ],
    })).toBe("Exercise ends at 6:00 pm today.");
    expect(formatUnambiguousAgendaEndTimeAnswer({
      items: [
        { title: "Class", effectiveFor: "2026-12-07T03:00:00.000Z", durationMinutes: 60 },
        { title: "Exercise", effectiveFor: "2026-12-07T09:00:00.000Z", durationMinutes: 60 },
      ],
    })).toBeNull();
  });

  it("preserves the latest saved item's Malaysia-local date for an unambiguous move follow-up", () => {
    const item = {
      id: "da5ca76b-8c5a-4c0f-b506-825c4b74aeaf",
      title: "Context QA session",
      scheduledAt: "2026-12-08T07:00:00.000Z",
      reminderOffsets: [],
    };
    expect(recentScheduleMoveTime("Move it to 4 pm.", item)).toBe("2026-12-08T16:00:00+08:00");
    expect(recentScheduleMoveTime("Move it to tomorrow at 4 pm.", item)).toBeNull();
  });

  it("builds a Plan Coach briefing from the verified agenda without a model call", () => {
    expect(formatCoachAgendaBriefing("plan", {
      items: [{ title: "Database Systems quiz" }, { title: "Submit Capstone Chapter 4" }],
    })).toContain("Database Systems quiz");
    expect(formatCoachAgendaBriefing("end_of_day", { items: [] })).toContain("agenda is clear");
  });

  it("builds a Finance Coach briefing from the verified finance summary", () => {
    const briefing = formatCoachFinanceBriefing("finance", {
      profile: { availableBalance: 800, currency: "MYR" },
      coach: { configured: true, currency: "MYR", monthlyRemainder: 300, dailyGuide: 20, feasible: true },
      savingsGoals: [],
    });
    expect(briefing).toContain("MYR 800");
    expect(briefing).toContain("MYR 300");
    expect(formatCoachFinanceBriefing("goals", {
      profile: { availableBalance: 800, currency: "MYR" }, coach: { currency: "MYR" },
      savingsGoals: [{ title: "New laptop", savedAmount: 200, targetAmount: 3000, currency: "MYR" }],
    })).toContain("New laptop");
  });

  it("keeps Coach advisory-only without treating a goal detail as a web-search request", () => {
    const message = coachReadOnlyActionMessage("It will cost about MYR 4,000 and I want it within two years.", [
      { role: "user", content: "Create a savings goal for a laptop." },
      { role: "agent", content: "What are the details?" },
    ]);
    expect(message).toContain("cannot create");
    expect(message).toContain("Agent tab");
  });

  it("does not let an earlier Coach write request block a later agenda question", () => {
    const message = coachReadOnlyActionMessage("What is my next event, and at what time?", [
      { role: "user", content: "Create an activity for me." },
      { role: "agent", content: "Coach cannot create activities." },
    ]);
    expect(message).toBeNull();
  });

  it("loads recurring plans before handling a class cancellation", () => {
    expect(selectSqlRagTools("Cancel my Distributed Systems class next Monday.", new Date("2026-10-26T00:00:00.000Z")))
      .toContainEqual({ tool: "list_recurring_plans", input: { status: "active" } });
  });

  it("resolves a plainly named cancellation against today's combined agenda", () => {
    const tools = selectSqlRagTools("Cancel paper work for today.", new Date("2026-11-07T04:00:00.000Z"));
    expect(tools).toContainEqual({
      tool: "get_today_agenda",
      input: { from: "2026-11-06T16:00:00.000Z", to: "2026-11-07T16:00:00.000Z" },
    });
  });

  it("retrieves the requested future agenda day before resolving a cancellation", () => {
    const now = new Date("2026-11-09T04:00:00.000Z");
    expect(agendaWindowForMessage("Cancel QA Ambiguity tomorrow.", now)).toEqual({
      from: "2026-11-09T16:00:00.000Z", to: "2026-11-10T16:00:00.000Z",
    });
    expect(selectSqlRagTools("Cancel QA Ambiguity tomorrow.", now)).toContainEqual({
      tool: "get_today_agenda",
      input: { from: "2026-11-09T16:00:00.000Z", to: "2026-11-10T16:00:00.000Z" },
    });
  });

  it("does not abandon a pending action when the selected scope contains the word cancel", () => {
    expect(shouldAbandonPendingAction("cancel_one_occurrence", [
      { value: "cancel_one_occurrence" },
      { value: "cancel_whole_plan" },
      { value: "cancel" },
    ])).toBe(false);
    expect(shouldAbandonPendingAction("cancel", [{ value: "cancel" }])).toBe(true);
    expect(shouldAbandonPendingAction("cancel this occurrence only", [])).toBe(false);
    expect(shouldAbandonPendingAction("Cancel QA Agent Routine tomorrow.", [{ value: "cancel" }])).toBe(false);
  });

  it("records an unambiguous completed meal as an expense instead of a calendar item", () => {
    expect(inferImmediateExpense("I have dinner for 13")).toEqual({
      title: "Dinner", amount: 13, category: "Food",
    });
    expect(inferImmediateExpense("record spent 9 for breakfast")).toEqual({
      title: "Breakfast", amount: 9, category: "Food",
    });
    expect(inferImmediateExpense("breakfast for RM9")).toEqual({
      title: "Breakfast", amount: 9, category: "Food",
    });
    expect(inferImmediateExpense("nearby breakfast for RM9")).toBeNull();
  });

  it("uses the fast search path only for standalone current-information requests", () => {
    expect(shouldUseDirectWebSearch("What is trending on GitHub today?")).toBe(true);
    expect(shouldUseDirectWebSearch("Find a cafe and add it to my calendar tomorrow")).toBe(false);
  });

  it("uses a saved broad area for near-me searches and never invents one", () => {
    expect(localSearchQuery("What restaurants are near me?", {
      city: "Kuala Lumpur", stateRegion: "Kuala Lumpur", country: "Malaysia",
    })).toBe("What restaurants are near Kuala Lumpur, Malaysia?");
    expect(localSearchQuery("What restaurants are near me?", {
      city: null, stateRegion: "Kuala Lumpur", country: "Malaysia",
    })).toBeNull();
  });

  it("answers only explicit personal-context questions and identifies missing data", () => {
    const profile = { city: "Kuala Lumpur", stateRegion: "Kuala Lumpur", country: "Malaysia", occupation: null, age: 21 };
    expect(personalContextAnswer("How old am I?", profile)).toBe("Your saved age is 21.");
    expect(personalContextAnswer("What is my occupation?", profile)).toContain("I don’t have your occupation");
    expect(personalContextAnswer("What is my favourite food?", profile)).toBeNull();
  });

  it("supplies the model with a Malaysia-local current time", () => {
    expect(malaysiaNowContext(new Date("2026-10-26T10:15:30.000Z"))).toBe("2026-10-26T18:15:30+08:00 (Asia/Kuala_Lumpur)");
  });

  it("describes all-day saves without formatting their midnight storage time", () => {
    expect(savedScheduleMessage({
      title: "Submit Capstone Chapter 4", scheduled_at: "2026-11-19T16:00:00.000Z", all_day: true,
    })).toBe("Saved Submit Capstone Chapter 4 as an all-day item for Fri, 20 Nov.");
  });

  it("loads short conversational context only for referential follow-ups", () => {
    expect(needsConversationContext("yes, add it for 12 pm")).toBe(true);
    expect(needsConversationContext("today")).toBe(true);
    expect(needsConversationContext("What time can I have lunch today?")).toBe(false);
  });
});
