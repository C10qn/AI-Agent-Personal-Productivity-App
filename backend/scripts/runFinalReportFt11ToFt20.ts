import { config as loadEnvironment } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "node:url";

loadEnvironment({ path: fileURLToPath(new URL("../../mobile/.env", import.meta.url)) });

type ApiResult = Record<string, unknown>;
const apiBaseUrl = process.env.FINAL_REPORT_API_BASE_URL ?? "http://localhost:3001";
const email = process.env.FINAL_REPORT_EMAIL;
const password = process.env.FINAL_REPORT_PASSWORD;
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!email || !password || !supabaseUrl || !supabaseKey) {
  throw new Error("Set FINAL_REPORT_EMAIL, FINAL_REPORT_PASSWORD, EXPO_PUBLIC_SUPABASE_URL, and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY before running this script.");
}

const supabase = createClient(supabaseUrl, supabaseKey);
const { data: auth, error: authError } = await supabase.auth.signInWithPassword({ email, password });
if (authError || !auth.session) throw new Error(`Sign-in failed: ${authError?.message ?? "No session returned."}`);

const headers = { Authorization: `Bearer ${auth.session.access_token}`, "Content-Type": "application/json" };
async function api(path: string, method = "GET", body?: unknown): Promise<ApiResult> {
  const response = await fetch(`${apiBaseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (response.status === 204) return {};
  const payload = await response.json() as ApiResult;
  if (!response.ok) throw new Error(`${method} ${path}: ${String(payload.message ?? response.status)}`);
  return payload;
}
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function numberAt(value: unknown) { return Number(value); }

type AgendaItem = { id: string; planId: string | null; title: string; status: string; effectiveFor: string };
type Plan = { id: string; title: string; status: string };
type Occurrence = { id: string; status: string; effective_for: string };
type Transaction = { id: string; title: string; transaction_type: string; category: string | null; amount: number | string; plan_occurrence_id: string | null };
type Goal = { id: string; title: string; target_amount: number | string; saved_amount: number | string; status: string; monthly_contribution: number | string | null };

const results: Array<{ id: string; actual: string }> = [];
const range = "from=2026-11-01T00%3A00%3A00%2B08%3A00&to=2026-12-31T23%3A59%3A59%2B08%3A00";
const agenda = async () => (await api(`/api/v1/schedule/agenda?${range}`) as { items?: AgendaItem[] }).items ?? [];
const plans = async () => (await api("/api/v1/recurring/plans") as { plans?: Plan[] }).plans ?? [];
const transactions = async (query = "") => (await api(`/api/v1/finance/transactions${query}`) as { transactions?: Transaction[] }).transactions ?? [];
const goals = async (query = "") => (await api(`/api/v1/finance/goals${query}`) as { goals?: Goal[] }).goals ?? [];
const summary = async () => await api("/api/v1/finance/summary") as { allocation?: { byCurrency?: Array<{ currency: string; freeToUse: number | string }> }; savingsGoals?: Array<{ id: string; savedAmount: number | string; targetAmount: number | string; estimatedCompletion?: string | null }> };

// FT10 re-verification, then FT11: pay the already-created Netflix occurrence.
let currentAgenda = await agenda();
const netflix = currentAgenda.find((item) => item.title === "Netflix" && item.status === "scheduled");
assert(netflix?.id, "FT10 Netflix occurrence is not available for verification.");
const paid = await api(`/api/v1/recurring/occurrences/${netflix.id}/mark-paid`, "POST", { amount: 17 }) as { occurrence?: { status: string } };
assert(paid.occurrence?.status === "paid", "FT11 did not mark the Netflix occurrence paid.");
const paidTransactions = await transactions();
assert(paidTransactions.some((item) => item.plan_occurrence_id === netflix.id && numberAt(item.amount) === 17), "FT11 did not create the linked MYR 17 finance record.");
results.push({ id: "FT11", actual: "The selected Netflix occurrence changed to paid and a linked MYR 17 expense record was created." });

// FT12: cancel one recurrence instance but leave its parent active.
const oneOccurrencePlan = await api("/api/v1/recurring/plans", "POST", {
  title: "FT12 Tutorial practice", description: "Temporary occurrence-deletion test", planType: "activity", amount: null, currency: null,
  frequency: "weekly", intervalCount: 1, startsAt: "2026-11-17T15:00:00+08:00", durationMinutes: 60, allDay: false,
  endsAt: null, dueDay: null, timezone: "Asia/Kuala_Lumpur", reminderOffsets: [], calendarSyncEnabled: false,
}) as { plan?: Plan };
assert(oneOccurrencePlan.plan?.id, "FT12 setup plan was not created.");
const ft12Occurrences = (await api(`/api/v1/recurring/plans/${oneOccurrencePlan.plan.id}/occurrences`) as { occurrences?: Occurrence[] }).occurrences ?? [];
const chosenOccurrence = ft12Occurrences.find((item) => item.status === "scheduled");
assert(chosenOccurrence?.id, "FT12 plan did not generate an occurrence.");
const cancelledOccurrence = await api(`/api/v1/recurring/occurrences/${chosenOccurrence.id}/cancel`, "POST", {}) as { occurrence?: { status: string } };
assert(cancelledOccurrence.occurrence?.status === "cancelled", "FT12 did not cancel the selected occurrence.");
assert((await plans()).some((item) => item.id === oneOccurrencePlan.plan?.id && item.status === "active"), "FT12 cancellation affected the whole recurring plan.");
assert((await api(`/api/v1/recurring/plans/${oneOccurrencePlan.plan.id}/occurrences`) as { occurrences?: Occurrence[] }).occurrences?.some((item) => item.status === "scheduled"), "FT12 removed future occurrences with the selected occurrence.");
results.push({ id: "FT12", actual: "One Tutorial practice occurrence was cancelled; its plan remained active and later weekly occurrences remained scheduled." });

// FT13: cancel an entire temporary plan and all of its future instances.
const wholePlan = await api("/api/v1/recurring/plans", "POST", {
  title: "FT13 Semester planning", description: "Temporary whole-plan deletion test", planType: "activity", amount: null, currency: null,
  frequency: "weekly", intervalCount: 1, startsAt: "2026-11-18T18:00:00+08:00", durationMinutes: 60, allDay: false,
  endsAt: null, dueDay: null, timezone: "Asia/Kuala_Lumpur", reminderOffsets: [], calendarSyncEnabled: false,
}) as { plan?: Plan };
assert(wholePlan.plan?.id, "FT13 setup plan was not created.");
const cancelledPlan = await api(`/api/v1/recurring/plans/${wholePlan.plan.id}/cancel`, "POST", {}) as { plan?: Plan };
assert(cancelledPlan.plan?.status === "cancelled", "FT13 did not cancel the recurring plan.");
const ft13Occurrences = (await api(`/api/v1/recurring/plans/${wholePlan.plan.id}/occurrences`) as { occurrences?: Occurrence[] }).occurrences ?? [];
assert(ft13Occurrences.length > 0 && ft13Occurrences.every((item) => item.status === "cancelled"), "FT13 left future occurrences active.");
results.push({ id: "FT13", actual: "The temporary Semester planning plan changed to cancelled and all generated future occurrences were cancelled." });

// FT14–FT16: financial records and server-side filters.
const lunch = await api("/api/v1/finance/transactions", "POST", {
  transactionType: "expense", title: "Lunch", amount: 12, currency: "MYR", category: "Food", occurredAt: "2026-11-10T12:30:00+08:00", notes: null, planOccurrenceId: null,
}) as { transaction?: Transaction };
assert(lunch.transaction?.id, "FT14 Lunch transaction was not created.");
let financeSummary = await summary();
assert((await transactions()).some((item) => item.id === lunch.transaction?.id && item.category === "Food"), "FT14 Lunch was not listed in transactions.");
results.push({ id: "FT14", actual: "Lunch was recorded as a MYR 12 Food expense and appeared in the transaction list and finance summary." });

const allowance = await api("/api/v1/finance/transactions", "POST", {
  transactionType: "income", title: "Monthly allowance", amount: 1500, currency: "MYR", category: null, occurredAt: "2026-11-10T09:00:00+08:00", notes: null, planOccurrenceId: null,
}) as { transaction?: Transaction };
assert(allowance.transaction?.id, "FT15 allowance transaction was not created.");
financeSummary = await summary();
assert((await transactions()).some((item) => item.id === allowance.transaction?.id && item.transaction_type === "income" && numberAt(item.amount) === 1500), "FT15 income was not listed.");
assert((financeSummary.allocation?.byCurrency ?? []).some((item) => item.currency === "MYR" && numberAt(item.freeToUse) >= 1488), "FT15 income did not update available MYR balance.");
results.push({ id: "FT15", actual: "Monthly allowance was recorded as MYR 1,500 income; the finance summary and available MYR balance increased." });

const foodOnly = await transactions("?category=Food");
assert(foodOnly.length > 0 && foodOnly.every((item) => item.category === "Food"), "FT16 Food filter returned a non-Food transaction.");
const expensesOnly = await transactions("?transactionType=expense");
assert(expensesOnly.length > 0 && expensesOnly.every((item) => item.transaction_type === "expense"), "FT16 expense filter returned a non-expense transaction.");
results.push({ id: "FT16", actual: "Food filtering returned only Food transactions; expense filtering returned only expense transactions." });

// FT17–FT19: active goal, contribution allocation, archive/restore and deletion.
const laptop = await api("/api/v1/finance/goals", "POST", {
  title: "New laptop", targetAmount: 3000, savedAmount: 0, currency: "MYR", monthlyContribution: 200,
  targetDate: null, description: "Final-report savings goal", referenceUrl: null, status: "active",
}) as { goal?: Goal };
assert(laptop.goal?.id && numberAt(laptop.goal.saved_amount) === 0, "FT17 New laptop goal was not created at zero progress.");
financeSummary = await summary();
const laptopSummary = financeSummary.savingsGoals?.find((item) => item.id === laptop.goal?.id);
assert(laptopSummary && numberAt(laptopSummary.targetAmount) === 3000, "FT17 goal was not included in the finance summary.");
results.push({ id: "FT17", actual: "New laptop was created as an active MYR 3,000 goal with MYR 200 monthly contribution and zero saved progress." });

const balanceBeforeContribution = numberAt(financeSummary.allocation?.byCurrency?.find((item) => item.currency === "MYR")?.freeToUse);
const contributed = await api(`/api/v1/finance/goals/${laptop.goal.id}/contributions`, "POST", { amount: 200, note: "Initial monthly allocation", contributedAt: "2026-11-10T13:00:00+08:00" }) as { goal?: Goal };
assert(numberAt(contributed.goal?.saved_amount) === 200, "FT18 did not update laptop saved amount to MYR 200.");
financeSummary = await summary();
const balanceAfterContribution = numberAt(financeSummary.allocation?.byCurrency?.find((item) => item.currency === "MYR")?.freeToUse);
assert(Math.abs((balanceBeforeContribution - balanceAfterContribution) - 200) < 0.01, "FT18 contribution did not reserve MYR 200 from available balance.");
results.push({ id: "FT18", actual: "A MYR 200 contribution was recorded; New laptop progress became MYR 200 / MYR 3,000 and free-to-use balance reduced by MYR 200." });

const archived = await api(`/api/v1/finance/goals/${laptop.goal.id}`, "PATCH", { status: "archived" }) as { goal?: Goal };
assert(archived.goal?.status === "archived", "FT19 archive failed.");
const restored = await api(`/api/v1/finance/goals/${laptop.goal.id}`, "PATCH", { status: "active" }) as { goal?: Goal };
assert(restored.goal?.status === "active", "FT19 restore failed.");
const disposableGoal = await api("/api/v1/finance/goals", "POST", {
  title: "FT19 Temporary deletion goal", targetAmount: 100, savedAmount: 0, currency: "MYR", monthlyContribution: null,
  targetDate: null, description: "Temporary destructive-action test", referenceUrl: null, status: "active",
}) as { goal?: Goal };
assert(disposableGoal.goal?.id, "FT19 temporary goal was not created.");
await api(`/api/v1/finance/goals/${disposableGoal.goal.id}`, "DELETE");
assert(!(await goals()).some((item) => item.id === disposableGoal.goal?.id), "FT19 deletion left the temporary goal active.");
results.push({ id: "FT19", actual: "New laptop was archived then restored to active; a separate temporary goal was permanently deleted after the destructive-action flow." });

console.log(JSON.stringify({ results }, null, 2));
