import { useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
} from "react-native";
import type { Session } from "@supabase/supabase-js";

import {
  askAgent,
  completeDashboardReminder,
  createFinancialTransaction,
  createSavingsGoal,
  deferDashboardReminder,
  confirmOccurrenceDeferral,
  confirmOneTimeItem,
  confirmSavingsGoal,
  confirmRecurringPlan,
  loadDashboard,
  loadConversationMessages,
  loadFinanceSummary,
  loadFinancialTransactions,
  loadRecurringPlans,
  saveFinancialProfile,
  type AgentDraft,
  type AgentResponse,
  type DashboardData,
  type DashboardReminder,
  type FinanceSummary,
  type FinancialTransactionDraft,
  type FinancialTransaction,
  type RecurringPlan,
  type OneTimeItemDraft,
  type SavingsGoalDraft,
} from "./src/lib/agentApi";
import { supabase } from "./src/lib/supabase";
import { AuthScreen } from "./src/screens/AuthScreen";
import { AppShell } from "./src/components/layout/AppShell";
import { DashboardScreen } from "./src/screens/dashboard/DashboardScreen";
import { ScheduleScreen } from "./src/screens/schedule/ScheduleScreen";
import { RecurringScreen } from "./src/screens/recurring/RecurringScreen";
import { AgentScreen, type ConversationMessage } from "./src/screens/agent/AgentScreen";
import { FinanceScreen } from "./src/screens/finance/FinanceScreen";
import { ActivityEditorModal, type ActivityRepeat } from "./src/features/activities/components/ActivityEditorModal";
import { sameLocalDay } from "./src/utils/date";
import type { AppScreen } from "./src/models/navigation";

const emptyDraft: AgentDraft = {
  title: null,
  description: null,
  planType: null,
  amount: null,
  currency: null,
  frequency: null,
  startsAt: null,
  endsAt: null,
  dueDay: null,
  reminderOffsets: [],
  calendarSyncEnabled: null,
};

const emptyOneTimeDraft: OneTimeItemDraft = {
  title: null,
  itemType: null,
  scheduledAt: null,
  notes: null,
  reminderOffsets: [],
};

const emptySavingsGoalDraft: SavingsGoalDraft = {
  title: null,
  targetAmount: null,
  savedAmount: null,
  currency: null,
  monthlyContribution: null,
  targetDate: null,
  description: null,
  referenceUrl: null,
};

const emptyFinancialTransactionDraft: FinancialTransactionDraft = {
  transactionType: null,
  title: null,
  amount: null,
  currency: null,
  category: null,
  occurredAt: null,
  notes: null,
};

type Screen = AppScreen;

const isAgentDemoMode = process.env.EXPO_PUBLIC_AGENT_DEMO_MODE === "true";

function formatMoney(amount: number | string, currency = "MYR") {
  const numericAmount = Number(amount);
  return `${currency} ${Number.isFinite(numericAmount) ? numericAmount.toLocaleString("en-MY", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : amount}`;
}


