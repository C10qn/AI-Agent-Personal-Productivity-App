import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { Session } from "@supabase/supabase-js";

import {
  askAgent,
  completeDashboardReminder,
  deferDashboardReminder,
  confirmOccurrenceDeferral,
  confirmOneTimeItem,
  confirmRecurringPlan,
  loadDashboard,
  loadConversationMessages,
  rescheduleDashboardReminder,
  type AgentDraft,
  type AgentResponse,
  type DashboardData,
  type DashboardReminder,
  type OneTimeItemDraft,
} from "./src/lib/agentApi";
import { supabase } from "./src/lib/supabase";
import { AuthScreen } from "./src/screens/AuthScreen";

const emptyDraft: AgentDraft = {
  title: null,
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

type Message = { id: string; role: "user" | "agent"; text: string };
type Screen = "agent" | "dashboard";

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

function tomorrowDateInput() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [screen, setScreen] = useState<Screen>("agent");
  const [dashboard, setDashboard] = useState<DashboardData>({ today: [], upcoming: [] });
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [dashboardActionId, setDashboardActionId] = useState<string | null>(null);
  const [rescheduleReminder, setRescheduleReminder] = useState<DashboardReminder | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [draft, setDraft] = useState<AgentDraft>(emptyDraft);
  const [oneTimeDraft, setOneTimeDraft] = useState<OneTimeItemDraft>(emptyOneTimeDraft);
  const [agentResponse, setAgentResponse] = useState<AgentResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
        })));
      })
      .catch(() => {
        // A conversation-history failure must not prevent the agent from working.
      });
  }, [session]);

  useEffect(() => {
    if (!session || screen !== "dashboard") return;

    setDashboardError(null);
    loadDashboard(session.access_token)
      .then(setDashboard)
      .catch((error) => {
        setDashboardError(error instanceof Error ? error.message : "Dashboard could not be loaded.");
      });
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

  async function sendToAgent(text: string) {
    const trimmedMessage = text.trim();
    if (!trimmedMessage || !session) return;

    setLoading(true);
    setErrorMessage(null);
    setMessages((current) => [...current, { id: `local-user-${Date.now()}`, role: "user", text: trimmedMessage }]);
    setMessage("");
    try {
      const response = await askAgent(session.access_token, trimmedMessage, draft, oneTimeDraft);
      setDraft(response.draft);
      setOneTimeDraft(response.oneTimeDraft);
      setAgentResponse(response);
      setMessages((current) => [...current, { id: `local-agent-${Date.now()}`, role: "agent", text: response.question }]);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The agent could not respond. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function confirmPlan() {
    if (!session) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      await confirmRecurringPlan(session.access_token, draft);
      setMessages((current) => [...current, { id: `local-agent-${Date.now()}`, role: "agent", text: "Your recurring plan has been saved." }]);
      setDraft(emptyDraft);
      setAgentResponse(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The plan could not be saved. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function confirmDeferral() {
    if (!session || !agentResponse?.occurrenceId || !agentResponse?.deferDays || !agentResponse.reminderSource) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      if (agentResponse.reminderSource === "recurring") {
        await confirmOccurrenceDeferral(session.access_token, agentResponse.occurrenceId, agentResponse.deferDays);
      } else {
        await deferDashboardReminder(session.access_token, agentResponse.reminderSource, agentResponse.occurrenceId, agentResponse.deferDays);
      }
      const dayLabel = agentResponse.deferDays === 1 ? "tomorrow" : `in ${agentResponse.deferDays} days`;
      setMessages((current) => [...current, { id: `local-agent-${Date.now()}`, role: "agent", text: `Done. I moved this occurrence to ${dayLabel}.` }]);
      setAgentResponse(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The occurrence could not be deferred. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function confirmOneTimeReminder() {
    if (!session) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      await confirmOneTimeItem(session.access_token, oneTimeDraft);
      setMessages((current) => [...current, { id: `local-agent-${Date.now()}`, role: "agent", text: "Your reminder has been saved." }]);
      setOneTimeDraft(emptyOneTimeDraft);
      setAgentResponse(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The one-time reminder could not be saved. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!session) {
    return <AuthScreen />;
  }

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>YOUR AGENT</Text>
            <Text style={styles.headerTitle}>{screen === "agent" ? "Plan something" : "Your dashboard"}</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable onPress={() => setScreen(screen === "agent" ? "dashboard" : "agent")}><Text style={styles.dashboardLink}>{screen === "agent" ? "Dashboard" : "Agent"}</Text></Pressable>
            <Pressable onPress={() => supabase.auth.signOut()}><Text style={styles.signOut}>Sign out</Text></Pressable>
          </View>
        </View>
        <ScrollView contentContainerStyle={styles.messages}>
          {screen === "dashboard" ? (<>
            <Text style={styles.sectionTitle}>Today</Text>
            {dashboardError && <Text style={styles.errorText}>{dashboardError}</Text>}
            {!dashboardError && dashboard.today.length === 0 && <Text style={styles.emptyCard}>No reminders scheduled for today.</Text>}
            {dashboard.today.map(renderReminderCard)}
            <Text style={styles.sectionTitle}>All upcoming reminders</Text>
            {!dashboardError && dashboard.upcoming.length === 0 && <Text style={styles.emptyCard}>Your agent has not created any upcoming reminders yet.</Text>}
            {dashboard.upcoming.map(renderReminderCard)}
          </>) : (<>
            {messages.length === 0 && <Text style={styles.hint}>Try: “I need to pay rent for the next two years.”</Text>}
            {messages.map((item) => (
              <View key={item.id} style={[styles.bubble, item.role === "user" ? styles.userBubble : styles.agentBubble]}>
                <Text style={item.role === "user" ? styles.userText : styles.agentText}>{item.text}</Text>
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
            {agentResponse?.action === "propose_recurring_plan" &&
            (<>
              <View style={styles.planReviewCard}>
                <Text style={styles.planReviewTitle}>Review recurring plan</Text>
                <View style={styles.planReviewRow}><Text style={styles.planReviewLabel}>Name</Text><Text style={styles.planReviewValue}>{draft.title ?? "Not set"}</Text></View>
                <View style={styles.planReviewRow}><Text style={styles.planReviewLabel}>Type</Text><Text style={styles.planReviewValue}>{draft.planType ?? "Not set"}</Text></View>
                {draft.planType === "payment" && <View style={styles.planReviewRow}><Text style={styles.planReviewLabel}>Amount</Text><Text style={styles.planReviewValue}>{draft.amount && draft.currency ? `${draft.currency} ${draft.amount}` : "Not set"}</Text></View>}
                <View style={styles.planReviewRow}><Text style={styles.planReviewLabel}>Repeats</Text><Text style={styles.planReviewValue}>{draft.frequency ?? "Not set"}</Text></View>
                {draft.dueDay && <View style={styles.planReviewRow}><Text style={styles.planReviewLabel}>Due day</Text><Text style={styles.planReviewValue}>Day {draft.dueDay} of each month</Text></View>}
                <View style={styles.planReviewRow}><Text style={styles.planReviewLabel}>Starts</Text><Text style={styles.planReviewValue}>{formatDraftDate(draft.startsAt)}</Text></View>
                <View style={styles.planReviewRow}><Text style={styles.planReviewLabel}>Ends</Text><Text style={styles.planReviewValue}>{formatDraftDate(draft.endsAt)}</Text></View>
              </View>
              {isAgentDemoMode ? (
                <Text style={styles.demoMessage}>Agent test mode: saving is disabled.</Text>
              ) : (
                <Pressable disabled={loading} onPress={confirmPlan} style={styles.confirmButton}>
                  <Text style={styles.primaryButtonText}>Confirm and save plan</Text>
                </Pressable>
              )}
              </>)}
            {agentResponse?.action === "propose_one_time_item" && (<>
              <View style={styles.planReviewCard}>
                <Text style={styles.planReviewTitle}>Review reminder</Text>
                <View style={styles.planReviewRow}><Text style={styles.planReviewLabel}>Name</Text><Text style={styles.planReviewValue}>{oneTimeDraft.title ?? "Not set"}</Text></View>
                <View style={styles.planReviewRow}><Text style={styles.planReviewLabel}>When</Text><Text style={styles.planReviewValue}>{formatDraftDate(oneTimeDraft.scheduledAt)}</Text></View>
                {oneTimeDraft.notes && <View style={styles.planReviewRow}><Text style={styles.planReviewLabel}>Details</Text><Text style={styles.planReviewValue}>{oneTimeDraft.notes}</Text></View>}
              </View>
              <Pressable disabled={loading} onPress={confirmOneTimeReminder} style={styles.confirmButton}>
                <Text style={styles.primaryButtonText}>Confirm and save reminder</Text>
              </Pressable>
            </>)}
            {agentResponse?.action === "propose_defer_occurrence" &&
            (isAgentDemoMode ? (
              <Text style={styles.demoMessage}>Agent test mode: deferring is disabled.</Text>
            ) : (
              <Pressable disabled={loading || !agentResponse.occurrenceId || !agentResponse.deferDays || !agentResponse.reminderSource} onPress={confirmDeferral} style={styles.confirmButton}>
                <Text style={styles.primaryButtonText}>Confirm and move {agentResponse.deferDays === 1 ? "to tomorrow" : `by ${agentResponse.deferDays} days`}</Text>
              </Pressable>
              ))}
            {errorMessage && <Text style={styles.errorText}>{errorMessage}</Text>}
          </>)}
        </ScrollView>
        {screen === "agent" && <View style={styles.composer}>
          <TextInput editable={!loading} multiline onChangeText={setMessage} placeholder="Tell your agent what you need…" style={styles.composerInput} value={message} />
          <Pressable disabled={loading || !message.trim()} onPress={() => sendToAgent(message)} style={styles.sendButton}>
            {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Send</Text>}
          </Pressable>
        </View>}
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
  sendButton: { alignItems: "center", backgroundColor: "#4355c5", borderRadius: 12, justifyContent: "center", minHeight: 50, paddingHorizontal: 16 },
});
