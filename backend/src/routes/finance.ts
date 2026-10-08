import { Router } from "express";
import { z } from "zod";

import {
  malaysiaMonthWindow,
  summarizeMonthlyTransactions,
  summarizeSavingsGoal,
  type SavingsGoalRecord,
} from "../lib/finance.js";
import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

const profileInputSchema = z.object({
  availableBalance: z.number().finite(),
  currency: z.string().trim().length(3).toUpperCase().default("MYR"),
});

export const financeRouter = Router();

financeRouter.get("/profile", requireAuthenticatedUser, async (request, response) => {
  const authenticatedRequest = request as AuthenticatedRequest;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("financial_profiles")
    .select()
    .eq("user_id", authenticatedRequest.auth.userId)
    .maybeSingle();
  if (error) {
    response.status(500).json({ message: "Your financial profile could not be loaded." });
    return;
  }
  response.json({ profile: data });
});

financeRouter.put("/profile", requireAuthenticatedUser, async (request, response) => {
  const parsed = profileInputSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ message: "The financial profile is invalid.", issues: parsed.error.flatten() });
    return;
  }
  const authenticatedRequest = request as AuthenticatedRequest;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("financial_profiles")
    .upsert({
      user_id: authenticatedRequest.auth.userId,
      available_balance: parsed.data.availableBalance,
      currency: parsed.data.currency,
    })
    .select()
    .single();
  if (error) {
    response.status(500).json({ message: "Your financial profile could not be saved." });
    return;
  }
  response.json({ profile: data });
});

financeRouter.delete("/profile", requireAuthenticatedUser, async (request, response) => {
  const authenticatedRequest = request as AuthenticatedRequest;
  const { error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("financial_profiles")
    .delete()
    .eq("user_id", authenticatedRequest.auth.userId);
  if (error) {
    response.status(500).json({ message: "Your financial profile could not be cleared." });
    return;
  }
  response.status(204).send();
});

financeRouter.get("/summary", requireAuthenticatedUser, async (request, response) => {
  const authenticatedRequest = request as AuthenticatedRequest;
  const client = createSupabaseClient(authenticatedRequest.auth.accessToken);
  const { start, end } = malaysiaMonthWindow();
  const [profileResult, transactionsResult, goalsResult] = await Promise.all([
    client
      .from("financial_profiles")
      .select("available_balance, currency")
      .eq("user_id", authenticatedRequest.auth.userId)
      .maybeSingle(),
    client
      .from("financial_transactions")
      .select("transaction_type, amount, currency")
      .eq("user_id", authenticatedRequest.auth.userId)
      .gte("occurred_at", start)
      .lt("occurred_at", end),
    client
      .from("savings_goals")
      .select("id, title, target_amount, saved_amount, currency, monthly_contribution, target_date, description, reference_url, status")
      .eq("user_id", authenticatedRequest.auth.userId)
      .eq("status", "active")
      .order("created_at", { ascending: false }),
  ]);

  if (profileResult.error || transactionsResult.error || goalsResult.error) {
    response.status(500).json({ message: "Your finance summary could not be loaded." });
    return;
  }

  response.json({
    profile: profileResult.data
      ? {
          availableBalance: Number(profileResult.data.available_balance),
          currency: profileResult.data.currency,
        }
      : null,
    month: {
      start,
      end,
      totalsByCurrency: summarizeMonthlyTransactions(transactionsResult.data ?? []),
    },
    savingsGoals: (goalsResult.data ?? []).map((goal) =>
      summarizeSavingsGoal(goal as SavingsGoalRecord),
    ),
  });
});
