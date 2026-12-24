import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
} from "react-native";
import type { Session } from "@supabase/supabase-js";

import {
  askAgent,
  completeDashboardReminder,
  confirmOneTimeItem,
  confirmRecurringPlan,
  rescheduleDashboardReminder,
  loadDashboard,
  loadConversationMessages,
  loadFinanceSummary,
  loadFinancialTransactions,
  loadUserProfile,
  loadRecurringPlans,
  updateRecurringPlan,
  pauseRecurringPlan,
  resumeRecurringPlan,
  cancelRecurringPlan,
  cancelRecurringOccurrence,
  markRecurringPaymentPaid,
  cancelScheduleItem,
  checkScheduleAvailability,
  updateScheduleItem,
  AgentRequestInterruptedError,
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
  type ScheduleAvailability,
  type UserProfile,
  updateUserProfile,
} from "./src/lib/agentApi";
import { supabase } from "./src/lib/supabase";
import { AuthScreen } from "./src/screens/AuthScreen";
import { AppShell } from "./src/components/layout/AppShell";
import { StatusToast } from "./src/components/feedback/StatusToast";
import { DashboardScreen } from "./src/screens/dashboard/DashboardScreen";
import { ScheduleScreen } from "./src/screens/schedule/ScheduleScreen";
import { RecurringScreen } from "./src/screens/recurring/RecurringScreen";
import { AgentScreen, type ConversationMessage } from "./src/screens/agent/AgentScreen";
import { FocusedCoachModal } from "./src/screens/agent/FocusedCoachModal";
import { FinanceScreen } from "./src/screens/finance/FinanceScreen";
import { ProfileScreen } from "./src/screens/profile/ProfileScreen";
import { ActivityEditorModal, type ActivityFieldErrors, type ActivityRepeat } from "./src/features/activities/components/ActivityEditorModal";
import { malaysiaDateTimeParts, sameLocalDay } from "./src/utils/date";
import { userErrorMessage } from "./src/utils/errorMessages";
import type { AppScreen } from "./src/models/navigation";
import { syncDeviceCalendar } from "./src/features/calendar/calendarSync";
import { ThemeProvider, useTheme } from "./src/theme/ThemeProvider";
import { animateLayoutChange } from "./src/theme/motion";
import { useReduceMotion } from "./src/theme/useReduceMotion";

const emptyDraft: AgentDraft = {
  title: null,
  description: null,
  planType: null,
  amount: null,
  currency: null,
  frequency: null,
  startsAt: null,
  durationMinutes: null,
  allDay: null,
  endsAt: null,
  dueDay: null,
  reminderOffsets: [],
  calendarSyncEnabled: null,
};

const emptyOneTimeDraft: OneTimeItemDraft = {
  title: null,
  itemType: null,
  scheduledAt: null,
  durationMinutes: null,
  allDay: null,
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

type AgentRefreshTarget = "dashboard" | "finance" | "recurring";

/**
 * The agent can write through the same backend modules as the feature
 * screens. A conversational response deliberately has a generic action
 * (`answer_conversation`), so use the completed, allow-listed tool trace to
 * determine which shared screen data became stale. This keeps cache
 * invalidation tied to actual persisted writes rather than wording in the
 * assistant's message.
 */
function refreshTargetsForAgentResponse(response: AgentResponse): Set<AgentRefreshTarget> {
  const targets = new Set<AgentRefreshTarget>();
  const completedTools = new Set(
    (response.trace ?? [])
      .filter((event) => event.kind === "tool_completed")
      .map((event) => event.toolName),
  );

  if (["create_schedule_item", "update_schedule_item", "cancel_schedule_item"].some((tool) => completedTools.has(tool))) {
    targets.add("dashboard");
  }
  if (["create_recurring_plan", "update_recurring_plan", "cancel_recurring_plan", "cancel_recurring_occurrence"].some((tool) => completedTools.has(tool))) {
    targets.add("dashboard");
    targets.add("recurring");
  }
  if (["create_financial_transaction", "update_financial_transaction", "delete_financial_transaction", "create_savings_goal", "update_savings_goal", "delete_savings_goal", "add_savings_goal_contribution"].some((tool) => completedTools.has(tool))) {
    targets.add("dashboard");
    targets.add("finance");
  }
  return targets;
}

function isSameDashboardReminder(left: DashboardReminder, right: DashboardReminder) {
  return left.source === right.source && left.id === right.id;
}

/**
 * Keep the tap-responsive parts of Today in sync as soon as the server has
 * confirmed an action. The complete dashboard refresh still runs afterwards
 * to reconcile aggregates such as routine progress and payments.
 */
function applyCompletedReminder(dashboard: DashboardData, reminder: DashboardReminder): DashboardData {
  const status = reminder.planType === "payment" ? "paid" : "completed";
  return {
    ...dashboard,
    today: dashboard.today.map((item) => isSameDashboardReminder(item, reminder) ? { ...item, status } : item),
    upcoming: dashboard.upcoming.map((item) => isSameDashboardReminder(item, reminder) ? { ...item, status } : item),
    overdue: dashboard.overdue.filter((item) => !isSameDashboardReminder(item, reminder)),
    upcomingPayment: dashboard.upcomingPayment && isSameDashboardReminder(dashboard.upcomingPayment, reminder) ? null : dashboard.upcomingPayment,
  };
}

function applyMovedReminder(dashboard: DashboardData, reminder: DashboardReminder, scheduledAt: string): DashboardData {
  const movedReminder: DashboardReminder = {
    ...reminder,
    scheduledFor: scheduledAt,
    effectiveFor: scheduledAt,
    status: "scheduled",
  };
  const today = dashboard.today.some((item) => isSameDashboardReminder(item, reminder))
    ? dashboard.today.map((item) => isSameDashboardReminder(item, reminder) ? movedReminder : item)
    : [...dashboard.today, movedReminder].sort((left, right) => left.effectiveFor.localeCompare(right.effectiveFor));
  return {
    ...dashboard,
    today,
    upcoming: dashboard.upcoming.filter((item) => !isSameDashboardReminder(item, reminder)),
    overdue: dashboard.overdue.filter((item) => !isSameDashboardReminder(item, reminder)),
  };
}

const isAgentDemoMode = process.env.EXPO_PUBLIC_AGENT_DEMO_MODE === "true";

/** New activities follow the user's configured product timezone, not the host clock. */
function currentMalaysiaTime() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)?.value ?? "00";
  return `${part("hour")}:${part("minute")}`;
}

