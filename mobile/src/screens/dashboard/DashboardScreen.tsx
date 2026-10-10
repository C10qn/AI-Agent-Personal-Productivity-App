import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import type { DashboardData, DashboardReminder, FinanceSummary } from "../../lib/agentApi";
import { formatTime, greetingForNow } from "../../utils/date";

type DashboardScreenProps = {
  dashboard: DashboardData;
  finance: FinanceSummary | null;
  error: string | null;
  completingId: string | null;
  onComplete: (reminder: DashboardReminder) => void;
  onViewSchedule: () => void;
};

/** The dashboard is a read model: it only surfaces real data returned by APIs. */
export function DashboardScreen({ dashboard, finance, error, completingId, onComplete, onViewSchedule }: DashboardScreenProps) {
  // The dashboard owns its page scroll; the agenda keeps its fixed-height inner list.
  return <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <View style={styles.greeting}><Text style={styles.greetingTitle}>{greetingForNow()}</Text><Text style={styles.greetingDate}>{new Date().toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long" })}</Text></View>
    {error && <Text style={styles.error}>{error}</Text>}
    <View style={styles.agendaCard}>
      <View style={styles.agendaHeading}><Text style={styles.sectionTitle}>Today’s agenda</Text><Pressable onPress={onViewSchedule}><Text style={styles.link}>View full schedule</Text></Pressable></View>
      <ScrollView nestedScrollEnabled style={styles.agendaList} contentContainerStyle={styles.agendaListContent}>
        {!error && dashboard.today.length === 0 ? <Text style={styles.empty}>Nothing planned for today</Text> : dashboard.today.map((reminder) => <AgendaItem key={`${reminder.source}-${reminder.id}`} reminder={reminder} completing={completingId === `${reminder.source}-${reminder.id}`} onComplete={onComplete} />)}
      </ScrollView>
    </View>
    {dashboard.savingsGoals.map((goal) => <View key={goal.id} style={styles.goalCard}><View style={styles.goalHeader}><Text style={styles.goalTitle}>{goal.title}</Text><Text style={styles.goalPercent}>{goal.progressPercent}%</Text></View><Text style={styles.muted}>{goal.currency} {goal.savedAmount.toLocaleString()} saved of {goal.currency} {goal.targetAmount.toLocaleString()}</Text><View style={styles.track}><View style={[styles.fill, { width: `${goal.progressPercent}%` }]} /></View><Text style={styles.muted}>{goal.estimatedCompletionDate ? `Estimated ${new Date(goal.estimatedCompletionDate).toLocaleDateString("en-MY", { month: "short", year: "numeric" })}` : `${goal.remainingAmount.toLocaleString()} remaining`}</Text></View>)}
    {finance?.month.totalsByCurrency.map((total) => <View key={total.currency} style={styles.monthCard}><Text style={styles.sectionTitle}>This month</Text><View style={styles.monthlyRow}><Text style={styles.goalTitle}>{total.currency}</Text><Text style={styles.income}>Income {total.currency} {total.income.toLocaleString()}</Text><Text style={styles.expense}>Spent {total.currency} {total.expenses.toLocaleString()}</Text><Text style={styles.net}>Net {total.currency} {total.net.toLocaleString()}</Text></View></View>)}
  </ScrollView>;
}

function AgendaItem({ reminder, completing, onComplete }: { reminder: DashboardReminder; completing: boolean; onComplete: (reminder: DashboardReminder) => void }) {
  return <View style={styles.agendaItem}><Text style={styles.agendaTime}>{formatTime(reminder.effectiveFor)}</Text><Text numberOfLines={1} style={styles.agendaTitle}>{reminder.title}</Text><Pressable accessibilityLabel={`Complete ${reminder.title}`} disabled={completing} onPress={() => onComplete(reminder)} style={styles.check}><Text style={styles.checkText}>{completing ? "…" : "✓"}</Text></Pressable></View>;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: 12, padding: 18 }, greeting: { gap: 4, marginBottom: 4 }, greetingTitle: { color: "#0f172a", fontSize: 28, fontWeight: "700" }, greetingDate: { color: "#64748b", fontSize: 15 }, error: { backgroundColor: "#fff0f0", borderRadius: 12, color: "#a12929", padding: 13 }, sectionTitle: { color: "#0f172a", fontSize: 19, fontWeight: "800" }, link: { color: "#2563eb", fontSize: 13, fontWeight: "700" }, agendaCard: { backgroundColor: "#ffffff", borderColor: "#e2e8f0", borderRadius: 20, borderWidth: 1, minHeight: 310, padding: 16 }, agendaHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }, agendaList: { maxHeight: 248 }, agendaListContent: { gap: 2, paddingBottom: 4 }, empty: { color: "#64748b", paddingTop: 22, textAlign: "center" }, agendaItem: { alignItems: "center", borderBottomColor: "#f1f5f9", borderBottomWidth: 1, flexDirection: "row", gap: 12, minHeight: 56, paddingVertical: 8 }, agendaTime: { color: "#64748b", fontSize: 13, width: 76 }, agendaTitle: { color: "#0f172a", flex: 1, fontSize: 16, fontWeight: "600" }, check: { alignItems: "center", borderColor: "#94a3b8", borderRadius: 14, borderWidth: 2, height: 28, justifyContent: "center", width: 28 }, checkText: { color: "#2563eb", fontSize: 16, fontWeight: "800" }, goalCard: { backgroundColor: "#ffffff", borderColor: "#e2e8f0", borderRadius: 20, borderWidth: 1, gap: 8, padding: 16 }, goalHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, goalTitle: { color: "#0f172a", fontSize: 17, fontWeight: "800" }, goalPercent: { color: "#2563eb", fontWeight: "800" }, muted: { color: "#64748b", fontSize: 14 }, track: { backgroundColor: "#e0f2fe", borderRadius: 6, height: 10, overflow: "hidden" }, fill: { backgroundColor: "#2563eb", borderRadius: 6, height: "100%" }, monthCard: { backgroundColor: "#ffffff", borderColor: "#e2e8f0", borderRadius: 20, borderWidth: 1, gap: 10, padding: 16 }, monthlyRow: { backgroundColor: "#f8fafc", borderRadius: 12, gap: 4, padding: 12 }, income: { color: "#177851", fontWeight: "700" }, expense: { color: "#ae3d3d", fontWeight: "700" }, net: { color: "#2563eb", fontWeight: "700" },
});
