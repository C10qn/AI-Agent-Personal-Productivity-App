import { z } from "zod";

export const financeCurrencySchema = z.string().trim().length(3).toUpperCase();
export const financeTransactionTypeSchema = z.enum(["expense", "income"]);
export const financeCategorySchema = z.enum([
  "Food", "Transport", "Bills", "Personal", "Other",
]);

const transactionCore = z.object({
  transactionType: financeTransactionTypeSchema,
  title: z.string().trim().min(1).max(120),
  amount: z.number().positive(),
  currency: financeCurrencySchema.default("MYR"),
  category: financeCategorySchema.nullable().default(null),
  occurredAt: z.string().datetime({ offset: true }),
  notes: z.string().trim().max(2_000).nullable().default(null),
  planOccurrenceId: z.string().uuid().nullable().default(null),
});

export const createFinancialTransactionSchema = transactionCore;
export const updateFinancialTransactionSchema = transactionCore.partial().refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one value to update.",
);
export const transactionListQuerySchema = z.object({
  transactionType: financeTransactionTypeSchema.optional(),
  category: financeCategorySchema.optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

const goalCore = z.object({
  title: z.string().trim().min(1).max(120),
  targetAmount: z.number().positive(),
  savedAmount: z.number().nonnegative().default(0),
  currency: financeCurrencySchema.default("MYR"),
  monthlyContribution: z.number().positive().nullable().default(null),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  description: z.string().trim().max(2_000).nullable().default(null),
  referenceUrl: z.string().trim().url().max(2_048).nullable().default(null),
  status: z.enum(["active", "completed", "archived"]).default("active"),
});

export const createSavingsGoalSchema = goalCore;
export const updateSavingsGoalSchema = goalCore.partial().refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one value to update.",
);
export const savingsGoalListQuerySchema = z.object({ status: z.enum(["active", "completed", "archived"]).optional() });
export const financeResourceIdSchema = z.object({ id: z.string().uuid() });
export const addGoalContributionSchema = z.object({
  amount: z.number().positive(),
  note: z.string().trim().max(500).nullable().default(null),
  contributedAt: z.string().datetime({ offset: true }).optional(),
});

export const transactionCoachAdviceSchema = z.object({
  transactionType: financeTransactionTypeSchema,
  title: z.string().trim().min(1).max(120),
  amount: z.number().positive(),
  currency: financeCurrencySchema.default("MYR"),
});

export type CreateFinancialTransaction = z.infer<typeof createFinancialTransactionSchema>;
export type UpdateFinancialTransaction = z.infer<typeof updateFinancialTransactionSchema>;
export type CreateSavingsGoal = z.infer<typeof createSavingsGoalSchema>;
export type UpdateSavingsGoal = z.infer<typeof updateSavingsGoalSchema>;
export type TransactionCoachAdviceInput = z.infer<typeof transactionCoachAdviceSchema>;
