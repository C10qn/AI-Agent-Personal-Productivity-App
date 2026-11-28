import { describe, expect, it } from "vitest";

import { rememberUserInformationSchema } from "./profileMemorySchemas.js";

describe("rememberUserInformationSchema", () => {
  it("accepts an explicit structured profile fact", () => {
    const result = rememberUserInformationSchema.safeParse({
      profile: { programme: "Computer Science" },
    });

    expect(result.success).toBe(true);
  });

  it("accepts a high-confidence durable memory", () => {
    const result = rememberUserInformationSchema.safeParse({
      memories: [{
        key: "learning_preference_visual_examples",
        category: "learning_preference",
        value: "Prefers visual examples when learning technical concepts.",
        confidence: 1,
      }],
    });

    expect(result.success).toBe(true);
  });

  it("rejects empty or low-confidence memory writes", () => {
    expect(rememberUserInformationSchema.safeParse({}).success).toBe(false);
    expect(rememberUserInformationSchema.safeParse({
      memories: [{
        key: "possible_interest",
        category: "interest",
        value: "Might enjoy robotics.",
        confidence: 0.6,
      }],
    }).success).toBe(false);
  });
});
