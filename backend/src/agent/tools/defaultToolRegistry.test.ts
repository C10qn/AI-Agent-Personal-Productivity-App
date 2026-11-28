import { describe, expect, it } from "vitest";

import { createDefaultToolRegistry } from "./defaultToolRegistry.js";

describe("default agent tool registry", () => {
  it("only exposes deliberate product capabilities", () => {
    const names = createDefaultToolRegistry().list().map((tool) => tool.name);
    expect(names).toContain("get_finance_summary");
    expect(names).toContain("create_financial_transaction");
    expect(names).toContain("add_savings_contribution");
    expect(names).toContain("remember_user_information");
    expect(names).not.toContain("run_sql");
  });
});
