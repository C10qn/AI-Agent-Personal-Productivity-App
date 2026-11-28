import { z } from "zod";

import { trace } from "../../agent/trace/actionTrace.js";
import type { AgentTool, ToolExecutionContext } from "../../agent/tools/toolTypes.js";
import { createFinanceRepository } from "./financeRepository.js";
import { createFinanceService } from "./financeService.js";
import { addGoalContributionSchema, createFinancialTransactionSchema, createSavingsGoalSchema, financeResourceIdSchema, savingsGoalListQuerySchema, transactionListQuerySchema, updateFinancialTransactionSchema, updateSavingsGoalSchema } from "./financeSchemas.js";

function serviceFor(context: ToolExecutionContext) {
  return createFinanceService(createFinanceRepository(context.accessToken, context.userId));
}

export const getFinanceSummaryTool: AgentTool<unknown, unknown> = {
  name: "get_finance_summary",
  description: "Retrieve the signed-in user's recorded balance, this-month totals, active savings goals, and Finance Coach plan inputs.",
  inputSchema: z.object({}), outputSchema: z.object({ profile: z.unknown().nullable(), month: z.unknown(), allocation: z.unknown(), monthlySurplusHistory: z.array(z.unknown()), coach: z.unknown(), savingsGoals: z.array(z.unknown()) }),
  async execute(context) {
    const summary = await serviceFor(context).getSummary(context.now);
    return { data: summary, trace: [trace("retrieving_personal_context", "Retrieving your recorded finance information", "get_finance_summary"), trace("tool_completed", "Finance summary retrieved", "get_finance_summary")] };
  },
};

export const listFinancialTransactionsTool: AgentTool<unknown, unknown> = {
  name: "list_financial_transactions",
  description: "Retrieve recorded income and expenses using optional date, type, or category filters.",
  inputSchema: transactionListQuerySchema, outputSchema: z.object({ transactions: z.array(z.unknown()) }),
  async execute(context, input) {
    const transactions = await serviceFor(context).listTransactions(transactionListQuerySchema.parse(input));
    return { data: { transactions }, trace: [trace("retrieving_personal_context", "Retrieving your recorded transactions", "list_financial_transactions"), trace("tool_completed", `${transactions.length} transaction${transactions.length === 1 ? "" : "s"} found`, "list_financial_transactions")] };
  },
};

export const createFinancialTransactionTool: AgentTool<unknown, unknown> = {
  name: "create_financial_transaction",
  description: "Record confirmed income or spending. This tool never guesses the amount, currency, date, or type.",
  inputSchema: createFinancialTransactionSchema, outputSchema: z.object({ transaction: z.unknown() }),
  async execute(context, input) {
    const transaction = await serviceFor(context).createTransaction(createFinancialTransactionSchema.parse(input));
    return { data: { transaction }, trace: [trace("calling_tool", "Recording your transaction", "create_financial_transaction"), trace("tool_completed", "Transaction recorded", "create_financial_transaction")] };
  },
};

export const updateFinancialTransactionTool: AgentTool<unknown, unknown> = {
  name: "update_financial_transaction",
  description: "Update a recorded transaction after the user explicitly confirms the correction.",
  inputSchema: financeResourceIdSchema.extend({ update: updateFinancialTransactionSchema }), outputSchema: z.object({ transaction: z.unknown() }),
  async execute(context, input) {
    const parsed = financeResourceIdSchema.extend({ update: updateFinancialTransactionSchema }).parse(input);
    const transaction = await serviceFor(context).updateTransaction(parsed.id, parsed.update);
    return { data: { transaction }, trace: [trace("calling_tool", "Updating your transaction", "update_financial_transaction"), trace("tool_completed", "Transaction updated", "update_financial_transaction")] };
  },
};

