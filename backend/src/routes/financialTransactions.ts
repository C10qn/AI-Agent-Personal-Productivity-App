import { Router } from "express";
import { z } from "zod";

import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

const transactionFields = {
  transactionType: z.enum(["expense", "income"]),
  title: z.string().trim().min(1).max(120),
  // A transaction amount is always an unsigned, finite magnitude. Its
  // direction comes from transactionType, never from a signed amount.
  amount: z.number().finite().positive(),
  currency: z.string().trim().length(3).toUpperCase().default("MYR"),
  category: z.enum(["Food", "Transport", "Bills", "Personal", "Other"]).optional(),
  occurredAt: z.string().datetime({ offset: true }),
  notes: z.string().trim().max(2_000).optional(),
  planOccurrenceId: z.string().uuid().nullable().optional(),
};

export const financialTransactionInputSchema = z.object(transactionFields);

export const financialTransactionUpdateSchema = z
  .object(transactionFields)
  .partial()
  .refine((transaction) => Object.keys(transaction).length > 0, {
    message: "Provide at least one field to update.",
  });

const transactionIdSchema = z.string().uuid();

const transactionListQuerySchema = z.object({
  transactionType: z.enum(["expense", "income"]).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

function toDatabaseTransactionInput(transaction: z.infer<typeof financialTransactionInputSchema>) {
  return {
    transaction_type: transaction.transactionType,
    title: transaction.title,
    amount: transaction.amount,
    currency: transaction.currency,
    category: transaction.category ?? null,
    occurred_at: transaction.occurredAt,
    notes: transaction.notes ?? null,
    plan_occurrence_id: transaction.planOccurrenceId ?? null,
  };
}

function toDatabaseTransactionUpdate(
  transaction: z.infer<typeof financialTransactionUpdateSchema>,
) {
  const update: Record<string, string | number | null> = {};

  if (transaction.transactionType !== undefined) update.transaction_type = transaction.transactionType;
  if (transaction.title !== undefined) update.title = transaction.title;
  if (transaction.amount !== undefined) update.amount = transaction.amount;
  if (transaction.currency !== undefined) update.currency = transaction.currency;
  if ("category" in transaction) update.category = transaction.category ?? null;
  if (transaction.occurredAt !== undefined) update.occurred_at = transaction.occurredAt;
  if ("notes" in transaction) update.notes = transaction.notes ?? null;
  if ("planOccurrenceId" in transaction) {
    update.plan_occurrence_id = transaction.planOccurrenceId ?? null;
  }

  return update;
}

export const financialTransactionsRouter = Router();

financialTransactionsRouter.get("/", requireAuthenticatedUser, async (request, response) => {
  const parsed = transactionListQuerySchema.safeParse(request.query);

  if (!parsed.success) {
    response.status(400).json({
      message: "The transaction filters are invalid.",
      issues: parsed.error.flatten(),
    });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  let query = createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("financial_transactions")
    .select()
    .eq("user_id", authenticatedRequest.auth.userId)
    .order("occurred_at", { ascending: false });

  if (parsed.data.transactionType) {
    query = query.eq("transaction_type", parsed.data.transactionType);
  }
  if (parsed.data.from) {
    query = query.gte("occurred_at", parsed.data.from);
  }
  if (parsed.data.to) {
    query = query.lte("occurred_at", parsed.data.to);
  }

  const { data, error } = await query;

  if (error) {
    response.status(500).json({ message: "Financial transactions could not be loaded." });
    return;
  }

  response.json({ transactions: data });
});

financialTransactionsRouter.post("/", requireAuthenticatedUser, async (request, response) => {
  const parsed = financialTransactionInputSchema.safeParse(request.body);

  if (!parsed.success) {
    response.status(400).json({
      message: "The financial transaction is incomplete or invalid.",
      issues: parsed.error.flatten(),
    });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("financial_transactions")
    .insert({
      user_id: authenticatedRequest.auth.userId,
      ...toDatabaseTransactionInput(parsed.data),
    })
    .select()
    .single();

  if (error) {
    response.status(500).json({ message: "The financial transaction could not be saved." });
    return;
  }

  response.status(201).json({ transaction: data });
});

financialTransactionsRouter.patch("/:transactionId", requireAuthenticatedUser, async (request, response) => {
  const transactionId = transactionIdSchema.safeParse(request.params.transactionId);
  const parsed = financialTransactionUpdateSchema.safeParse(request.body);

  if (!transactionId.success || !parsed.success) {
    response.status(400).json({
      message: "The transaction update is invalid.",
      issues: parsed.success ? undefined : parsed.error.flatten(),
    });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("financial_transactions")
    .update(toDatabaseTransactionUpdate(parsed.data))
    .eq("id", transactionId.data)
    .eq("user_id", authenticatedRequest.auth.userId)
    .select()
    .maybeSingle();

  if (error) {
    response.status(500).json({ message: "The financial transaction could not be updated." });
    return;
  }
  if (!data) {
    response.status(404).json({ message: "Financial transaction not found." });
    return;
  }

  response.json({ transaction: data });
});

financialTransactionsRouter.delete("/:transactionId", requireAuthenticatedUser, async (request, response) => {
  const transactionId = transactionIdSchema.safeParse(request.params.transactionId);

  if (!transactionId.success) {
    response.status(400).json({ message: "The transaction ID is invalid." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("financial_transactions")
    .delete()
    .eq("id", transactionId.data)
    .eq("user_id", authenticatedRequest.auth.userId)
    .select("id")
    .maybeSingle();

  if (error) {
    response.status(500).json({ message: "The financial transaction could not be deleted." });
    return;
  }
  if (!data) {
    response.status(404).json({ message: "Financial transaction not found." });
    return;
  }

  response.status(204).send();
});
