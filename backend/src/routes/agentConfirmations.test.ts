import { describe, expect, it } from "vitest";

import {
  deferOccurrenceConfirmationSchema,
  recurringPlanConfirmationSchema,
  savingsGoalConfirmationSchema,
} from "./agentConfirmations.js";

const paymentDraft = {
  title: "Monthly rent",
  planType: "payment",
  amount: 1200,
  currency: "myr",
  frequency: "monthly",
  startsAt: "2026-10-01T00:00:00+08:00",
  endsAt: "2028-09-01T00:00:00+08:00",
  reminderOffsets: [7, 1],
  calendarSyncEnabled: false,
};

describe("recurring plan confirmation", () => {
  it("accepts an explicit confirmation and normalizes currency", () => {
    const result = recurringPlanConfirmationSchema.safeParse({
      confirmed: true,
      draft: paymentDraft,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.draft.currency).toBe("MYR");
    }
  });

  it("rejects saving a plan without explicit confirmation", () => {
    expect(
      recurringPlanConfirmationSchema.safeParse({
        confirmed: false,
        draft: paymentDraft,
      }).success,
    ).toBe(false);
  });

  it("rejects a payment without an amount", () => {
    expect(
      recurringPlanConfirmationSchema.safeParse({
        confirmed: true,
        draft: { ...paymentDraft, amount: null },
      }).success,
    ).toBe(false);
  });

  it("normalizes date-only values from guided intake into Malaysia timestamps", () => {
    const result = recurringPlanConfirmationSchema.safeParse({
      confirmed: true,
      draft: {
        ...paymentDraft,
        startsAt: "2026-11-01",
        endsAt: "2028-11-01",
        dueDay: 5,
      },
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.draft.startsAt).toBe("2026-11-01T00:00:00+08:00");
      expect(result.data.draft.endsAt).toBe("2028-11-01T00:00:00+08:00");
    }
  });

  it("defaults a missing calendar preference to disabled for database storage", () => {
    const result = recurringPlanConfirmationSchema.safeParse({
      confirmed: true,
      draft: { ...paymentDraft, calendarSyncEnabled: null },
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.draft.calendarSyncEnabled).toBe(false);
    }
  });

  it("accepts a requested positive number of days for an occurrence deferral", () => {
    expect(
      deferOccurrenceConfirmationSchema.safeParse({
        confirmed: true,
        occurrenceId: "123e4567-e89b-12d3-a456-426614174000",
        deferDays: 5,
      }).success,
    ).toBe(true);
  });

  it("accepts an automatic savings-goal save without inventing a transaction", () => {
    const result = savingsGoalConfirmationSchema.safeParse({
      confirmed: true,
      draft: {
        title: "MacBook Pro",
        targetAmount: 7999,
        savedAmount: null,
        currency: "myr",
        monthlyContribution: 300,
        targetDate: "2027-10-01",
        description: null,
        referenceUrl: null,
      },
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.draft).toMatchObject({ currency: "MYR", savedAmount: 0 });
    }
  });

});
