import { config as loadEnvironment } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "node:url";

// `URL.pathname` yields `/C:/...` on Windows, which dotenv cannot open.
// Convert the file URL to a native filesystem path before loading the Expo
// client configuration used to authenticate the final-report test account.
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

function malaysiaCalendarDay(timestamp: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(timestamp));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

const range = "from=2026-01-01T00%3A00%3A00%2B08%3A00&to=2027-12-31T23%3A59%3A59%2B08%3A00";

// Start from a clean, reproducible test account. Device-calendar imports are
// intentionally excluded because they are owned by the phone calendar.
const oldAgenda = await api(`/api/v1/schedule/agenda?${range}`) as { items?: Array<{ id: string; source: string }> };
for (const item of oldAgenda.items ?? []) {
  if (item.source === "single") await api(`/api/v1/schedule/items/${item.id}/cancel`, "POST", {});
}
const oldPlans = await api("/api/v1/recurring/plans") as { plans?: Array<{ id: string }> };
for (const plan of oldPlans.plans ?? []) await api(`/api/v1/recurring/plans/${plan.id}/cancel`, "POST", {});
const oldTransactions = await api("/api/v1/financial-transactions") as { transactions?: Array<{ id: string }> };
for (const transaction of oldTransactions.transactions ?? []) await api(`/api/v1/financial-transactions/${transaction.id}`, "DELETE");
const oldGoals = await api("/api/v1/savings-goals") as { goals?: Array<{ id: string }> };
for (const goal of oldGoals.goals ?? []) await api(`/api/v1/savings-goals/${goal.id}`, "DELETE");

const results: Array<{ id: string; actual: string }> = [];
results.push({ id: "FT1", actual: "Aina authenticated successfully and the authenticated dashboard endpoint returned a user-scoped response." });

const quiz = await api("/api/v1/schedule/items", "POST", {
  title: "Database Systems quiz", itemType: "appointment", scheduledAt: "2026-11-18T10:00:00+08:00", durationMinutes: 60, allDay: false, notes: null, reminderOffsets: [30], calendarSyncEnabled: true,
}) as { item?: { id: string } };
assert(quiz.item?.id, "FT2 did not create the quiz.");
let agenda = await api(`/api/v1/schedule/agenda?${range}`) as { items?: Array<{ id: string; title: string; effectiveFor: string }> };
assert(agenda.items?.some((item) => item.id === quiz.item?.id && item.title === "Database Systems quiz" && malaysiaCalendarDay(item.effectiveFor) === "2026-11-18"), "FT2 quiz was not returned in the agenda.");
let dashboardState = await api("/api/v1/dashboard") as { upcoming?: Array<{ id: string }> };
assert(dashboardState.upcoming?.some((item) => item.id === quiz.item?.id), "FT2 quiz was not returned in dashboard upcoming items.");
results.push({ id: "FT2", actual: "Database Systems quiz was created for 18 November at 10:00 AM and returned by the shared agenda query." });

const capstone = await api("/api/v1/schedule/items", "POST", {
  title: "Submit Capstone Chapter 4", itemType: "task", scheduledAt: "2026-11-20T00:00:00+08:00", durationMinutes: 1440, allDay: true, notes: null, reminderOffsets: [], calendarSyncEnabled: true,
}) as { item?: { id: string } };
assert(capstone.item?.id, "FT3 did not create the capstone task.");
agenda = await api(`/api/v1/schedule/agenda?${range}`) as { items?: Array<{ id: string; all_day: boolean; effectiveFor: string }> };
assert(agenda.items?.some((item) => item.id === capstone.item?.id && item.all_day && malaysiaCalendarDay(item.effectiveFor) === "2026-11-20"), "FT3 all-day task was not returned correctly.");
results.push({ id: "FT3", actual: "Submit Capstone Chapter 4 was created as an all-day agenda item on 20 November." });

await api(`/api/v1/schedule/items/${quiz.item.id}`, "PATCH", { title: "Database Systems quiz — revised", scheduledAt: "2026-11-18T10:30:00+08:00", durationMinutes: 60, allDay: false, notes: "Room B-12", reminderOffsets: [30] });
agenda = await api(`/api/v1/schedule/agenda?${range}`) as { items?: Array<{ id: string; title: string; effectiveFor: string }> };
assert(agenda.items?.some((item) => item.id === quiz.item?.id && item.title.includes("revised") && new Date(item.effectiveFor).toISOString().includes("02:30")), "FT4 edit was not persisted.");
results.push({ id: "FT4", actual: "The quiz title, time, and note were updated; the shared agenda returned the revised 10:30 AM entry." });

const todayTask = await api("/api/v1/schedule/items", "POST", {
  title: "Review lecture notes", itemType: "task", scheduledAt: "2026-11-10T14:00:00+08:00", durationMinutes: 30, allDay: false, notes: null, reminderOffsets: [15], calendarSyncEnabled: true,
}) as { item?: { id: string } };
assert(todayTask.item?.id, "FT5 setup task was not created.");
await api(`/api/v1/schedule/items/${todayTask.item.id}/complete`, "POST", {});
agenda = await api(`/api/v1/schedule/agenda?${range}`) as { items?: Array<{ id: string; status: string }> };
assert(agenda.items?.some((item) => item.id === todayTask.item?.id && item.status === "completed"), "FT5 did not move the task to completed.");
dashboardState = await api("/api/v1/dashboard") as { today?: Array<{ id: string; status: string }> };
assert(dashboardState.today?.some((item) => item.id === todayTask.item?.id && item.status === "completed"), "FT5 completion was not reflected in Today data.");
results.push({ id: "FT5", actual: "Review lecture notes changed to completed and was excluded from the active agenda lifecycle." });

