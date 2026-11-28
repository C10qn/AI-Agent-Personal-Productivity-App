import { describe, expect, it } from "vitest";

import { isLegacyConfirmationMessage } from "./agentMessages.js";

describe("conversation message display", () => {
  it("hides legacy generic confirmation records from the Agent conversation", () => {
    expect(isLegacyConfirmationMessage("Saved your reminder for Study group.")).toBe(true);
    expect(isLegacyConfirmationMessage("Your recurring plan has been saved.")).toBe(true);
  });

  it("keeps normal user and agent conversation available", () => {
    expect(isLegacyConfirmationMessage("What is on my agenda today?")).toBe(false);
    expect(isLegacyConfirmationMessage("You have a class at 10 AM.")).toBe(false);
  });
});