export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [dashboard, setDashboard] = useState<DashboardData>({ today: [], upcoming: [], savingsGoals: [] });
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [dashboardActionId, setDashboardActionId] = useState<string | null>(null);
  const [recurringPlans, setRecurringPlans] = useState<RecurringPlan[]>([]);
  const [recurringError, setRecurringError] = useState<string | null>(null);
  const [selectedScheduleDate, setSelectedScheduleDate] = useState(new Date());
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(null);
  const [activityModalVisible, setActivityModalVisible] = useState(false);
  const [activityTitle, setActivityTitle] = useState("");
  const [activityDate, setActivityDate] = useState("");
  const [activityTime, setActivityTime] = useState("09:00");
  const [activityNotes, setActivityNotes] = useState("");
  const [activityRepeat, setActivityRepeat] = useState<ActivityRepeat>("none");
  const [activitySaving, setActivitySaving] = useState(false);
  const [activityFormError, setActivityFormError] = useState<string | null>(null);
  const [draft, setDraft] = useState<AgentDraft>(emptyDraft);
  const [oneTimeDraft, setOneTimeDraft] = useState<OneTimeItemDraft>(emptyOneTimeDraft);
  const [savingsGoalDraft, setSavingsGoalDraft] = useState<SavingsGoalDraft>(emptySavingsGoalDraft);
  const [financialTransactionDraft, setFinancialTransactionDraft] = useState<FinancialTransactionDraft>(emptyFinancialTransactionDraft);
  const [agentResponse, setAgentResponse] = useState<AgentResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [finance, setFinance] = useState<FinanceSummary | null>(null);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [financeLoading, setFinanceLoading] = useState(false);
  const [balanceInput, setBalanceInput] = useState("");
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalMonthly, setGoalMonthly] = useState("");
  const [transactionTitle, setTransactionTitle] = useState("");
  const [transactionAmount, setTransactionAmount] = useState("");
  const [transactionType, setTransactionType] = useState<"expense" | "income">("expense");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || isAgentDemoMode) return;

    loadConversationMessages(session.access_token)
      .then((storedMessages) => {
        setMessages(storedMessages.map((storedMessage) => ({
          id: storedMessage.id,
          role: storedMessage.role,
          text: storedMessage.content,
          sources: storedMessage.sources,
        })));
      })
      .catch(() => {
        // A conversation-history failure must not prevent the agent from working.
      });
  }, [session]);

  useEffect(() => {
    if (!session || !["dashboard", "schedule"].includes(screen)) return;

    setDashboardError(null);
    loadDashboard(session.access_token)
      .then(setDashboard)
      .catch((error) => {
        setDashboardError(error instanceof Error ? error.message : "Dashboard could not be loaded.");
      });
    if (screen === "dashboard") void refreshFinance();
  }, [screen, session]);

  useEffect(() => {
    if (!session || screen !== "recurring") return;
    setRecurringError(null);
    loadRecurringPlans(session.access_token)
      .then(setRecurringPlans)
      .catch((error) => setRecurringError(error instanceof Error ? error.message : "Recurring plans could not be loaded."));
  }, [screen, session]);

  useEffect(() => {
    if (!session || screen !== "finance") return;
    void refreshFinance();
  }, [screen, session]);

  async function refreshDashboard() {
    if (!session) return;
    setDashboardError(null);
    try {
      setDashboard(await loadDashboard(session.access_token));
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "Dashboard could not be loaded.");
    }
  }

  async function refreshFinance() {
    if (!session) return;
    setFinanceLoading(true);
    setFinanceError(null);
    try {
      const [summary, loadedTransactions] = await Promise.all([
        loadFinanceSummary(session.access_token),
        loadFinancialTransactions(session.access_token),
      ]);
      setFinance(summary);
      setTransactions(loadedTransactions);
      setBalanceInput(summary.profile ? String(summary.profile.availableBalance) : "");
    } catch (error) {
      setFinanceError(error instanceof Error ? error.message : "Finance could not be loaded.");
    } finally {
      setFinanceLoading(false);
    }
  }

  async function updateBalance() {
    if (!session) return;
    const balance = Number(balanceInput);
    if (!Number.isFinite(balance)) {
      setFinanceError("Enter a valid balance.");
      return;
    }
    setFinanceLoading(true);
    setFinanceError(null);
    try {
      await saveFinancialProfile(session.access_token, balance);
      await refreshFinance();
    } catch (error) {
      setFinanceError(error instanceof Error ? error.message : "Your balance could not be saved.");
      setFinanceLoading(false);
    }
  }

  async function addSavingsGoal() {
    if (!session) return;
    const targetAmount = Number(goalTarget);
    const monthlyContribution = goalMonthly.trim() ? Number(goalMonthly) : null;
    if (!goalTitle.trim() || !Number.isFinite(targetAmount) || targetAmount <= 0 || (monthlyContribution !== null && (!Number.isFinite(monthlyContribution) || monthlyContribution <= 0))) {
      setFinanceError("Add a goal name, a positive target, and an optional positive monthly amount.");
      return;
    }
    setFinanceLoading(true);
    setFinanceError(null);
    try {
      await createSavingsGoal(session.access_token, { title: goalTitle.trim(), targetAmount, monthlyContribution });
      setGoalTitle("");
      setGoalTarget("");
      setGoalMonthly("");
      await refreshFinance();
    } catch (error) {
      setFinanceError(error instanceof Error ? error.message : "The savings goal could not be saved.");
      setFinanceLoading(false);
    }
  }

  async function addTransaction() {
    if (!session) return;
    const amount = Number(transactionAmount);
    if (!transactionTitle.trim() || !Number.isFinite(amount) || amount <= 0) {
      setFinanceError("Add a transaction name and a positive amount.");
      return;
    }
    setFinanceLoading(true);
    setFinanceError(null);
    try {
      await createFinancialTransaction(session.access_token, {
        transactionType,
        title: transactionTitle.trim(),
        amount,
        occurredAt: new Date().toISOString(),
      });
      setTransactionTitle("");
      setTransactionAmount("");
      await refreshFinance();
    } catch (error) {
      setFinanceError(error instanceof Error ? error.message : "The transaction could not be saved.");
      setFinanceLoading(false);
    }
  }

  function openActivityEditor(defaultRepeat: "none" | "daily" | "weekly" | "monthly" = "none") {
    const selected = selectedScheduleDate;
    setActivityTitle("");
    setActivityNotes("");
    setActivityDate(`${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, "0")}-${String(selected.getDate()).padStart(2, "0")}`);
    setActivityTime("09:00");
    setActivityRepeat(defaultRepeat);
    setActivityFormError(null);
    setActivityModalVisible(true);
  }

  async function saveManualActivity() {
    if (!session) return;
    if (!activityTitle.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(activityDate) || !/^\d{2}:\d{2}$/.test(activityTime)) {
      setActivityFormError("Add a title, date, and time.");
      return;
    }
    const startsAt = `${activityDate}T${activityTime}:00+08:00`;
    setActivitySaving(true);
    setActivityFormError(null);
    try {
      if (activityRepeat === "none") {
        await confirmOneTimeItem(session.access_token, {
          title: activityTitle.trim(),
          itemType: "task",
          scheduledAt: startsAt,
          notes: activityNotes.trim() || null,
          reminderOffsets: [],
        });
      } else {
        await confirmRecurringPlan(session.access_token, {
          ...emptyDraft,
          title: activityTitle.trim(),
          description: activityNotes.trim() || null,
          planType: "activity",
          frequency: activityRepeat,
          startsAt,
          calendarSyncEnabled: true,
        });
      }
      setActivityModalVisible(false);
      await refreshDashboard();
      if (activityRepeat !== "none") setScreen("recurring");
    } catch (error) {
      setActivityFormError(error instanceof Error ? error.message : "The activity could not be saved.");
    } finally {
      setActivitySaving(false);
    }
  }

  async function completeReminder(reminder: DashboardReminder) {
    if (!session) return;
    const actionId = `${reminder.source}-${reminder.id}`;
    setDashboardActionId(actionId);
    setDashboardError(null);
    try {
      await completeDashboardReminder(session.access_token, reminder);
      await refreshDashboard();
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "The reminder could not be completed.");
    } finally {
      setDashboardActionId(null);
    }
  }

  async function sendToAgent(text: string) {
    const trimmedMessage = text.trim();
    if (!trimmedMessage || !session) return;

    setLoading(true);
    setErrorMessage(null);
    setMessages((current) => [...current, { id: `local-user-${Date.now()}`, role: "user", text: trimmedMessage }]);
    setMessage("");
    try {
      const response = await askAgent(session.access_token, trimmedMessage, draft, oneTimeDraft, savingsGoalDraft, financialTransactionDraft);
      setDraft(response.draft);
      setOneTimeDraft(response.oneTimeDraft);
      setSavingsGoalDraft(response.savingsGoalDraft);
      setFinancialTransactionDraft(response.financialTransactionDraft ?? emptyFinancialTransactionDraft);
      const transaction = response.financialTransactionDraft;
      if (response.action === "propose_one_time_item") {
        // A complete user request is authorization to save. Calendar sync is
        // handled after persistence so the database stays the source of truth.
        await confirmOneTimeItem(session.access_token, response.oneTimeDraft);
        setOneTimeDraft(emptyOneTimeDraft);
        setAgentResponse(null);
        setMessages((current) => [...current, { id: `local-agent-${Date.now()}`, role: "agent", text: `Saved your reminder for ${response.oneTimeDraft.title}.` }]);
      } else if (response.action === "propose_recurring_plan") {
        await confirmRecurringPlan(session.access_token, response.draft);
        setDraft(emptyDraft);
        setAgentResponse(null);
        setMessages((current) => [...current, { id: `local-agent-${Date.now()}`, role: "agent", text: `Saved your plan for ${response.draft.title}.` }]);
      } else if (response.action === "propose_savings_goal") {
        await confirmSavingsGoal(session.access_token, response.savingsGoalDraft);
        setSavingsGoalDraft(emptySavingsGoalDraft);
        setAgentResponse(null);
        setMessages((current) => [...current, { id: `local-agent-${Date.now()}`, role: "agent", text: `Saved your savings goal for ${response.savingsGoalDraft.title}.` }]);
      } else if (response.action === "propose_financial_transaction" && transaction?.transactionType && transaction.title && transaction.amount && transaction.currency && transaction.occurredAt) {
        const recordedTitle = transaction.title;
        const recordedAmount = transaction.amount;
        const recordedCurrency = transaction.currency;
        await createFinancialTransaction(session.access_token, {
          transactionType: transaction.transactionType,
          title: recordedTitle,
          amount: recordedAmount,
          currency: recordedCurrency,
          category: transaction.category ?? undefined,
          occurredAt: transaction.occurredAt,
        });
        setFinancialTransactionDraft(emptyFinancialTransactionDraft);
        setAgentResponse(null);
        setMessages((current) => [...current, { id: `local-agent-${Date.now()}`, role: "agent", text: `Recorded ${recordedTitle}: ${formatMoney(recordedAmount, recordedCurrency)}.` }]);
      } else if (response.action === "propose_defer_occurrence" && response.occurrenceId && response.deferDays && response.reminderSource) {
        if (response.reminderSource === "recurring") {
          await confirmOccurrenceDeferral(session.access_token, response.occurrenceId, response.deferDays);
        } else {
          await deferDashboardReminder(session.access_token, response.reminderSource, response.occurrenceId, response.deferDays);
        }
        const dayLabel = response.deferDays === 1 ? "tomorrow" : `in ${response.deferDays} days`;
        setAgentResponse(null);
        setMessages((current) => [...current, { id: `local-agent-${Date.now()}`, role: "agent", text: `Done. I moved it to ${dayLabel}.` }]);
      } else {
        setAgentResponse(response);
        setMessages((current) => [...current, { id: `local-agent-${Date.now()}`, role: "agent", text: response.question, sources: response.sources }]);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The agent could not respond. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const selectedDayItems = useMemo(() => [...dashboard.today, ...dashboard.upcoming]
    .filter((item) => sameLocalDay(new Date(item.effectiveFor), selectedScheduleDate))
    .sort((left, right) => left.effectiveFor.localeCompare(right.effectiveFor)), [dashboard, selectedScheduleDate]);
  if (!session) {
    return <AuthScreen />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#f7f8fc" }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <AppShell screen={screen} onAccountPress={() => supabase.auth.signOut()} onNavigate={setScreen}>
          {screen === "dashboard" && <DashboardScreen dashboard={dashboard} finance={finance} error={dashboardError} completingId={dashboardActionId} onComplete={completeReminder} onViewSchedule={() => setScreen("schedule")} />}
          {screen === "schedule" && <ScheduleScreen selectedDate={selectedScheduleDate} items={selectedDayItems} error={dashboardError} expandedId={expandedScheduleId} onSelectDate={setSelectedScheduleDate} onToggleItem={(id) => setExpandedScheduleId((current) => current === id ? null : id)} onCreate={() => openActivityEditor()} />}
          {screen === "recurring" && <RecurringScreen plans={recurringPlans} error={recurringError} onCreate={() => openActivityEditor("weekly")} />}
          {screen === "finance" && <FinanceScreen finance={finance} transactions={transactions} loading={financeLoading} error={financeError} balance={balanceInput} goalTitle={goalTitle} goalTarget={goalTarget} goalMonthly={goalMonthly} transactionTitle={transactionTitle} transactionAmount={transactionAmount} transactionType={transactionType} onBalanceChange={setBalanceInput} onGoalTitleChange={setGoalTitle} onGoalTargetChange={setGoalTarget} onGoalMonthlyChange={setGoalMonthly} onTransactionTitleChange={setTransactionTitle} onTransactionAmountChange={setTransactionAmount} onTransactionTypeChange={setTransactionType} onSaveBalance={updateBalance} onAddGoal={addSavingsGoal} onAddTransaction={addTransaction} />}
          {screen === "agent" && <AgentScreen messages={messages} message={message} loading={loading} error={errorMessage} response={agentResponse} onMessageChange={setMessage} onSend={sendToAgent} />}
        </AppShell>
        <ActivityEditorModal visible={activityModalVisible} title={activityTitle} date={activityDate} time={activityTime} notes={activityNotes} repeat={activityRepeat} saving={activitySaving} error={activityFormError} onClose={() => setActivityModalVisible(false)} onTitleChange={setActivityTitle} onDateChange={setActivityDate} onTimeChange={setActivityTime} onNotesChange={setActivityNotes} onRepeatChange={setActivityRepeat} onSave={saveManualActivity} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