export default function App() {
  return <ThemeProvider><AppContent /></ThemeProvider>;
}

function AppContent() {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [session, setSession] = useState<Session | null>(null);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [dashboard, setDashboard] = useState<DashboardData>({ today: [], upcoming: [], overdue: [], savingsGoals: [], routineProgress: { weekly: [], monthly: [] }, upcomingPayment: null, endOfDayReview: null });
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
  const [activityEndDate, setActivityEndDate] = useState("");
  const [activityEndTime, setActivityEndTime] = useState("");
  const [activityDurationMinutes, setActivityDurationMinutes] = useState(60);
  const [activityAllDay, setActivityAllDay] = useState(false);
  const [activityAvailability, setActivityAvailability] = useState<ScheduleAvailability | null>(null);
  const [allowActivityConflict, setAllowActivityConflict] = useState(false);
  const [activityNotes, setActivityNotes] = useState("");
  const [activityRepeat, setActivityRepeat] = useState<ActivityRepeat>("none");
  const [activityPlanType, setActivityPlanType] = useState<RecurringPlan["plan_type"]>("activity");
  const [activityAmount, setActivityAmount] = useState("");
  const [activityCurrency, setActivityCurrency] = useState("MYR");
  const [editingRecurringPlan, setEditingRecurringPlan] = useState<RecurringPlan | null>(null);
  const [editingScheduleItem, setEditingScheduleItem] = useState<DashboardReminder | null>(null);
  const [activitySaving, setActivitySaving] = useState(false);
  const [activityFormError, setActivityFormError] = useState<string | null>(null);
  const [activityFieldErrors, setActivityFieldErrors] = useState<ActivityFieldErrors>({});
  const [draft, setDraft] = useState<AgentDraft>(emptyDraft);
  const [oneTimeDraft, setOneTimeDraft] = useState<OneTimeItemDraft>(emptyOneTimeDraft);
  const [savingsGoalDraft, setSavingsGoalDraft] = useState<SavingsGoalDraft>(emptySavingsGoalDraft);
  const [financialTransactionDraft, setFinancialTransactionDraft] = useState<FinancialTransactionDraft>(emptyFinancialTransactionDraft);
  const [agentResponse, setAgentResponse] = useState<AgentResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [coachVisible, setCoachVisible] = useState(false);
  const [coachMessage, setCoachMessage] = useState("");
  const [coachMessages, setCoachMessages] = useState<ConversationMessage[]>([]);
  const [coachDraft, setCoachDraft] = useState<AgentDraft>(emptyDraft);
  const [coachOneTimeDraft, setCoachOneTimeDraft] = useState<OneTimeItemDraft>(emptyOneTimeDraft);
  const [coachSavingsGoalDraft, setCoachSavingsGoalDraft] = useState<SavingsGoalDraft>(emptySavingsGoalDraft);
  const [coachFinancialTransactionDraft, setCoachFinancialTransactionDraft] = useState<FinancialTransactionDraft>(emptyFinancialTransactionDraft);
  const [coachResponse, setCoachResponse] = useState<AgentResponse | null>(null);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);
  const [finance, setFinance] = useState<FinanceSummary | null>(null);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [calendarSyncError, setCalendarSyncError] = useState<string | null>(null);
  const [calendarSyncing, setCalendarSyncing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const calendarSyncInFlight = useRef(false);
  const dismissStatusNotice = useCallback(() => setStatusNotice(null), []);

  const restoreAuthenticatedSession = useCallback(async () => {
    const { data: { session: storedSession } } = await supabase.auth.getSession();
    if (!storedSession) {
      setSession(null);
      return;
    }
    // Expo Go can remain suspended for longer than an access token's lifetime.
    // Refresh before feature effects issue authenticated API calls, while
    // retaining the stored session if the phone is merely offline.
    const { data, error } = await supabase.auth.refreshSession();
    setSession(!error && data.session ? data.session : storedSession);
  }, []);

  useEffect(() => {
    void restoreAuthenticatedSession();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") void restoreAuthenticatedSession();
    });
    return () => {
      listener.subscription.unsubscribe();
      subscription.remove();
    };
  }, [restoreAuthenticatedSession]);

  useEffect(() => {
    if (!session) {
      setUserProfile(null);
      return;
    }
    setProfileLoading(true);
    setProfileError(null);
    loadUserProfile(session.access_token)
      .then(setUserProfile)
      .catch((error) => setProfileError(userErrorMessage(error, "Your profile could not be loaded.")))
      .finally(() => setProfileLoading(false));
  }, [session]);

  useEffect(() => {
    if (!session || !userProfile || Platform.OS === "web") return;

    if (!userProfile.calendarSyncEnabled) {
      setCalendarSyncError(null);
      return;
    }

    const syncAndRefresh = () => {
      // Ask for calendar access only after the saved preference has loaded.
      // A single in-flight lock prevents duplicate work when the app opens or
      // returns to the foreground while a sync is already running.
      void syncDeviceCalendarWithFeedback(session.access_token)
        .then((synced) => synced ? refreshDashboard() : undefined);
    };

    syncAndRefresh();
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") syncAndRefresh();
    });
    return () => subscription.remove();
  }, [session?.access_token, session?.user.id, userProfile?.calendarSyncEnabled]);

  useEffect(() => {
    if (!session || isAgentDemoMode) return;

    loadConversationMessages(session.access_token)
      .then((storedMessages) => {
        setMessages(storedMessages.map((storedMessage) => ({
          id: storedMessage.id,
          role: storedMessage.role,
          text: storedMessage.content,
          createdAt: storedMessage.created_at,
          sources: storedMessage.sources,
          searchResults: storedMessage.searchResults,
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
        setDashboardError(userErrorMessage(error, "Dashboard could not be loaded."));
      });
    if (screen === "dashboard") void refreshFinance();
  }, [screen, session]);

  useEffect(() => {
    if (!session || !["recurring", "schedule"].includes(screen)) return;
    void refreshRecurringPlans();
  }, [screen, session]);

  useEffect(() => {
    if (!session || screen !== "finance") return;
    void refreshFinance();
  }, [screen, session]);

  async function refreshDashboard(animate = false) {
    if (!session) return;
    setDashboardError(null);
    try {
      const nextDashboard = await loadDashboard(session.access_token);
      if (animate) animateLayoutChange(reduceMotion);
      setDashboard(nextDashboard);
    } catch (error) {
      setDashboardError(userErrorMessage(error, "Dashboard could not be loaded."));
    }
  }

  async function syncDeviceCalendarWithFeedback(accessToken: string) {
    if (calendarSyncInFlight.current) return false;
    calendarSyncInFlight.current = true;
    setCalendarSyncing(true);
    setCalendarSyncError(null);
    try {
      await syncDeviceCalendar(accessToken);
      return true;
    } catch (error) {
      const detail = userErrorMessage(error, "Calendar sync could not be completed.");
      setCalendarSyncError(detail);
      return false;
    } finally {
      calendarSyncInFlight.current = false;
      setCalendarSyncing(false);
    }
  }

  async function syncCalendarNow() {
    if (!session || !userProfile?.calendarSyncEnabled || Platform.OS === "web") return;
    const synced = await syncDeviceCalendarWithFeedback(session.access_token);
    if (synced) await refreshDashboard();
  }

  async function refreshRecurringPlans() {
    if (!session) return false;
    setRecurringError(null);
    try {
      setRecurringPlans(await loadRecurringPlans(session.access_token));
      return true;
    } catch (error) {
      setRecurringError(userErrorMessage(error, "Recurring plans could not be loaded."));
      return false;
    }
  }

  async function toggleRecurringPlan(plan: RecurringPlan) {
    if (!session) return false;
    setRecurringError(null);
    try {
      if (plan.status === "paused") await resumeRecurringPlan(session.access_token, plan.id);
      else await pauseRecurringPlan(session.access_token, plan.id);
      const status = plan.status === "paused" ? "active" : "paused";
      setRecurringPlans((current) => current.map((item) => item.id === plan.id ? { ...item, status } : item));
      // The server has confirmed the change. Do not hold the phone UI hostage
      // to two expensive read models, especially while native calendar sync is
      // also reconciling its queue.
      void Promise.all([refreshRecurringPlans(), refreshDashboard()]);
      return true;
    } catch (error) {
      setRecurringError(userErrorMessage(error, "The recurring plan could not be updated."));
      return false;
    }
  }

  async function deleteRecurringPlan(plan: RecurringPlan) {
    if (!session) return false;
    setRecurringError(null);
    try {
      await cancelRecurringPlan(session.access_token, plan.id);
      setRecurringPlans((current) => current.filter((item) => item.id !== plan.id));
      void Promise.all([refreshRecurringPlans(), refreshDashboard()]);
      return true;
    } catch (error) {
      setRecurringError(userErrorMessage(error, "The recurring plan could not be deleted."));
      return false;
    }
  }

  async function refreshFinance() {
    if (!session) return;
    setFinanceError(null);
    try {
      // The summary call materializes this month's profile salary in the ledger.
      // Load the ledger only after that finishes so the Transactions screen
      // immediately includes the configured salary instead of briefly showing 0.
      const summary = await loadFinanceSummary(session.access_token);
      const loadedTransactions = await loadFinancialTransactions(session.access_token);
      setFinance(summary);
      setTransactions(loadedTransactions);
    } catch (error) {
      setFinanceError(userErrorMessage(error, "Finance could not be loaded."));
    }
  }

  function refreshDataChangedByAgent(response: AgentResponse) {
    const targets = refreshTargetsForAgentResponse(response);
    const refreshes: Array<Promise<unknown>> = [];
    if (targets.has("dashboard")) refreshes.push(refreshDashboard());
    if (targets.has("finance")) refreshes.push(refreshFinance());
    if (targets.has("recurring")) refreshes.push(refreshRecurringPlans());
    // The agent response is already complete. Refresh in the background so a
    // slow summary request never delays its visible confirmation, while every
    // affected feature cache converges on the persisted result.
    if (refreshes.length > 0) void Promise.all(refreshes);
  }

  async function saveUserProfile(input: Partial<Omit<UserProfile, "email">>) {
    if (!session) return;
    setProfileSaving(true);
    setProfileError(null);
    try {
      setUserProfile(await updateUserProfile(session.access_token, input));
      await refreshFinance();
    } catch (error) {
      setProfileError(userErrorMessage(error, "Your preferences could not be saved."));
    } finally {
      setProfileSaving(false);
    }
  }

  function openActivityEditor(defaultRepeat: ActivityRepeat = "none", plan?: RecurringPlan) {
    const selected = selectedScheduleDate;
    const defaultDate = `${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, "0")}-${String(selected.getDate()).padStart(2, "0")}`;
    const planRepeat: ActivityRepeat = plan?.frequency === "custom" ? "weekly" : plan?.frequency ?? defaultRepeat;
    const startsAt = plan ? malaysiaDateTimeParts(plan.starts_at) : null;
    const endsAt = plan?.ends_at ? malaysiaDateTimeParts(plan.ends_at) : null;
    setActivityTitle(plan?.title ?? "");
    setActivityNotes(plan?.description ?? "");
    setActivityDate(startsAt?.date ?? defaultDate);
    setActivityTime(startsAt?.time ?? currentMalaysiaTime());
    setActivityEndDate(endsAt?.date ?? "");
    setActivityEndTime(endsAt?.time ?? "");
    setActivityDurationMinutes(plan?.duration_minutes ?? 60);
    setActivityAllDay(plan?.all_day ?? false);
    setActivityAvailability(null);
    setAllowActivityConflict(false);
    setActivityRepeat(planRepeat);
    setActivityPlanType(plan?.plan_type ?? "activity");
    setActivityAmount(plan?.amount === null || plan?.amount === undefined ? "" : String(plan.amount));
    setActivityCurrency(plan?.currency ?? "MYR");
    setEditingRecurringPlan(plan ?? null);
    setEditingScheduleItem(null);
    setActivityFormError(null);
    setActivityFieldErrors({});
    setActivityModalVisible(true);
  }

  function openScheduledItemEditor(item: DashboardReminder) {
    if (item.source === "device_calendar") {
      setDashboardError("This imported calendar event is read-only. Edit it in your device calendar, then sync again.");
      return;
    }
    if (item.source === "recurring") {
      const plan = recurringPlans.find((candidate) => candidate.id === item.planId);
      if (plan) openActivityEditor("weekly", plan);
      else setDashboardError("This routine is no longer available. Reopen Plan and select an existing routine.");
      return;
    }
    const effectiveFor = malaysiaDateTimeParts(item.effectiveFor);
    setActivityTitle(item.title);
    setActivityNotes(item.notes ?? "");
    setActivityDate(effectiveFor?.date ?? "");
    setActivityTime(effectiveFor?.time ?? currentMalaysiaTime());
    setActivityEndDate("");
    setActivityEndTime("");
    setActivityDurationMinutes(item.durationMinutes ?? 60);
    setActivityAllDay(item.allDay ?? false);
    setActivityAvailability(null);
    setAllowActivityConflict(false);
    setActivityRepeat("none");
    setEditingRecurringPlan(null);
    setEditingScheduleItem(item);
    setActivityFormError(null);
    setActivityFieldErrors({});
    setActivityModalVisible(true);
  }

  async function saveManualActivity() {
    if (!session) return;
    const recurringPayment = activityPlanType === "payment" && activityRepeat !== "none";
    const effectiveAllDay = activityAllDay || recurringPayment;
    const validationErrors: ActivityFieldErrors = {};
    if (!activityTitle.trim()) validationErrors.title = "Enter a title for this activity.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(activityDate) || (!effectiveAllDay && !/^\d{2}:\d{2}$/.test(activityTime))) {
      validationErrors.timing = effectiveAllDay ? "Choose a valid date." : "Choose a valid date and time.";
    }
    if (Object.keys(validationErrors).length > 0) {
      setActivityFieldErrors(validationErrors);
      setActivityFormError("Please correct the highlighted fields before saving.");
      return;
    }
    const paymentAmount = Number(activityAmount);
    if (activityPlanType === "payment" && activityRepeat !== "none" && (!Number.isFinite(paymentAmount) || paymentAmount <= 0)) {
      setActivityFieldErrors({ amount: "Enter an amount greater than 0." });
      setActivityFormError("Please correct the highlighted fields before saving.");
      return;
    }
    setActivityFieldErrors({});
    // The recurrence engine anchors monthly plans by UTC day. 08:00 in
    // Malaysia is UTC midnight, keeping date-only payment due days stable.
    const startTime = recurringPayment ? "08:00" : effectiveAllDay ? "00:00" : activityTime;
    const startsAt = `${activityDate}T${startTime}:00+08:00`;
    const hasEndDate = Boolean(activityEndDate);
    const hasEndTime = Boolean(activityEndTime);
    if (activityRepeat !== "none" && !recurringPayment && hasEndDate !== hasEndTime) {
      setActivityFormError("Choose both an end date and end time, or leave both blank for an ongoing plan.");
      return;
    }
    if ((hasEndDate && !/^\d{4}-\d{2}-\d{2}$/.test(activityEndDate)) || (!recurringPayment && hasEndTime && !/^\d{2}:\d{2}$/.test(activityEndTime))) {
      setActivityFormError(recurringPayment ? "Choose a valid stop date." : "Choose a valid end date and time.");
      return;
    }
    const endsAt = recurringPayment
      ? hasEndDate ? `${activityEndDate}T23:59:59+08:00` : null
      : hasEndDate && hasEndTime ? `${activityEndDate}T${activityEndTime}:00+08:00` : null;
    if (endsAt && new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      setActivityFormError(recurringPayment ? "The stop date must be on or after the first due date." : "The end date and time must be after the start.");
      return;
    }
    setActivitySaving(true);
    setActivityFormError(null);
    try {
      // All-day items are reminders or day-level plans, so they intentionally
      // coexist with timed activities and do not participate in conflict checks.
      if (!effectiveAllDay) {
        const availability = await checkScheduleAvailability(session.access_token, {
          scheduledAt: startsAt,
          durationMinutes: activityDurationMinutes,
          allDay: effectiveAllDay,
          excludeItemId: editingScheduleItem?.id,
          excludePlanId: editingRecurringPlan?.id,
        });
        if (availability.conflicts.length > 0 && !allowActivityConflict) {
          setActivityAvailability(availability);
          setActivityFormError("You already have an activity at this time. Choose a suggested time, or choose to keep both activities.");
          return;
        }
      }
      if (editingScheduleItem) {
        await updateScheduleItem(session.access_token, editingScheduleItem.id, {
          title: activityTitle.trim(),
          scheduledAt: startsAt,
          durationMinutes: effectiveAllDay ? 1_440 : activityDurationMinutes,
          allDay: effectiveAllDay,
          notes: activityNotes.trim() || null,
        });
      } else if (editingRecurringPlan) {
        if (activityRepeat === "none") {
          setActivityFormError("Choose how often this routine should repeat, such as daily or weekly.");
          return;
        }
        await updateRecurringPlan(session.access_token, editingRecurringPlan.id, {
          title: activityTitle.trim(),
          description: activityNotes.trim() || null,
          planType: activityPlanType,
          amount: activityPlanType === "payment" ? paymentAmount : null,
          currency: activityPlanType === "payment" ? activityCurrency : null,
          frequency: activityRepeat,
          startsAt,
          durationMinutes: effectiveAllDay ? 1_440 : activityDurationMinutes,
          allDay: effectiveAllDay,
          endsAt,
        });
      } else if (activityRepeat === "none") {
        await confirmOneTimeItem(session.access_token, {
          title: activityTitle.trim(),
          itemType: "task",
          scheduledAt: startsAt,
          durationMinutes: effectiveAllDay ? 1_440 : activityDurationMinutes,
          allDay: effectiveAllDay,
          notes: activityNotes.trim() || null,
          reminderOffsets: [userProfile?.defaultReminderMinutes ?? 30],
        });
      } else {
        await confirmRecurringPlan(session.access_token, {
          ...emptyDraft,
          title: activityTitle.trim(),
          description: activityNotes.trim() || null,
          planType: activityPlanType === "payment" ? "payment" : "activity",
          amount: activityPlanType === "payment" ? paymentAmount : null,
          currency: activityPlanType === "payment" ? activityCurrency : null,
          frequency: activityRepeat,
          startsAt,
          durationMinutes: effectiveAllDay ? 1_440 : activityDurationMinutes,
          allDay: effectiveAllDay,
          endsAt,
          reminderOffsets: [userProfile?.defaultReminderMinutes ?? 30],
          calendarSyncEnabled: userProfile?.calendarSyncEnabled ?? true,
        });
      }
      const activityNotice = editingScheduleItem
        ? "Activity updated"
        : editingRecurringPlan
          ? "Routine updated"
          : activityRepeat === "none"
            ? "Activity added"
            : "Routine created";
      setActivityModalVisible(false);
      setStatusNotice(activityNotice);
      // Saving must never depend on calendar permission, but on a phone this
      // immediately creates/updates the calendar event and its native alarms.
      if (Platform.OS !== "web" && userProfile?.calendarSyncEnabled) {
        void syncDeviceCalendarWithFeedback(session.access_token);
      }
      // The save is already durable at this point. Refresh derived agenda
      // data in the background so the modal and its saving state clear as soon
      // as the user-facing action succeeds.
      void refreshDashboard();
      if (activityRepeat !== "none") {
        void refreshRecurringPlans();
      }
      setEditingRecurringPlan(null);
      setEditingScheduleItem(null);
    } catch (error) {
      setActivityFormError(userErrorMessage(error, "The activity could not be saved."));
    } finally {
      setActivitySaving(false);
    }
  }

  async function completeReminder(reminder: DashboardReminder) {
    if (!session) return false;
    const actionId = `${reminder.source}-${reminder.id}`;
    setDashboardActionId(actionId);
    setDashboardError(null);
    try {
      const isRecurringPayment = reminder.source === "recurring" && reminder.planType === "payment";
      if (isRecurringPayment) {
        // Payment completion has a financial side effect. It must use the
        // server-side mark-paid transaction so an occurrence cannot be marked
        // complete without recording its corresponding expense.
        const paymentAmount = reminder.amount === null ? null : Number(reminder.amount);
        await markRecurringPaymentPaid(
          session.access_token,
          reminder.id,
          paymentAmount !== null && Number.isFinite(paymentAmount) && paymentAmount > 0 ? paymentAmount : null,
        );
      } else {
        await completeDashboardReminder(session.access_token, reminder);
      }
      setStatusNotice("Task completed");
      setDashboard((current) => applyCompletedReminder(current, reminder));
      if (isRecurringPayment) void refreshFinance();
      void refreshDashboard(true);
      return true;
    } catch (error) {
      setDashboardError(userErrorMessage(error, "The reminder could not be completed."));
      return false;
    } finally {
      setDashboardActionId(null);
    }
  }

  async function deleteScheduledActivity(reminder: DashboardReminder) {
    if (reminder.source === "device_calendar") {
      setDashboardError("This imported calendar event is read-only. Delete it in your device calendar, then sync again.");
      return false;
    }
    if (!session) return false;
    setDashboardError(null);
    try {
      if (reminder.source === "recurring") await cancelRecurringOccurrence(session.access_token, reminder.id);
      else await cancelScheduleItem(session.access_token, reminder.id);
      // Cancellation queues a device-calendar deletion. Unlike the web app,
      // the native client can carry out that queued change immediately.
      if (Platform.OS !== "web" && userProfile?.calendarSyncEnabled) {
        void syncDeviceCalendarWithFeedback(session.access_token);
      }
      void refreshDashboard();
      setExpandedScheduleId(null);
      return true;
    } catch (error) {
      setDashboardError(userErrorMessage(error, "The activity could not be deleted."));
      return false;
    }
  }

  async function markScheduledPaymentPaid(reminder: DashboardReminder) {
    if (!session || reminder.source !== "recurring" || reminder.planType !== "payment") return false;
    setDashboardError(null);
    try {
      await markRecurringPaymentPaid(session.access_token, reminder.id);
      if (Platform.OS !== "web" && userProfile?.calendarSyncEnabled) {
        void syncDeviceCalendarWithFeedback(session.access_token);
      }
      await Promise.all([refreshDashboard(), refreshFinance()]);
      setExpandedScheduleId(null);
      return true;
    } catch (error) {
      setDashboardError(userErrorMessage(error, "The recurring payment could not be recorded."));
      return false;
    }
  }

  async function moveOverdueTaskToToday(reminder: DashboardReminder) {
    if (!session) return false;
    const actionId = `${reminder.source}-${reminder.id}`;
    const nextSlot = new Date();
    nextSlot.setSeconds(0, 0);
    // Never choose the current boundary: it could already be in the past by
    // the time the request reaches the API.
    nextSlot.setMinutes(nextSlot.getMinutes() + (30 - (nextSlot.getMinutes() % 30)));
    setDashboardActionId(actionId);
    setDashboardError(null);
    try {
      await rescheduleDashboardReminder(session.access_token, reminder, nextSlot.toISOString());
      setStatusNotice("Moved to today");
      setDashboard((current) => applyMovedReminder(current, reminder, nextSlot.toISOString()));
      void refreshDashboard(true);
      return true;
    } catch (error) {
      setDashboardError(userErrorMessage(error, "The task could not be moved to today."));
      return false;
    } finally {
      setDashboardActionId(null);
    }
  }

  async function sendToAgent(text: string, displayText = text) {
    const trimmedMessage = text.trim();
    if (!trimmedMessage || !session) return;

    setLoading(true);
    setErrorMessage(null);
    // Choice values can be opaque IDs needed by the server. Keep that value
    // out of the conversation UI while still submitting it unchanged.
    setMessages((current) => [...current, { id: `local-user-${Date.now()}`, role: "user", text: displayText.trim() || trimmedMessage, createdAt: new Date().toISOString() }]);
    setMessage("");
    try {
      const response = await askAgent(session.access_token, trimmedMessage, draft, oneTimeDraft, savingsGoalDraft, financialTransactionDraft);
      setDraft(response.draft);
      setOneTimeDraft(response.oneTimeDraft);
      setSavingsGoalDraft(response.savingsGoalDraft);
      setFinancialTransactionDraft(response.financialTransactionDraft ?? emptyFinancialTransactionDraft);
      setAgentResponse(response);
      setMessages((current) => [...current, {
        id: `local-agent-${Date.now()}`,
        role: "agent",
        text: response.question,
        createdAt: new Date().toISOString(),
        sources: response.sources,
        searchResults: response.searchResults,
      }]);
      refreshDataChangedByAgent(response);
    } catch (error) {
      if (error instanceof AgentRequestInterruptedError) {
        setErrorMessage(error.message);
        // A cancelled native fetch does not mean the server cancelled its
        // work. Reload persisted messages once before offering a retry, which
        // avoids duplicate plans when the original request did complete.
        void loadConversationMessages(session.access_token)
          .then((storedMessages) => {
            const requestWasStored = storedMessages.some((storedMessage) => storedMessage.role === "user" && storedMessage.content === trimmedMessage);
            if (!requestWasStored) return;
            setMessages(storedMessages.map((storedMessage) => ({
              id: storedMessage.id,
              role: storedMessage.role,
              text: storedMessage.content,
              createdAt: storedMessage.created_at,
              sources: storedMessage.sources,
              searchResults: storedMessage.searchResults,
            })));
            setErrorMessage(null);
          })
          .catch(() => undefined);
      } else {
        setErrorMessage(userErrorMessage(error, "The agent could not respond. Please try again."));
        // Preserve the user's text for a retry only when the server definitely
        // rejected or did not receive it.
        setMessage(trimmedMessage);
      }
    } finally {
      setLoading(false);
    }
  }

  async function sendToCoach(text: string, sessionDraft = coachDraft, sessionOneTimeDraft = coachOneTimeDraft, sessionSavingsGoalDraft = coachSavingsGoalDraft, sessionFinancialTransactionDraft = coachFinancialTransactionDraft, displayText = text, coachMode?: import("./src/lib/agentApi").CoachMode) {
    const trimmedMessage = text.trim();
    if (!trimmedMessage || !session) return;

    setCoachLoading(true);
    setCoachError(null);
    setCoachMessages((current) => [...current, { id: `coach-user-${Date.now()}`, role: "user", text: displayText.trim() || trimmedMessage, createdAt: new Date().toISOString() }]);
    setCoachMessage("");
    try {
      const coachHistory = coachMessages.slice(-8).map((turn) => ({ role: turn.role, content: turn.text }));
      const response = await askAgent(session.access_token, trimmedMessage, sessionDraft, sessionOneTimeDraft, sessionSavingsGoalDraft, sessionFinancialTransactionDraft, true, coachMode, coachHistory);
      setCoachDraft(response.draft);
      setCoachOneTimeDraft(response.oneTimeDraft);
      setCoachSavingsGoalDraft(response.savingsGoalDraft);
      setCoachFinancialTransactionDraft(response.financialTransactionDraft ?? emptyFinancialTransactionDraft);
      setCoachResponse(response);
      setCoachMessages((current) => [...current, { id: `coach-agent-${Date.now()}`, role: "agent", text: response.question, createdAt: new Date().toISOString(), sources: response.sources, searchResults: response.searchResults }]);
      refreshDataChangedByAgent(response);
    } catch (error) {
      setCoachError(userErrorMessage(error, "Coach could not respond. Please try again."));
      setCoachMessage(trimmedMessage);
    } finally {
      setCoachLoading(false);
    }
  }

  function showFinanceCoachAdvice(text: string) {
    setMessages((current) => [...current, {
      id: `local-finance-coach-${Date.now()}`,
      role: "agent",
      text,
      createdAt: new Date().toISOString(),
    }]);
  }

  // Focused Coach sessions are read-only, temporary advice. Saved actions
  // remain in the main Agent flow, where guided actions can safely persist.
  function openCoach(prompt: string, coachMode: import("./src/lib/agentApi").CoachMode) {
    setCoachVisible(true);
    setCoachMessage("");
    setCoachMessages([]);
    setCoachDraft(emptyDraft);
    setCoachOneTimeDraft(emptyOneTimeDraft);
    setCoachSavingsGoalDraft(emptySavingsGoalDraft);
    setCoachFinancialTransactionDraft(emptyFinancialTransactionDraft);
    setCoachResponse(null);
    setCoachError(null);
    void sendToCoach(prompt, emptyDraft, emptyOneTimeDraft, emptySavingsGoalDraft, emptyFinancialTransactionDraft, prompt, coachMode);
  }

  const selectedDayItems = useMemo(() => [...dashboard.today, ...dashboard.upcoming]
    .filter((item) => sameLocalDay(new Date(item.effectiveFor), selectedScheduleDate))
    .sort((left, right) => left.effectiveFor.localeCompare(right.effectiveFor)), [dashboard, selectedScheduleDate]);
  if (!session) {
    return <AuthScreen />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <AppShell screen={screen} onNavigate={setScreen}>
          {screen === "dashboard" && <DashboardScreen dashboard={dashboard} finance={finance} error={dashboardError} completingId={dashboardActionId} onComplete={completeReminder} onMoveOverdueToToday={moveOverdueTaskToToday} onViewSchedule={() => setScreen("schedule")} onViewMoney={() => setScreen("finance")} onPlanToday={() => openCoach("Review my agenda and unfinished tasks. Help me make a realistic plan for today and point out what needs attention.", "plan")} onReviewMoney={() => openCoach("Review my finances this month. Explain what needs attention and suggest practical next steps.", "finance")} onEndOfDayReview={() => openCoach("Review my day. Summarize what I completed, help me decide what to carry forward, and suggest a realistic plan for tomorrow.", "end_of_day")} />}
          {screen === "schedule" && <ScheduleScreen selectedDate={selectedScheduleDate} items={selectedDayItems} agendaItems={[...dashboard.today, ...dashboard.upcoming]} recurringPlans={recurringPlans} error={dashboardError} expandedId={expandedScheduleId} onSelectDate={setSelectedScheduleDate} onToggleItem={(id) => setExpandedScheduleId((current) => current === id ? null : id)} onCreate={() => openActivityEditor()} onEdit={openScheduledItemEditor} onDelete={deleteScheduledActivity} onMarkPaymentPaid={markScheduledPaymentPaid} onManageRoutines={() => setScreen("recurring")} />}
          {screen === "recurring" && <RecurringScreen plans={recurringPlans} error={recurringError} onCreate={() => openActivityEditor("weekly")} onEdit={(plan) => openActivityEditor("weekly", plan)} onPauseResume={toggleRecurringPlan} onDelete={deleteRecurringPlan} onBack={() => setScreen("schedule")} />}
          {screen === "finance" && <FinanceScreen accessToken={session.access_token} finance={finance} transactions={transactions} error={financeError} onRefresh={refreshFinance} onCoachAdvice={showFinanceCoachAdvice} onNotice={setStatusNotice} upcomingPayment={dashboard.upcomingPayment} onOpenCoach={(prompt) => openCoach(prompt ?? "Review my finances this month. Explain what needs attention and suggest practical next steps.", /goal|saving/i.test(prompt ?? "") ? "goals" : "finance")} />}
          {screen === "agent" && <AgentScreen messages={messages} message={message} loading={loading} error={errorMessage} response={agentResponse} showActionTrace={userProfile?.showActionTrace ?? true} onMessageChange={setMessage} onSend={sendToAgent} />}
          {screen === "profile" && <ProfileScreen profile={userProfile} loading={profileLoading} error={profileError} calendarSyncError={calendarSyncError} calendarSyncing={calendarSyncing} saving={profileSaving} onSave={saveUserProfile} onSyncCalendar={() => void syncCalendarNow()} onLogout={() => void supabase.auth.signOut()} />}
        </AppShell>
        <StatusToast message={statusNotice} onDismiss={dismissStatusNotice} />
        <FocusedCoachModal error={coachError} loading={coachLoading} message={coachMessage} messages={coachMessages} onClose={() => setCoachVisible(false)} onMessageChange={setCoachMessage} onSend={(text, displayText) => { void sendToCoach(text, coachDraft, coachOneTimeDraft, coachSavingsGoalDraft, coachFinancialTransactionDraft, displayText); }} response={coachResponse} showActionTrace={userProfile?.showActionTrace ?? true} visible={coachVisible} />
        <ActivityEditorModal visible={activityModalVisible} heading={editingRecurringPlan ? "Edit recurring plan" : editingScheduleItem ? "Edit activity" : activityRepeat !== "none" ? "Create recurring plan" : "Create activity"} title={activityTitle} date={activityDate} time={activityTime} endDate={activityEndDate} endTime={activityEndTime} durationMinutes={activityDurationMinutes} allDay={activityAllDay} availability={activityAllDay ? null : activityAvailability} notes={activityNotes} repeat={activityRepeat} planType={activityPlanType} amount={activityAmount} currency={activityCurrency} allowNoRepeat={!editingRecurringPlan} showRepeat={!editingScheduleItem} saving={activitySaving} error={activityFormError} errors={activityFieldErrors} onClose={() => { setActivityModalVisible(false); setEditingRecurringPlan(null); setEditingScheduleItem(null); }} onTitleChange={(value) => { setActivityTitle(value); setActivityFieldErrors({}); setActivityFormError(null); }} onDateChange={(value) => { setActivityDate(value); setActivityFieldErrors({}); setActivityFormError(null); setActivityAvailability(null); setAllowActivityConflict(false); }} onTimeChange={(value) => { setActivityTime(value); setActivityFieldErrors({}); setActivityFormError(null); setActivityAvailability(null); setAllowActivityConflict(false); }} onAllDayChange={(value) => { setActivityAllDay(value); setActivityFieldErrors({}); setActivityAvailability(null); setAllowActivityConflict(false); setActivityFormError(null); }} onEndDateChange={setActivityEndDate} onEndTimeChange={setActivityEndTime} onDurationChange={(value) => { setActivityDurationMinutes(value); setActivityAvailability(null); setAllowActivityConflict(false); }} onNotesChange={setActivityNotes} onRepeatChange={setActivityRepeat} onPlanTypeChange={setActivityPlanType} onAmountChange={(value) => { setActivityAmount(value.replace(/[^0-9.]/g, "")); setActivityFieldErrors({}); setActivityFormError(null); }} onSelectSuggestion={(scheduledAt) => { const date = new Date(scheduledAt); const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date); const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ""; setActivityDate(`${part("year")}-${part("month")}-${part("day")}`); setActivityTime(`${part("hour")}:${part("minute")}`); setActivityFieldErrors({}); setActivityFormError(null); setActivityAvailability(null); setAllowActivityConflict(false); }} onKeepConflictingTime={() => { setAllowActivityConflict(true); setActivityAvailability(null); setActivityFormError("Conflict kept. Tap Save again to continue."); }} onSave={saveManualActivity} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
