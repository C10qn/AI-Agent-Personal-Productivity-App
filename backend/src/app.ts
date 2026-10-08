import cors from "cors";
import express from "express";

import { agentConfirmationsRouter } from "./routes/agentConfirmations.js";
import { agentIntakeRouter } from "./routes/agentIntake.js";
import { agentMessagesRouter } from "./routes/agentMessages.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { financeRouter } from "./routes/finance.js";
import { healthRouter } from "./routes/health.js";
import { financialTransactionsRouter } from "./routes/financialTransactions.js";
import { recurringPlansRouter } from "./routes/recurringPlans.js";
import { reminderActionsRouter } from "./routes/reminderActions.js";
import { scheduledTasksRouter } from "./routes/scheduledTasks.js";
import { savingsGoalsRouter } from "./routes/savingsGoals.js";

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/agent/confirmations", agentConfirmationsRouter);
  app.use("/api/v1/agent/intake", agentIntakeRouter);
  app.use("/api/v1/agent/messages", agentMessagesRouter);
  app.use("/api/v1/dashboard", dashboardRouter);
  app.use("/api/v1/finance", financeRouter);
  app.use("/api/v1/financial-transactions", financialTransactionsRouter);
  app.use("/api/v1/recurring-plans", recurringPlansRouter);
  app.use("/api/v1/reminders", reminderActionsRouter);
  app.use("/api/v1/scheduled-tasks", scheduledTasksRouter);
  app.use("/api/v1/savings-goals", savingsGoalsRouter);

  return app;
}
