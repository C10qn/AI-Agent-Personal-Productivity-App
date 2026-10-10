import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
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
  rescheduleDashboardReminder,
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
  type WebSource,
} from "./src/lib/agentApi";
import { supabase } from "./src/lib/supabase";
import { AuthScreen } from "./src/screens/AuthScreen";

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

type Message = { id: string; role: "user" | "agent"; text: string; sources?: WebSource[] };
type Screen = "agent" | "dashboard" | "finance" | "recurring" | "schedule";

const isAgentDemoMode = process.env.EXPO_PUBLIC_AGENT_DEMO_MODE === "true";

function formatDraftDate(value: string | null) {
  if (!value) return "Not set";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatReminderDate(value: string) {
  return new Date(value).toLocaleDateString("en-MY", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatReminderDetails(reminder: DashboardReminder) {
  const payment = reminder.amount && reminder.currency ? ` · ${reminder.currency} ${reminder.amount}` : "";
  const dueDay = reminder.dueDay ? ` · Due day ${reminder.dueDay}` : "";
  const deferred = reminder.status === "deferred" ? " · Moved" : "";
  return `${formatReminderDate(reminder.effectiveFor)}${payment}${dueDay}${deferred}`;
}

function formatMoney(amount: number | string, currency = "MYR") {
  const numericAmount = Number(amount);
  return `${currency} ${Number.isFinite(numericAmount) ? numericAmount.toLocaleString("en-MY", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : amount}`;
}

function formatShortDate(value: string | null) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-MY", { month: "short", year: "numeric" });
}

function tomorrowDateInput() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
}

function startOfWeek(date: Date) {
  const start = new Date(date);
  const weekday = start.getDay();
  start.setDate(start.getDate() - ((weekday + 6) % 7));
  start.setHours(0, 0, 0, 0);
  return start;
}

function sameLocalDay(left: Date, right: Date) {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" });
}

function greetingForNow() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

function repeatLabel(frequency: RecurringPlan["frequency"]) {
  return frequency === "daily" ? "Every day" : frequency === "weekly" ? "Every week" : frequency === "monthly" ? "Every month" : frequency === "yearly" ? "Every year" : "Custom repeat";
}

export default function App() {
  const { width } = useWindowDimensions();
  const [session, setSession] = useState<Session | null>(null);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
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
  const [activityRepeat, setActivityRepeat] = useState<"none" | "daily" | "weekly" | "monthly">("none");
  const [activitySaving, setActivitySaving] = useState(false);
  const [activityFormError, setActivityFormError] = useState<string | null>(null);
  const [rescheduleReminder, setRescheduleReminder] = useState<DashboardReminder | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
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

  async function rescheduleReminderTo(reminder: DashboardReminder, scheduledAt: string) {
    if (!session || !scheduledAt.trim()) return;
    const actionId = `${reminder.source}-${reminder.id}`;
    setDashboardActionId(actionId);
    setDashboardError(null);
    try {
      await rescheduleDashboardReminder(session.access_token, reminder, scheduledAt.trim());
      setRescheduleReminder(null);
      setRescheduleDate("");
      await refreshDashboard();
    } catch (error) {
      setDashboardError(error instanceof Error ? error.message : "The reminder could not be rescheduled.");
    } finally {
      setDashboardActionId(null);
    }
  }

  function renderReminderCard(reminder: DashboardReminder) {
    const actionId = `${reminder.source}-${reminder.id}`;
    const isUpdating = dashboardActionId === actionId;
    const isRescheduling = rescheduleReminder?.source === reminder.source && rescheduleReminder.id === reminder.id;

    return (
      <View key={actionId} style={styles.reminderCard}>
        <Text style={styles.reminderType}>{reminder.planType === "payment" ? "PAYMENT" : "REMINDER"}</Text>
        <Text style={styles.reminderTitle}>{reminder.title}</Text>
        <Text style={styles.reminderDetail}>{formatReminderDetails(reminder)}</Text>
        <View style={styles.reminderActions}>
          <Pressable disabled={isUpdating} onPress={() => completeReminder(reminder)} style={styles.completeAction}><Text style={styles.completeActionText}>Complete</Text></Pressable>
          <Pressable disabled={isUpdating} onPress={() => rescheduleReminderTo(reminder, tomorrowDateInput())} style={styles.secondaryAction}><Text style={styles.secondaryActionText}>Tomorrow</Text></Pressable>
          <Pressable disabled={isUpdating} onPress={() => { setRescheduleReminder(reminder); setRescheduleDate(""); }} style={styles.secondaryAction}><Text style={styles.secondaryActionText}>Change date</Text></Pressable>
        </View>
        {isRescheduling && <View style={styles.rescheduleRow}>
          <TextInput autoCapitalize="none" onChangeText={setRescheduleDate} placeholder="YYYY-MM-DD or date-time" style={styles.rescheduleInput} value={rescheduleDate} />
          <Pressable disabled={isUpdating || !rescheduleDate.trim()} onPress={() => rescheduleReminderTo(reminder, rescheduleDate)} style={styles.saveDateAction}><Text style={styles.primaryButtonText}>Save</Text></Pressable>
        </View>}
        {isUpdating && <ActivityIndicator color="#4355c5" size="small" />}
      </View>
    );
  }

  function renderSavingsGoalCard(goal: DashboardData["savingsGoals"][number]) {
    return <View key={goal.id} style={styles.goalCard}>
      <View style={styles.goalHeading}><Text style={styles.reminderTitle}>{goal.title}</Text><Text style={styles.goalPercent}>{goal.progressPercent}%</Text></View>
      <Text style={styles.reminderDetail}>{formatMoney(goal.savedAmount, goal.currency)} saved of {formatMoney(goal.targetAmount, goal.currency)}</Text>
      <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${goal.progressPercent}%` }]} /></View>
      <Text style={styles.reminderDetail}>{goal.remainingAmount > 0 ? `${formatMoney(goal.remainingAmount, goal.currency)} remaining` : "Goal reached"}</Text>
    </View>;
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
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = startOfWeek(selectedScheduleDate);
    date.setDate(date.getDate() + index);
    return date;
  }), [selectedScheduleDate]);
  const isWide = width >= 768;
  const activeRecurringPlans = recurringPlans.filter((plan) => plan.status === "active");
  const pausedRecurringPlans = recurringPlans.filter((plan) => plan.status === "paused");

  function renderAgendaItem(reminder: DashboardReminder) {
    const actionId = `${reminder.source}-${reminder.id}`;
    const isUpdating = dashboardActionId === actionId;
    return <View key={actionId} style={styles.agendaItem}>
      <Text style={styles.agendaTime}>{formatTime(reminder.effectiveFor)}</Text>
      <Text numberOfLines={1} style={styles.agendaTitle}>{reminder.title}</Text>
      <Pressable accessibilityLabel={`Complete ${reminder.title}`} disabled={isUpdating} onPress={() => completeReminder(reminder)} style={styles.checkButton}>
        <Text style={styles.checkButtonText}>{isUpdating ? "…" : "✓"}</Text>
      </Pressable>
    </View>;
  }

  function renderScheduleItem(reminder: DashboardReminder) {
    const id = `${reminder.source}-${reminder.id}`;
    const isExpanded = expandedScheduleId === id;
    return <Pressable key={id} onPress={() => setExpandedScheduleId(isExpanded ? null : id)} style={styles.scheduleItem}>
      <Text style={styles.scheduleTime}>{formatTime(reminder.effectiveFor)}</Text>
      <View style={styles.scheduleCard}>
        <Text style={styles.scheduleStatus}>{reminder.status.toUpperCase()}</Text>
        <Text style={styles.scheduleTitle}>{reminder.title}</Text>
        {isExpanded && <View style={styles.scheduleExpanded}>
          <Text style={styles.reminderDetail}>{formatReminderDetails(reminder)}</Text>
          <View style={styles.detailActions}><Pressable style={styles.outlineAction}><Text style={styles.outlineActionText}>Edit</Text></Pressable><Pressable style={styles.destructiveAction}><Text style={styles.destructiveActionText}>Delete</Text></Pressable></View>
        </View>}
      </View>
    </Pressable>;
  }

  function renderRecurringCard(plan: RecurringPlan) {
    const isPaused = plan.status === "paused";
    return <Pressable key={plan.id} style={[styles.recurringCard, isPaused && styles.pausedCard]}>
      <View style={styles.recurringCardHeader}><View><Text style={styles.recurringTitle}>{plan.title}</Text><Text style={styles.reminderDetail}>{repeatLabel(plan.frequency)} · Starts {formatDraftDate(plan.starts_at)}</Text></View><Pressable accessibilityLabel={`Manage ${plan.title}`} hitSlop={8} style={styles.moreButton}><Text style={styles.moreButtonText}>•••</Text></Pressable></View>
      {plan.amount && plan.currency ? <Text style={styles.recurringAmount}>{formatMoney(plan.amount, plan.currency)}</Text> : <Text style={styles.recurringStatus}>{isPaused ? "Paused" : "Active"}</Text>}
    </Pressable>;
  }

  if (!session) {
    return <AuthScreen />;
  }

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <View style={styles.topAppBar}>
          <Text style={styles.topAppBarTitle}>{screen === "dashboard" ? "Dashboard" : screen === "recurring" ? "Recurring" : screen === "schedule" ? "Schedule" : screen === "finance" ? "Finance" : "Agent"}</Text>
          <Pressable accessibilityLabel="Account and settings" onPress={() => supabase.auth.signOut()} style={styles.accountButton}><Text style={styles.accountIcon}>◯</Text></Pressable>
        </View>
        <View style={styles.appShell}>
          {isWide && <View style={styles.navigationRail}>
            {([ ["dashboard", "⌂", "Dashboard"], ["recurring", "☑", "Recurring"], ["agent", "⌕", "Agent"], ["schedule", "▣", "Schedule"], ["finance", "$", "Finance"] ] as const).map(([target, icon, label]) => <Pressable key={target} onPress={() => setScreen(target)} style={[styles.railDestination, screen === target && styles.railDestinationActive]}><Text style={styles.navIcon}>{icon}</Text><Text style={[styles.railLabel, screen === target && styles.railLabelActive]}>{label}</Text></Pressable>)}
          </View>}
        <ScrollView contentContainerStyle={[styles.messages, isWide && styles.wideMessages]}>
          {screen === "dashboard" ? (<>
            <View style={styles.greeting}><Text style={styles.greetingTitle}>{greetingForNow()}</Text><Text style={styles.greetingDate}>{new Date().toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long" })}</Text></View>
            {dashboardError && <Text style={styles.errorText}>{dashboardError}</Text>}
            <View style={styles.agendaCard}>
              <View style={styles.agendaHeading}><Text style={styles.sectionTitle}>Today’s agenda</Text><Pressable onPress={() => setScreen("schedule")}><Text style={styles.viewSchedule}>View full schedule</Text></Pressable></View>
              <ScrollView nestedScrollEnabled style={styles.agendaList} contentContainerStyle={styles.agendaListContent}>
                {!dashboardError && dashboard.today.length === 0 ? <Text style={styles.agendaEmpty}>Nothing planned for today</Text> : dashboard.today.map(renderAgendaItem)}
              </ScrollView>
            </View>
            {dashboard.savingsGoals.map(renderSavingsGoalCard)}
            {finance?.month.totalsByCurrency.length ? <View style={styles.monthCard}><Text style={styles.sectionTitle}>This month</Text>{finance.month.totalsByCurrency.map((total) => <View key={total.currency} style={styles.monthlyDashboardRow}><Text style={styles.reminderTitle}>{total.currency}</Text><Text style={styles.incomeText}>Income {formatMoney(total.income, total.currency)}</Text><Text style={styles.expenseText}>Spent {formatMoney(total.expenses, total.currency)}</Text><Text style={styles.netText}>Net {formatMoney(total.net, total.currency)}</Text></View>)}</View> : null}
          </>) : screen === "schedule" ? (<>
            <View style={styles.scheduleTopRow}><Pressable onPress={() => openActivityEditor()} style={styles.addButton}><Text style={styles.addButtonText}>+ Add</Text></Pressable></View>
            <View style={styles.monthHeading}><Pressable onPress={() => { const next = new Date(selectedScheduleDate); next.setDate(next.getDate() - 7); setSelectedScheduleDate(next); }}><Text style={styles.monthArrow}>‹</Text></Pressable><Text style={styles.monthTitle}>{selectedScheduleDate.toLocaleDateString("en-MY", { month: "long", year: "numeric" })}</Text><Pressable onPress={() => { const next = new Date(selectedScheduleDate); next.setDate(next.getDate() + 7); setSelectedScheduleDate(next); }}><Text style={styles.monthArrow}>›</Text></Pressable></View>
            <View style={styles.weekStrip}>{weekDays.map((day) => <Pressable key={day.toISOString()} onPress={() => setSelectedScheduleDate(day)} style={styles.weekDay}><Text style={styles.weekdayName}>{day.toLocaleDateString("en-MY", { weekday: "short" })}</Text><View style={[styles.weekdayNumber, sameLocalDay(day, selectedScheduleDate) && styles.weekdayNumberSelected]}><Text style={[styles.weekdayNumberText, sameLocalDay(day, selectedScheduleDate) && styles.weekdayNumberTextSelected]}>{day.getDate()}</Text></View></Pressable>)}</View>
            <View style={styles.selectedDateRow}><Text style={styles.selectedDate}>{selectedScheduleDate.toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long" })}</Text><Pressable onPress={() => setSelectedScheduleDate(new Date())}><Text style={styles.viewSchedule}>Today</Text></Pressable></View>
            {dashboardError && <Text style={styles.errorText}>{dashboardError}</Text>}
            {!dashboardError && selectedDayItems.length === 0 ? <Text style={styles.emptyCard}>Nothing planned for this day.</Text> : selectedDayItems.map(renderScheduleItem)}
          </>) : screen === "recurring" ? (<>
            <View style={styles.pageActionRow}><Text style={styles.sectionTitle}>Recurring plans</Text><Pressable onPress={() => openActivityEditor("weekly")} style={styles.addButton}><Text style={styles.addButtonText}>+ Add</Text></Pressable></View>
            {recurringError && <Text style={styles.errorText}>{recurringError}</Text>}
            {activeRecurringPlans.length === 0 && pausedRecurringPlans.length === 0 && !recurringError ? <Text style={styles.emptyCard}>No recurring activities yet.</Text> : <><Text style={styles.sectionTitle}>Active</Text>{activeRecurringPlans.map(renderRecurringCard)}{pausedRecurringPlans.length > 0 && <><Text style={styles.sectionTitle}>Paused</Text>{pausedRecurringPlans.map(renderRecurringCard)}</>}</>}
          </>) : screen === "finance" ? (<>
            {financeError && <Text style={styles.errorText}>{financeError}</Text>}
            {financeLoading && !finance && <View style={styles.thinkingRow}><ActivityIndicator color="#4355c5" /><Text style={styles.thinkingText}>Loading finances…</Text></View>}
            <Text style={styles.sectionTitle}>Available money</Text>
            <View style={styles.financeCard}>
              <Text style={styles.financeAmount}>{finance?.profile ? formatMoney(finance.profile.availableBalance, finance.profile.currency) : "Not provided"}</Text>
              <Text style={styles.reminderDetail}>Optional — this is only the balance you choose to tell the app.</Text>
              <View style={styles.inlineForm}>
                <TextInput keyboardType="decimal-pad" onChangeText={setBalanceInput} placeholder="Current balance (MYR)" style={styles.financeInput} value={balanceInput} />
                <Pressable disabled={financeLoading || !balanceInput.trim()} onPress={updateBalance} style={styles.saveDateAction}><Text style={styles.primaryButtonText}>Save</Text></Pressable>
              </View>
            </View>
            <Text style={styles.sectionTitle}>This month</Text>
            {finance?.month.totalsByCurrency.length ? finance.month.totalsByCurrency.map((total) => <View key={total.currency} style={styles.financeCard}>
              <Text style={styles.reminderTitle}>{total.currency}</Text>
              <View style={styles.monthlyTotals}><Text style={styles.incomeText}>In: {formatMoney(total.income, total.currency)}</Text><Text style={styles.expenseText}>Out: {formatMoney(total.expenses, total.currency)}</Text><Text style={styles.netText}>Net: {formatMoney(total.net, total.currency)}</Text></View>
            </View>) : <Text style={styles.emptyCard}>No income or spending recorded this month.</Text>}
            <Text style={styles.sectionTitle}>Savings goals</Text>
            {finance?.savingsGoals.map(renderSavingsGoalCard)}
            <View style={styles.financeCard}>
              <Text style={styles.reminderTitle}>Add a savings goal</Text>
              <TextInput onChangeText={setGoalTitle} placeholder="Goal, e.g. MacBook Air" style={styles.financeInput} value={goalTitle} />
              <View style={styles.inlineForm}><TextInput keyboardType="decimal-pad" onChangeText={setGoalTarget} placeholder="Target amount" style={styles.financeInput} value={goalTarget} /><TextInput keyboardType="decimal-pad" onChangeText={setGoalMonthly} placeholder="Monthly saving (optional)" style={styles.financeInput} value={goalMonthly} /></View>
              <Pressable disabled={financeLoading} onPress={addSavingsGoal} style={styles.financeButton}><Text style={styles.primaryButtonText}>Add goal</Text></Pressable>
            </View>
            <Text style={styles.sectionTitle}>Recent transactions</Text>
            {transactions.length === 0 && <Text style={styles.emptyCard}>No transactions yet. You can add one here or tell your agent.</Text>}
            {transactions.slice(0, 5).map((transaction) => <View key={transaction.id} style={styles.transactionCard}><View><Text style={styles.reminderTitle}>{transaction.title}</Text><Text style={styles.reminderDetail}>{new Date(transaction.occurred_at).toLocaleDateString("en-MY")}</Text></View><Text style={transaction.transaction_type === "income" ? styles.incomeText : styles.expenseText}>{transaction.transaction_type === "income" ? "+" : "−"}{formatMoney(transaction.amount, transaction.currency)}</Text></View>)}
            <View style={styles.financeCard}>
              <Text style={styles.reminderTitle}>Record spending or income</Text>
              <View style={styles.typeButtons}><Pressable onPress={() => setTransactionType("expense")} style={[styles.typeButton, transactionType === "expense" && styles.typeButtonSelected]}><Text style={styles.typeButtonText}>Expense</Text></Pressable><Pressable onPress={() => setTransactionType("income")} style={[styles.typeButton, transactionType === "income" && styles.typeButtonSelected]}><Text style={styles.typeButtonText}>Income</Text></Pressable></View>
              <View style={styles.inlineForm}><TextInput onChangeText={setTransactionTitle} placeholder="What was it?" style={styles.financeInput} value={transactionTitle} /><TextInput keyboardType="decimal-pad" onChangeText={setTransactionAmount} placeholder="Amount" style={styles.financeInput} value={transactionAmount} /></View>
              <Pressable disabled={financeLoading} onPress={addTransaction} style={styles.financeButton}><Text style={styles.primaryButtonText}>Save transaction</Text></Pressable>
            </View>
          </>) : (<>
            {messages.length === 0 && <Text style={styles.hint}>Try: “I need to pay rent for the next two years.”</Text>}
            {messages.map((item) => (
              <View key={item.id} style={[styles.bubble, item.role === "user" ? styles.userBubble : styles.agentBubble]}>
                <Text style={item.role === "user" ? styles.userText : styles.agentText}>{item.text}</Text>
                {item.role === "agent" && item.sources && item.sources.length > 0 && (
                  <View style={styles.sourceList}>
                    <Text style={styles.sourceHeading}>Sources</Text>
                    {item.sources.map((source) => (
                      <Pressable key={source.url} onPress={() => Linking.openURL(source.url)}>
                        <Text numberOfLines={1} style={styles.sourceLink}>{source.title}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            ))}
            {loading && (
              <View style={styles.thinkingRow}>
                <ActivityIndicator color="#4355c5" size="small" />
                <Text style={styles.thinkingText}>Agent is thinking...</Text>
              </View>
            )}
            {agentResponse?.action === "ask_question" && agentResponse.options.length > 0 && (
              <View style={styles.options}>
                {agentResponse.options.map((option) => (
                  <Pressable disabled={loading} key={option.value} onPress={() => sendToAgent(option.value)} style={styles.optionButton}>
                    <Text style={styles.optionText}>{option.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {errorMessage && <Text style={styles.errorText}>{errorMessage}</Text>}
          </>)}
        </ScrollView>
        {screen === "agent" && <View style={styles.composer}>
          <TextInput editable={!loading} multiline onChangeText={setMessage} placeholder="Tell your agent what you need…" style={styles.composerInput} value={message} />
          <Pressable disabled={loading || !message.trim()} onPress={() => sendToAgent(message)} style={styles.sendButton}>
            {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Send</Text>}
          </Pressable>
        </View>}
        </View>
        {!isWide && <View style={styles.bottomNavigation}>
          {([ ["dashboard", "⌂", "Dashboard"], ["recurring", "☑", "Recurring"], ["agent", "⌕", "Agent"], ["schedule", "▣", "Schedule"], ["finance", "$", "Finance"] ] as const).map(([target, icon, label]) => <Pressable key={target} onPress={() => setScreen(target)} style={styles.bottomDestination}><View style={[styles.bottomIndicator, screen === target && styles.bottomIndicatorActive]}><Text style={styles.navIcon}>{icon}</Text></View><Text style={[styles.bottomLabel, screen === target && styles.bottomLabelActive]}>{label}</Text></Pressable>)}
        </View>}
        <Modal animationType="fade" transparent visible={activityModalVisible} onRequestClose={() => setActivityModalVisible(false)}>
          <View style={styles.modalBackdrop}><View style={styles.activityModal}>
            <Text style={styles.modalTitle}>Create activity</Text>
            <TextInput onChangeText={setActivityTitle} placeholder="Title" style={styles.modalInput} value={activityTitle} />
            <View style={styles.modalRow}><TextInput onChangeText={setActivityDate} placeholder="YYYY-MM-DD" style={[styles.modalInput, styles.modalInputHalf]} value={activityDate} /><TextInput onChangeText={setActivityTime} placeholder="09:00" style={[styles.modalInput, styles.modalInputHalf]} value={activityTime} /></View>
            <TextInput multiline onChangeText={setActivityNotes} placeholder="Notes (optional)" style={styles.modalInput} value={activityNotes} />
            <Text style={styles.modalFieldLabel}>Repeat</Text><View style={styles.repeatChoices}>{(["none", "daily", "weekly", "monthly"] as const).map((option) => <Pressable key={option} onPress={() => setActivityRepeat(option)} style={[styles.repeatChoice, activityRepeat === option && styles.repeatChoiceSelected]}><Text style={[styles.repeatChoiceText, activityRepeat === option && styles.repeatChoiceTextSelected]}>{option === "none" ? "Does not repeat" : option[0].toUpperCase() + option.slice(1)}</Text></Pressable>)}</View>
            {activityFormError && <Text style={styles.modalError}>{activityFormError}</Text>}
            <View style={styles.modalActions}><Pressable onPress={() => setActivityModalVisible(false)} style={styles.modalCancel}><Text style={styles.outlineActionText}>Cancel</Text></Pressable><Pressable disabled={activitySaving} onPress={saveManualActivity} style={styles.modalSave}><Text style={styles.primaryButtonText}>{activitySaving ? "Saving…" : "Save"}</Text></Pressable></View>
          </View></View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f7f8fc" }, flex: { flex: 1 },
  eyebrow: { color: "#4d5dcd", fontSize: 12, fontWeight: "700", letterSpacing: 1.2 },
  primaryButtonText: { color: "#ffffff", fontWeight: "700" },
  header: { alignItems: "center", backgroundColor: "#ffffff", flexDirection: "row", justifyContent: "space-between", padding: 20 },
  headerTitle: { color: "#19213f", fontSize: 24, fontWeight: "800", marginTop: 2 }, headerActions: { alignItems: "center", flexDirection: "row", gap: 18 }, dashboardLink: { color: "#4355c5", fontWeight: "700" }, signOut: { color: "#4355c5", fontWeight: "700" },
  messages: { flexGrow: 1, gap: 12, padding: 18 }, hint: { color: "#65708a", lineHeight: 22, padding: 16, textAlign: "center" },
  bubble: { borderRadius: 16, maxWidth: "88%", padding: 14 }, userBubble: { alignSelf: "flex-end", backgroundColor: "#4355c5" }, agentBubble: { alignSelf: "flex-start", backgroundColor: "#ffffff" },
  userText: { color: "#ffffff", fontSize: 16, lineHeight: 22 }, agentText: { color: "#28324b", fontSize: 16, lineHeight: 22 },
  sourceList: { borderTopColor: "#e2e5ef", borderTopWidth: 1, gap: 5, marginTop: 11, paddingTop: 9 }, sourceHeading: { color: "#65708a", fontSize: 12, fontWeight: "700", textTransform: "uppercase" }, sourceLink: { color: "#3647ad", fontSize: 13, fontWeight: "700", textDecorationLine: "underline" },
  thinkingRow: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 8, padding: 12 }, thinkingText: { color: "#65708a", fontSize: 14 },
  demoMessage: { color: "#65708a", fontSize: 14, lineHeight: 20, padding: 12 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, optionButton: { backgroundColor: "#e9ebff", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 }, optionText: { color: "#3647ad", fontWeight: "700" },
  errorText: { backgroundColor: "#fff0f0", borderRadius: 10, color: "#a12929", lineHeight: 21, padding: 13 },
  sectionTitle: { color: "#19213f", fontSize: 19, fontWeight: "800", marginTop: 4 },
  emptyCard: { backgroundColor: "#ffffff", borderRadius: 12, color: "#65708a", lineHeight: 21, padding: 16 },
  reminderCard: { backgroundColor: "#ffffff", borderColor: "#d8dcec", borderRadius: 12, borderWidth: 1, gap: 5, padding: 16 },
  reminderType: { color: "#4d5dcd", fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  reminderTitle: { color: "#19213f", fontSize: 17, fontWeight: "800" },
  reminderDetail: { color: "#65708a", fontSize: 14, lineHeight: 20 },
  goalCard: { backgroundColor: "#ffffff", borderColor: "#d8dcec", borderRadius: 12, borderWidth: 1, gap: 7, padding: 16 },
  goalHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, goalPercent: { color: "#4355c5", fontWeight: "800" },
  progressTrack: { backgroundColor: "#e5e8f3", borderRadius: 5, height: 9, overflow: "hidden" }, progressFill: { backgroundColor: "#39a276", borderRadius: 5, height: "100%" },
  financeCard: { backgroundColor: "#ffffff", borderColor: "#d8dcec", borderRadius: 12, borderWidth: 1, gap: 10, padding: 16 },
  financeAmount: { color: "#19213f", fontSize: 28, fontWeight: "800" },
  financeInput: { backgroundColor: "#f2f3f8", borderRadius: 8, flex: 1, fontSize: 14, minHeight: 42, paddingHorizontal: 11, paddingVertical: 9 },
  inlineForm: { alignItems: "center", flexDirection: "row", gap: 8 }, financeButton: { alignItems: "center", backgroundColor: "#4355c5", borderRadius: 8, padding: 12 },
  monthlyTotals: { flexDirection: "row", flexWrap: "wrap", gap: 12 }, incomeText: { color: "#177851", fontSize: 14, fontWeight: "700" }, expenseText: { color: "#ae3d3d", fontSize: 14, fontWeight: "700" }, netText: { color: "#3647ad", fontSize: 14, fontWeight: "700" },
  transactionCard: { alignItems: "center", backgroundColor: "#ffffff", borderColor: "#d8dcec", borderRadius: 12, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", padding: 15 },
  typeButtons: { flexDirection: "row", gap: 8 }, typeButton: { backgroundColor: "#e9ebff", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9 }, typeButtonSelected: { backgroundColor: "#cfd5ff" }, typeButtonText: { color: "#3647ad", fontSize: 13, fontWeight: "700" },
  reminderActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 5 },
  completeAction: { backgroundColor: "#269b70", borderRadius: 8, paddingHorizontal: 11, paddingVertical: 8 }, completeActionText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  secondaryAction: { backgroundColor: "#e9ebff", borderRadius: 8, paddingHorizontal: 11, paddingVertical: 8 }, secondaryActionText: { color: "#3647ad", fontSize: 13, fontWeight: "700" },
  rescheduleRow: { alignItems: "center", flexDirection: "row", gap: 8, marginTop: 4 }, rescheduleInput: { backgroundColor: "#f2f3f8", borderRadius: 8, flex: 1, fontSize: 13, padding: 10 }, saveDateAction: { backgroundColor: "#4355c5", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  planReviewCard: { backgroundColor: "#ffffff", borderColor: "#d8dcec", borderRadius: 12, borderWidth: 1, gap: 9, padding: 16 },
  planReviewTitle: { color: "#19213f", fontSize: 17, fontWeight: "800", marginBottom: 3 },
  planReviewRow: { flexDirection: "row", gap: 16, justifyContent: "space-between" },
  planReviewLabel: { color: "#65708a", flex: 1, fontSize: 14 },
  planReviewValue: { color: "#28324b", flex: 1.4, fontSize: 14, fontWeight: "700", textAlign: "right" },
  confirmButton: { alignItems: "center", backgroundColor: "#269b70", borderRadius: 12, marginTop: 4, padding: 16 },
  composer: { alignItems: "flex-end", backgroundColor: "#ffffff", borderTopColor: "#e6e8f0", borderTopWidth: 1, flexDirection: "row", gap: 10, padding: 12 },
  composerInput: { backgroundColor: "#f2f3f8", borderRadius: 12, flex: 1, fontSize: 16, maxHeight: 100, minHeight: 50, padding: 13 },
  sendButton: { alignItems: "center", backgroundColor: "#2563eb", borderRadius: 20, justifyContent: "center", minHeight: 50, paddingHorizontal: 16 },
  topAppBar: { alignItems: "center", backgroundColor: "#ffffff", borderBottomColor: "#e2e8f0", borderBottomWidth: 1, flexDirection: "row", height: 64, justifyContent: "space-between", paddingHorizontal: 20 },
  topAppBarTitle: { color: "#0f172a", fontSize: 22, fontWeight: "700" },
  accountButton: { alignItems: "center", backgroundColor: "#f1f5f9", borderRadius: 24, height: 42, justifyContent: "center", width: 42 }, accountIcon: { color: "#0f172a", fontSize: 26 },
  appShell: { flex: 1, flexDirection: "row" }, navigationRail: { backgroundColor: "#f8fafc", borderRightColor: "#e2e8f0", borderRightWidth: 1, gap: 8, padding: 16, width: 138 }, railDestination: { alignItems: "center", borderRadius: 18, gap: 5, paddingVertical: 12 }, railDestinationActive: { backgroundColor: "#dbeafe" }, navIcon: { color: "#1e3a8a", fontSize: 19, fontWeight: "700" }, railLabel: { color: "#64748b", fontSize: 12, fontWeight: "600" }, railLabelActive: { color: "#1d4ed8", fontWeight: "800" },
  bottomNavigation: { alignItems: "center", backgroundColor: "#f1f5f9", borderTopColor: "#e2e8f0", borderTopWidth: 1, flexDirection: "row", height: 80, justifyContent: "space-around", paddingHorizontal: 4 }, bottomDestination: { alignItems: "center", flex: 1, gap: 2 }, bottomIndicator: { alignItems: "center", borderRadius: 18, height: 32, justifyContent: "center", width: 52 }, bottomIndicatorActive: { backgroundColor: "#dbeafe" }, bottomLabel: { color: "#64748b", fontSize: 10, fontWeight: "600" }, bottomLabelActive: { color: "#1d4ed8", fontWeight: "800" },
  wideMessages: { maxWidth: 1280, padding: 28, width: "100%" }, greeting: { gap: 4, marginBottom: 4 }, greetingTitle: { color: "#0f172a", fontSize: 28, fontWeight: "700" }, greetingDate: { color: "#64748b", fontSize: 15 },
  agendaCard: { backgroundColor: "#ffffff", borderColor: "#e2e8f0", borderRadius: 20, borderWidth: 1, minHeight: 310, padding: 16 }, agendaHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }, viewSchedule: { color: "#2563eb", fontSize: 13, fontWeight: "700" }, agendaList: { maxHeight: 248 }, agendaListContent: { gap: 2, paddingBottom: 4 }, agendaItem: { alignItems: "center", borderBottomColor: "#f1f5f9", borderBottomWidth: 1, flexDirection: "row", gap: 12, minHeight: 56, paddingVertical: 8 }, agendaTime: { color: "#64748b", fontSize: 13, width: 76 }, agendaTitle: { color: "#0f172a", flex: 1, fontSize: 16, fontWeight: "600" }, checkButton: { alignItems: "center", borderColor: "#94a3b8", borderRadius: 14, borderWidth: 2, height: 28, justifyContent: "center", width: 28 }, checkButtonText: { color: "#2563eb", fontSize: 16, fontWeight: "800" }, agendaEmpty: { color: "#64748b", paddingTop: 22, textAlign: "center" },
  monthCard: { backgroundColor: "#ffffff", borderColor: "#e2e8f0", borderRadius: 20, borderWidth: 1, gap: 10, padding: 16 }, monthlyDashboardRow: { backgroundColor: "#f8fafc", borderRadius: 12, gap: 4, padding: 12 },
  scheduleTopRow: { alignItems: "flex-end", minHeight: 40 }, addButton: { backgroundColor: "#2563eb", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 }, addButtonText: { color: "#ffffff", fontSize: 14, fontWeight: "800" }, monthHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginTop: 10 }, monthTitle: { color: "#0f172a", fontSize: 20, fontWeight: "700" }, monthArrow: { color: "#1e3a8a", fontSize: 30, paddingHorizontal: 10 }, weekStrip: { backgroundColor: "#ffffff", borderColor: "#e2e8f0", borderRadius: 20, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 7, paddingVertical: 12 }, weekDay: { alignItems: "center", gap: 6, minWidth: 38 }, weekdayName: { color: "#64748b", fontSize: 11, fontWeight: "700" }, weekdayNumber: { alignItems: "center", borderRadius: 16, height: 32, justifyContent: "center", width: 32 }, weekdayNumberSelected: { backgroundColor: "#2563eb" }, weekdayNumberText: { color: "#0f172a", fontWeight: "700" }, weekdayNumberTextSelected: { color: "#ffffff" }, selectedDateRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginTop: 8 }, selectedDate: { color: "#0f172a", fontSize: 16, fontWeight: "700" }, scheduleItem: { flexDirection: "row", gap: 12 }, scheduleTime: { color: "#64748b", fontSize: 13, paddingTop: 16, textAlign: "right", width: 64 }, scheduleCard: { backgroundColor: "#ffffff", borderColor: "#dbeafe", borderRadius: 16, borderWidth: 1, flex: 1, marginBottom: 8, padding: 14 }, scheduleStatus: { color: "#2563eb", fontSize: 10, fontWeight: "800", letterSpacing: .6 }, scheduleTitle: { color: "#0f172a", fontSize: 16, fontWeight: "700", marginTop: 4 }, scheduleExpanded: { borderTopColor: "#e2e8f0", borderTopWidth: 1, gap: 12, marginTop: 12, paddingTop: 12 }, detailActions: { flexDirection: "row", gap: 8 }, outlineAction: { borderColor: "#94a3b8", borderRadius: 16, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 8 }, outlineActionText: { color: "#334155", fontSize: 13, fontWeight: "700" }, destructiveAction: { backgroundColor: "#fef2f2", borderRadius: 16, paddingHorizontal: 13, paddingVertical: 8 }, destructiveActionText: { color: "#dc2626", fontSize: 13, fontWeight: "700" },
  pageActionRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, recurringCard: { backgroundColor: "#ffffff", borderColor: "#e2e8f0", borderRadius: 20, borderWidth: 1, gap: 12, padding: 16 }, pausedCard: { opacity: .68 }, recurringCardHeader: { flexDirection: "row", justifyContent: "space-between" }, recurringTitle: { color: "#0f172a", fontSize: 17, fontWeight: "700" }, moreButton: { paddingHorizontal: 5 }, moreButtonText: { color: "#64748b", fontSize: 16, fontWeight: "800" }, recurringAmount: { color: "#1d4ed8", fontSize: 16, fontWeight: "800" }, recurringStatus: { color: "#0891b2", fontWeight: "800" },
  modalBackdrop: { alignItems: "center", backgroundColor: "rgba(15, 23, 42, 0.36)", flex: 1, justifyContent: "center", padding: 20 }, activityModal: { backgroundColor: "#ffffff", borderRadius: 28, gap: 12, maxWidth: 520, padding: 20, width: "100%" }, modalTitle: { color: "#0f172a", fontSize: 22, fontWeight: "700" }, modalInput: { backgroundColor: "#f8fafc", borderColor: "#cbd5e1", borderRadius: 12, borderWidth: 1, fontSize: 15, minHeight: 48, paddingHorizontal: 12, paddingVertical: 10 }, modalRow: { flexDirection: "row", gap: 8 }, modalInputHalf: { flex: 1 }, modalFieldLabel: { color: "#334155", fontSize: 14, fontWeight: "700" }, repeatChoices: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, repeatChoice: { backgroundColor: "#f1f5f9", borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9 }, repeatChoiceSelected: { backgroundColor: "#dbeafe" }, repeatChoiceText: { color: "#334155", fontSize: 12, fontWeight: "700" }, repeatChoiceTextSelected: { color: "#1d4ed8" }, modalError: { color: "#dc2626", fontSize: 13 }, modalActions: { flexDirection: "row", gap: 10, justifyContent: "flex-end", marginTop: 4 }, modalCancel: { borderRadius: 18, paddingHorizontal: 15, paddingVertical: 10 }, modalSave: { backgroundColor: "#2563eb", borderRadius: 18, paddingHorizontal: 18, paddingVertical: 10 },
});
