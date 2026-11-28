import { addSavingsContributionTool, createFinancialTransactionTool, createSavingsGoalTool, deleteFinancialTransactionTool, deleteSavingsGoalTool, getFinanceSummaryTool, listFinancialTransactionsTool, listSavingsGoalsTool, updateFinancialTransactionTool, updateSavingsGoalTool } from "../../modules/finance/financeTools.js";
import { cancelRecurringOccurrenceTool, cancelRecurringPlanTool, createRecurringPlanTool, deferRecurringOccurrenceTool, listRecurringOccurrencesTool, listRecurringPlansTool, pauseRecurringPlanTool, resumeRecurringPlanTool, updateRecurringPlanTool } from "../../modules/recurring/recurringTools.js";
import { cancelScheduleItemTool, completeScheduleItemTool, createScheduleItemTool, getTodayAgendaTool, rescheduleScheduleItemTool, updateScheduleItemTool } from "../../modules/schedule/scheduleTools.js";
import { ToolRegistry } from "./toolRegistry.js";
import { searchWebTool } from "./webSearchTool.js";
import { getUserProfileTool, rememberUserInformationTool } from "../../modules/profile/profileTools.js";

/**
 * Allow-listed tool catalog for the agent orchestrator.
 * New capabilities must be registered here deliberately; the model never
 * receives direct database or arbitrary SQL access.
 */
export function createDefaultToolRegistry() {
  return new ToolRegistry()
    .register(searchWebTool)
    .register(getUserProfileTool)
    .register(rememberUserInformationTool)
    .register(getTodayAgendaTool)
    .register(createScheduleItemTool)
    .register(updateScheduleItemTool)
    .register(completeScheduleItemTool)
    .register(cancelScheduleItemTool)
    .register(rescheduleScheduleItemTool)
    .register(listRecurringPlansTool)
    .register(createRecurringPlanTool)
    .register(updateRecurringPlanTool)
    .register(pauseRecurringPlanTool)
    .register(resumeRecurringPlanTool)
    .register(cancelRecurringPlanTool)
    .register(listRecurringOccurrencesTool)
    .register(cancelRecurringOccurrenceTool)
    .register(deferRecurringOccurrenceTool)
    .register(getFinanceSummaryTool)
    .register(listFinancialTransactionsTool)
    .register(createFinancialTransactionTool)
    .register(updateFinancialTransactionTool)
    .register(deleteFinancialTransactionTool)
    .register(listSavingsGoalsTool)
    .register(createSavingsGoalTool)
    .register(updateSavingsGoalTool)
    .register(deleteSavingsGoalTool)
    .register(addSavingsContributionTool);
}
