import { describe, expect, it } from "vitest";

import { extractBearerToken } from "../middleware/requireAuthenticatedUser.js";
import { recurringPlanInputSchema, recurringPlanListQuerySchema } from "./recurringPlans.js";

describe("recurring plan input", () => {
  it("accepts a complete payment plan", () => {
    const result = recurringPlanInputSchema.safeParse({
      title: "Monthly rent",
      planType: "payment",
      amount: 1_200,
      currency: "myr",
      frequency: "monthly",
      startsAt: "2026-10-01T00:00:00+08:00",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.currency).toBe("MYR");
      expect(result.data.reminderOffsets).toEqual([7, 1]);
    }
  });

  it("rejects a payment plan without its amount", () => {
    const result = recurringPlanInputSchema.safeParse({
      title: "Monthly rent",
      planType: "payment",
      currency: "MYR",
      frequency: "monthly",
      startsAt: "2026-10-01T00:00:00+08:00",
    });

    expect(result.success).toBe(false);
  });
});

describe("recurring plan list filter", () => {
  it("accepts an active-plan filter and rejects unknown statuses", () => {
    expect(recurringPlanListQuerySchema.safeParse({ status: "active" }).success).toBe(true);
    expect(recurringPlanListQuerySchema.safeParse({ status: "overdue" }).success).toBe(false);
  });
});

describe("Bearer access tokens", () => {
  it("extracts a valid bearer token", () => {
    expect(extractBearerToken("Bearer example-token")).toBe("example-token");
    expect(extractBearerToken("  bearer example-token  ")).toBe("example-token");
    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken("Basic example-token")).toBeNull();
    expect(extractBearerToken("Bearer    ")).toBeNull();
    expect(extractBearerToken("Bearer token extra")).toBeNull();
  });
});