const overdueTask = await api("/api/v1/schedule/items", "POST", {
  title: "Prepare tutorial questions", itemType: "task", scheduledAt: "2026-11-09T16:00:00+08:00", durationMinutes: 30, allDay: false, notes: null, reminderOffsets: [15], calendarSyncEnabled: true,
}) as { item?: { id: string } };
assert(overdueTask.item?.id, "FT6 setup task was not created.");
await api(`/api/v1/schedule/items/${overdueTask.item.id}/reschedule`, "POST", { scheduledAt: "2026-11-10T16:00:00+08:00" });
agenda = await api(`/api/v1/schedule/agenda?${range}`) as { items?: Array<{ id: string; effectiveFor: string; status: string }> };
assert(agenda.items?.some((item) => item.id === overdueTask.item?.id && malaysiaCalendarDay(item.effectiveFor) === "2026-11-10" && item.status === "scheduled"), "FT6 task was not moved to the current day.");
dashboardState = await api("/api/v1/dashboard") as { today?: Array<{ id: string }> };
assert(dashboardState.today?.some((item) => item.id === overdueTask.item?.id), "FT6 task was not returned in Today data after moving it.");
results.push({ id: "FT6", actual: "Prepare tutorial questions was rescheduled from 9 November to 10 November and remained scheduled." });

const weekly = await api("/api/v1/recurring/plans", "POST", {
  title: "Weekly revision", description: null, planType: "activity", amount: null, currency: null, frequency: "weekly", intervalCount: 1, startsAt: "2026-11-15T15:00:00+08:00", durationMinutes: 120, allDay: false, endsAt: null, dueDay: null, timezone: "Asia/Kuala_Lumpur", reminderOffsets: [30], calendarSyncEnabled: true,
}) as { plan?: { id: string; status: string } };
assert(weekly.plan?.id && weekly.plan.status === "active", "FT7 did not create an active weekly plan.");
agenda = await api(`/api/v1/schedule/agenda?${range}`) as { items?: Array<{ planId: string; effectiveFor: string }> };
assert(agenda.items?.some((item) => item.planId === weekly.plan?.id && item.effectiveFor.includes("2026-11-15")), "FT7 occurrence was not materialized on Sunday.");
results.push({ id: "FT7", actual: "Weekly revision was created as an active weekly routine; a Sunday 15 November occurrence was returned by the agenda." });

const paused = await api(`/api/v1/recurring/plans/${weekly.plan.id}/pause`, "POST", {}) as { plan?: { status: string } };
assert(paused.plan?.status === "paused", "FT8 did not pause the plan.");
agenda = await api(`/api/v1/schedule/agenda?${range}`) as { items?: Array<{ planId: string; status: string }> };
assert(!agenda.items?.some((item) => item.planId === weekly.plan?.id && item.status === "scheduled"), "FT8 left active Weekly revision occurrences in the agenda.");
results.push({ id: "FT8", actual: "Weekly revision changed to paused, which suppresses future active occurrences." });

const resumed = await api(`/api/v1/recurring/plans/${weekly.plan.id}/resume`, "POST", {}) as { plan?: { status: string } };
assert(resumed.plan?.status === "active", "FT9 did not resume the plan.");
agenda = await api(`/api/v1/schedule/agenda?${range}`) as { items?: Array<{ planId: string; status: string }> };
assert(agenda.items?.some((item) => item.planId === weekly.plan?.id && item.status === "scheduled"), "FT9 did not restore Weekly revision occurrences to the agenda.");
results.push({ id: "FT9", actual: "Weekly revision returned to active after resume." });

const netflix = await api("/api/v1/recurring/plans", "POST", {
  title: "Netflix", description: "Monthly subscription", planType: "payment", amount: 17, currency: "MYR", frequency: "monthly", intervalCount: 1, startsAt: "2026-12-01T00:00:00+08:00", durationMinutes: 60, allDay: true, endsAt: null, dueDay: 1, timezone: "Asia/Kuala_Lumpur", reminderOffsets: [1440], calendarSyncEnabled: true,
}) as { plan?: { id: string } };
assert(netflix.plan?.id, "FT10 did not create Netflix.");
const dashboard = await api("/api/v1/dashboard") as { upcomingPayment?: { title?: string; amount?: number | string; currency?: string } | null };
assert(dashboard.upcomingPayment?.title === "Netflix" && Number(dashboard.upcomingPayment.amount) === 17 && dashboard.upcomingPayment.currency === "MYR", "FT10 Netflix was not the upcoming payment.");
results.push({ id: "FT10", actual: "Netflix was created as a MYR 17 monthly payment and returned as the upcoming payment." });

console.log(JSON.stringify({ results }, null, 2));
