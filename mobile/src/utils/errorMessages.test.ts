import { describe, expect, it } from "vitest";
import { userErrorMessage } from "./errorMessages";

describe("user-facing error messages", () => {
  it("gives phone users calendar permission instructions", () => {
    expect(userErrorMessage(new Error("Calendar permission is required to sync your schedule."))).toContain("phone’s Settings");
  });
  it("hides native cancellation details without claiming a save failed", () => {
    const result = userErrorMessage(new Error("FetchRequestCanceledException: fetch request has been canceled at Expo/NativeResponse.swift:63"));
    expect(result).toContain("Check whether your change was saved");
    expect(result).not.toContain("Expo");
  });
  it("does not expose database diagnostics", () => {
    const result = userErrorMessage(new Error("database SQL failure: internal_table"), "Your change could not be saved.");
    expect(result).toContain("try again");
    expect(result).not.toContain("internal_table");
  });
  it("preserves actionable field validation and balance limits", () => {
    expect(userErrorMessage("Enter an amount greater than 0.")).toBe("Enter an amount greater than 0.");
    expect(userErrorMessage("Only MYR 20 is available to allocate.")).toContain("Only MYR 20");
  });
  it("adds a recovery step to a plain failure", () => {
    expect(userErrorMessage("The activity could not be saved.")).toContain("Please try again");
  });
});
