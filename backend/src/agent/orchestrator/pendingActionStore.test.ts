import { describe, expect, it } from "vitest";

import { guidedFollowUpSchema, pendingDeleteActionSchema } from "./pendingActionStore.js";

describe("guided follow-up contract", () => {
  it("keeps a partial schedule draft and clickable choices", () => {
    expect(guidedFollowUpSchema.parse({
      question: "Which assignment should I remind you about?",
      options: [
        { label: "Programming assignment", value: "Programming assignment" },
        { label: "Other assignment", value: "Other" },
      ],
      pendingAction: {
        kind: "schedule_item",
        draft: { title: "assignment", scheduledAt: "2026-10-17T09:00:00+08:00" },
      },
    })).toMatchObject({ pendingAction: { kind: "schedule_item" } });
  });

  it("rejects empty choice values before they can reach the UI", () => {
    expect(() => guidedFollowUpSchema.parse({
      question: "Pick one",
      options: [{ label: "Other", value: "" }],
      pendingAction: { kind: "web_search", draft: {} },
    })).toThrow();
  });

  it("only permits allow-listed, identified destructive actions in pending state", () => {
    expect(pendingDeleteActionSchema.safeParse({
      operation: "cancel_recurring_plan",
      planId: "123e4567-e89b-12d3-a456-426614174000",
      summary: "the Weekly gym plan",
    }).success).toBe(true);
    expect(pendingDeleteActionSchema.safeParse({
      operation: "run_sql",
      id: "123e4567-e89b-12d3-a456-426614174000",
      summary: "everything",
    }).success).toBe(false);
  });
});