export const deleteFinancialTransactionTool: AgentTool<unknown, unknown> = {
  name: "delete_financial_transaction",
  description: "Permanently delete one known transaction. The orchestrator only permits this after an explicit deletion confirmation.",
  inputSchema: financeResourceIdSchema,
  outputSchema: z.object({ id: z.string().uuid() }),
  async execute(context, input) {
    const { id } = financeResourceIdSchema.parse(input);
    await serviceFor(context).deleteTransaction(id);
    return { data: { id }, trace: [trace("calling_tool", "Deleting your transaction", "delete_financial_transaction"), trace("tool_completed", "Transaction deleted", "delete_financial_transaction")] };
  },
};

export const createSavingsGoalTool: AgentTool<unknown, unknown> = {
  name: "create_savings_goal",
  description: "Create a confirmed savings target. Product research may supply a reference URL, but the user confirms the target amount.",
  inputSchema: createSavingsGoalSchema, outputSchema: z.object({ goal: z.unknown() }),
  async execute(context, input) {
    const goal = await serviceFor(context).createGoal(createSavingsGoalSchema.parse(input));
    return { data: { goal }, trace: [trace("calling_tool", "Creating your savings goal", "create_savings_goal"), trace("tool_completed", "Savings goal created", "create_savings_goal")] };
  },
};

export const updateSavingsGoalTool: AgentTool<unknown, unknown> = {
  name: "update_savings_goal",
  description: "Update a savings goal after the user explicitly confirms the change.",
  inputSchema: financeResourceIdSchema.extend({ update: updateSavingsGoalSchema }), outputSchema: z.object({ goal: z.unknown() }),
  async execute(context, input) {
    const parsed = financeResourceIdSchema.extend({ update: updateSavingsGoalSchema }).parse(input);
    const goal = await serviceFor(context).updateGoal(parsed.id, parsed.update);
    return { data: { goal }, trace: [trace("calling_tool", "Updating your savings goal", "update_savings_goal"), trace("tool_completed", "Savings goal updated", "update_savings_goal")] };
  },
};

export const deleteSavingsGoalTool: AgentTool<unknown, unknown> = {
  name: "delete_savings_goal",
  description: "Permanently delete one known savings goal and its allocated contributions. The orchestrator only permits this after explicit deletion confirmation.",
  inputSchema: financeResourceIdSchema,
  outputSchema: z.object({ id: z.string().uuid() }),
  async execute(context, input) {
    const { id } = financeResourceIdSchema.parse(input);
    await serviceFor(context).deleteGoal(id);
    return { data: { id }, trace: [trace("calling_tool", "Deleting your savings goal", "delete_savings_goal"), trace("tool_completed", "Savings goal deleted", "delete_savings_goal")] };
  },
};

export const addSavingsContributionTool: AgentTool<unknown, unknown> = {
  name: "add_savings_contribution",
  description: "Add confirmed money to an active savings goal and retain an auditable contribution record.",
  inputSchema: financeResourceIdSchema.extend({ contribution: addGoalContributionSchema }), outputSchema: z.object({ goal: z.unknown() }),
  async execute(context, input) {
    const parsed = financeResourceIdSchema.extend({ contribution: addGoalContributionSchema }).parse(input);
    const goal = await serviceFor(context).addGoalContribution(parsed.id, parsed.contribution.amount, parsed.contribution.note, parsed.contribution.contributedAt);
    return { data: { goal }, trace: [trace("calling_tool", "Adding money to your savings goal", "add_savings_contribution"), trace("tool_completed", "Savings contribution recorded", "add_savings_contribution")] };
  },
};

export const listSavingsGoalsTool: AgentTool<unknown, unknown> = {
  name: "list_savings_goals",
  description: "Retrieve the signed-in user's savings goals by optional lifecycle status.",
  inputSchema: savingsGoalListQuerySchema, outputSchema: z.object({ goals: z.array(z.unknown()) }),
  async execute(context, input) {
    const { status } = savingsGoalListQuerySchema.parse(input);
    const goals = await serviceFor(context).listGoals(status);
    return { data: { goals }, trace: [trace("retrieving_personal_context", "Retrieving your savings goals", "list_savings_goals"), trace("tool_completed", `${goals.length} savings goal${goals.length === 1 ? "" : "s"} found`, "list_savings_goals")] };
  },
};
