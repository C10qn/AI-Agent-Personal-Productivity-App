import { describe, expect, it } from "vitest";
import { updateProfileSchema } from "./profileSchemas.js";
import { mapProfile } from "./profileService.js";

describe("About me personal context", () => {
  it("accepts a clear and limits the amount of text stored", () => {
    expect(updateProfileSchema.parse({ aboutMe: "  " })).toEqual({ aboutMe: "" });
    expect(updateProfileSchema.safeParse({ aboutMe: "x".repeat(4001) }).success).toBe(false);
  });
  it("maps a post-migration row without legacy columns and preserves user-edited prose", () => {
    const row = {
      username: "Aina", email: "aina@example.com", about_me: "I study in Shah Alam. I prefer vegetarian food.",
      monthly_salary: "1500", preferred_currency: "MYR", income_payday: 1,
      monthly_spending_target: null, default_task_duration_minutes: 60,
      default_reminder_minutes: 30, response_style: "concise" as const,
      proactive_suggestions_enabled: true, show_action_trace: true, calendar_sync_enabled: false,
    };
    const profile = mapProfile(row);
    expect(profile.aboutMe).toBe(row.about_me);
    expect(profile.displayName).toBe("Aina");
    expect(profile.monthlySalary).toBe(1500);
    expect(profile).not.toHaveProperty("city");
    expect(mapProfile({ ...row, about_me: "" }).aboutMe).toBe("");
  });
  it("rejects legacy profile updates instead of silently discarding their information", () => {
    expect(updateProfileSchema.safeParse({ aboutMe: "New text", city: "Old city" }).success).toBe(false);
    expect(updateProfileSchema.parse({ aboutMe: "I study Computer Science in Shah Alam." }).aboutMe).toContain("Shah Alam");
  });
});
