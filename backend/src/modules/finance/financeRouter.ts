import { Router } from "express";

import { type AuthenticatedRequest, requireAuthenticatedUser } from "../../middleware/requireAuthenticatedUser.js";
import { createFinanceRepository } from "./financeRepository.js";
import { createFinanceService } from "./financeService.js";
import { addGoalContributionSchema, createFinancialTransactionSchema, createSavingsGoalSchema, financeResourceIdSchema, savingsGoalListQuerySchema, transactionCoachAdviceSchema, transactionListQuerySchema, updateFinancialTransactionSchema, updateSavingsGoalSchema } from "./financeSchemas.js";

function serviceFrom(request: AuthenticatedRequest) {
  return createFinanceService(createFinanceRepository(request.auth.accessToken, request.auth.userId));
}

/** Finance HTTP API. The old endpoint paths remain compatibility adapters while clients migrate here. */
export const financeRouter = Router();
financeRouter.use(requireAuthenticatedUser);

financeRouter.get("/summary", async (request, response, next) => {
  try { response.json(await serviceFrom(request as AuthenticatedRequest).getSummary()); } catch (error) { next(error); }
});
financeRouter.post("/coach/transaction-advice", async (request, response, next) => {
  try { response.json({ advice: await serviceFrom(request as AuthenticatedRequest).getTransactionCoachAdvice(transactionCoachAdviceSchema.parse(request.body)) }); } catch (error) { next(error); }
});

financeRouter.get("/transactions", async (request, response, next) => {
  try { response.json({ transactions: await serviceFrom(request as AuthenticatedRequest).listTransactions(transactionListQuerySchema.parse(request.query)) }); } catch (error) { next(error); }
});
financeRouter.post("/transactions", async (request, response, next) => {
  try { response.status(201).json({ transaction: await serviceFrom(request as AuthenticatedRequest).createTransaction(createFinancialTransactionSchema.parse(request.body)) }); } catch (error) { next(error); }
});
financeRouter.patch("/transactions/:id", async (request, response, next) => {
  try { const { id } = financeResourceIdSchema.parse(request.params); response.json({ transaction: await serviceFrom(request as unknown as AuthenticatedRequest).updateTransaction(id, updateFinancialTransactionSchema.parse(request.body)) }); } catch (error) { next(error); }
});
financeRouter.delete("/transactions/:id", async (request, response, next) => {
  try { const { id } = financeResourceIdSchema.parse(request.params); await serviceFrom(request as unknown as AuthenticatedRequest).deleteTransaction(id); response.status(204).send(); } catch (error) { next(error); }
});

financeRouter.get("/goals", async (request, response, next) => {
  try { const { status } = savingsGoalListQuerySchema.parse(request.query); response.json({ goals: await serviceFrom(request as AuthenticatedRequest).listGoals(status) }); } catch (error) { next(error); }
});
financeRouter.post("/goals", async (request, response, next) => {
  try { response.status(201).json({ goal: await serviceFrom(request as AuthenticatedRequest).createGoal(createSavingsGoalSchema.parse(request.body)) }); } catch (error) { next(error); }
});
financeRouter.patch("/goals/:id", async (request, response, next) => {
  try { const { id } = financeResourceIdSchema.parse(request.params); response.json({ goal: await serviceFrom(request as unknown as AuthenticatedRequest).updateGoal(id, updateSavingsGoalSchema.parse(request.body)) }); } catch (error) { next(error); }
});
financeRouter.delete("/goals/:id", async (request, response, next) => {
  try { const { id } = financeResourceIdSchema.parse(request.params); await serviceFrom(request as unknown as AuthenticatedRequest).deleteGoal(id); response.status(204).send(); } catch (error) { next(error); }
});
financeRouter.get("/goals/:id/contributions", async (request, response, next) => {
  try { const { id } = financeResourceIdSchema.parse(request.params); response.json({ contributions: await serviceFrom(request as unknown as AuthenticatedRequest).listGoalContributions(id) }); } catch (error) { next(error); }
});
financeRouter.post("/goals/:id/contributions", async (request, response, next) => {
  try {
    const { id } = financeResourceIdSchema.parse(request.params);
    const contribution = addGoalContributionSchema.parse(request.body);
    response.status(201).json({ goal: await serviceFrom(request as unknown as AuthenticatedRequest).addGoalContribution(id, contribution.amount, contribution.note, contribution.contributedAt) });
  } catch (error) { next(error); }
});
