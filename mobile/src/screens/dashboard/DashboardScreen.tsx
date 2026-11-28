import { useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, type LayoutChangeEvent, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { AgendaChecklistItem } from "../../features/activities/components/AgendaChecklistItem";
import type { DashboardData, DashboardReminder, FinanceSummary, RoutineProgress } from "../../lib/agentApi";
import { useTheme } from "../../theme/ThemeProvider";
import { motion } from "../../theme/motion";
import { radius, spacing } from "../../theme/tokens";
import { useReduceMotion } from "../../theme/useReduceMotion";

type DashboardScreenProps = { dashboard: DashboardData; finance: FinanceSummary | null; error: string | null; completingId: string | null; onComplete: (reminder: DashboardReminder) => Promise<boolean>; onMoveOverdueToToday: (reminder: DashboardReminder) => Promise<boolean>; onViewSchedule: () => void; onViewMoney: () => void; onReviewMoney: () => void; onPlanToday: () => void; onEndOfDayReview: () => void; };

/** The daily command centre keeps completion one tap away and Coach contextual. */
export function DashboardScreen({ dashboard, finance, error, completingId, onComplete, onMoveOverdueToToday, onViewSchedule, onViewMoney, onReviewMoney, onPlanToday, onEndOfDayReview }: DashboardScreenProps) {
  const { colors } = useTheme();
  const activeToday = dashboard.today.filter((item) => item.status !== "completed" && item.status !== "paid");
  const completedToday = dashboard.today.length - activeToday.length;
  const overdueCount = dashboard.overdue.length;
  return <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <View style={styles.hero}><Text accessibilityRole="header" style={[styles.greeting, { color: colors.text }]}>{new Date().toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long" })}</Text><Text style={[styles.date, { color: colors.textMuted }]}>{activeToday.length === 0 && overdueCount === 0 ? "No tasks planned yet" : `${activeToday.length} planned${overdueCount > 0 ? ` · ${overdueCount} overdue` : ""}`}</Text></View>
    <CoachBrief activeCount={activeToday.length} overdueCount={overdueCount} onPlanToday={onPlanToday} />
    {error ? <Text accessibilityRole="alert" style={[styles.error, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{error}</Text> : null}
    {overdueCount > 0 ? <AttentionCard reminders={dashboard.overdue} completingId={completingId} onComplete={onComplete} onMove={onMoveOverdueToToday} /> : null}
    <View style={[styles.checklist, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.sectionHeader}><View><Text style={[styles.sectionTitle, { color: colors.text }]}>Today’s checklist</Text><Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>{activeToday.length === 0 ? "You’re all clear for today." : `${activeToday.length} to do${completedToday > 0 ? ` · ${completedToday} finished` : ""}`}</Text></View><Pressable accessibilityLabel="View full schedule" onPress={onViewSchedule} style={({ pressed }) => [styles.textAction, { backgroundColor: pressed ? colors.surfacePressed : colors.primarySoft }]}><Text style={[styles.textActionLabel, { color: colors.primary }]}>View plan</Text></Pressable></View>
      {activeToday.length > 0 ? activeToday.map((reminder) => <AgendaChecklistItem key={`${reminder.source}-${reminder.id}`} reminder={reminder} completing={completingId === `${reminder.source}-${reminder.id}`} onComplete={onComplete} />) : <EmptyChecklist onViewSchedule={onViewSchedule} />}
    </View>
    <UpcomingPayment payment={dashboard.upcomingPayment} onOpenMoney={onViewMoney} />
    <RoutineProgressSection monthly={dashboard.routineProgress.monthly} weekly={dashboard.routineProgress.weekly} />
    <MoneyPulse finance={finance} onViewMoney={onViewMoney} onReviewMoney={onReviewMoney} />
    <Goals goals={dashboard.savingsGoals} />
    <EndOfDayReview review={dashboard.endOfDayReview} onReview={onEndOfDayReview} />
  </ScrollView>;
}

function CoachBrief({ activeCount, overdueCount, onPlanToday }: { activeCount: number; overdueCount: number; onPlanToday: () => void }) { const { colors } = useTheme(); const status = overdueCount > 0 ? "Start with the most urgent item" : activeCount > 0 ? `${activeCount} item${activeCount === 1 ? "" : "s"} in today’s plan` : "Your day is open"; return <View style={[styles.coachBrief, { backgroundColor: colors.primary, borderColor: colors.primaryPressed }]}><View style={styles.coachCopy}><Text style={[styles.coachKicker, { color: colors.primarySoft }]}>Coach</Text><Text style={[styles.coachMessage, { color: colors.textInverse }]}>{status}</Text></View><Pressable accessibilityLabel="Open Coach to plan today" onPress={onPlanToday} style={({ pressed }) => [styles.coachAction, { backgroundColor: pressed ? colors.surfacePressed : colors.surface }]}><Text style={[styles.coachActionText, { color: colors.primary }]}>Plan</Text></Pressable></View>; }
function AttentionCard({ reminders, completingId, onComplete, onMove }: { reminders: DashboardReminder[]; completingId: string | null; onComplete: (reminder: DashboardReminder) => Promise<boolean>; onMove: (reminder: DashboardReminder) => Promise<boolean> }) { const { colors } = useTheme(); return <View style={[styles.attention, { backgroundColor: colors.surface, borderColor: colors.border, borderLeftColor: colors.warning }]}><View style={styles.attentionHeader}><Text style={[styles.attentionTitle, { color: colors.text }]}>Needs attention</Text><Text style={[styles.attentionCount, { color: colors.warning }]}>{reminders.length} overdue</Text></View>{reminders.slice(0, 3).map((task) => <AttentionRow busy={completingId === `${task.source}-${task.id}`} key={`${task.source}-${task.id}`} task={task} onComplete={onComplete} onMove={onMove} />)}</View>; }

function AttentionRow({ task, busy, onComplete, onMove }: { task: DashboardReminder; busy: boolean; onComplete: (reminder: DashboardReminder) => Promise<boolean>; onMove: (reminder: DashboardReminder) => Promise<boolean> }) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const visualProgress = useRef(new Animated.Value(0)).current;
  const collapseProgress = useRef(new Animated.Value(0)).current;
  const measuredHeight = useRef(0);
  const [action, setAction] = useState<"move" | "complete" | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const working = busy || action !== null;

  const animateExit = () => new Promise<void>((resolve) => {
    if (reduceMotion) {
      visualProgress.setValue(1);
      collapseProgress.setValue(1);
      resolve();
      return;
    }
    Animated.parallel([
      Animated.timing(visualProgress, { duration: motion.relaxed, easing: Easing.inOut(Easing.cubic), toValue: 1, useNativeDriver: true }),
      Animated.timing(collapseProgress, { duration: motion.relaxed, easing: Easing.inOut(Easing.cubic), toValue: 1, useNativeDriver: false }),
    ]).start(() => resolve());
  });
  const run = async (nextAction: "move" | "complete") => {
    if (working) return;
    setAction(nextAction);
    const succeeded = nextAction === "move" ? await onMove(task) : await onComplete(task);
    if (!succeeded) { setAction(null); return; }
    await animateExit();
    setDismissed(true);
  };
  const rememberHeight = (event: LayoutChangeEvent) => {
    if (action === null) measuredHeight.current = event.nativeEvent.layout.height;
  };

  if (dismissed) return null;

  return <Animated.View onLayout={rememberHeight} style={[styles.attentionRow, action !== null && measuredHeight.current > 0 ? { height: collapseProgress.interpolate({ inputRange: [0, 1], outputRange: [measuredHeight.current, 0] }) } : null, { borderTopColor: colors.border, opacity: visualProgress.interpolate({ inputRange: [0, 0.25, 1], outputRange: [1, 1, 0] }), transform: [{ translateX: visualProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }) }] }]}>
    <Text numberOfLines={2} style={[styles.attentionTask, { color: colors.text }]}>{task.title}</Text>
    <Pressable accessibilityLabel={action === "move" ? `Moving ${task.title} to today` : `Move ${task.title} to today`} accessibilityState={{ busy: action === "move", disabled: working }} disabled={working} onPress={() => void run("move")} style={({ pressed }) => [styles.outlineAction, { backgroundColor: pressed ? colors.surfacePressed : "transparent" }, working && styles.actionDisabled]}>{action === "move" ? <ActivityIndicator color={colors.primary} size="small" /> : <Text style={[styles.outlineActionText, { color: colors.primary }]}>Move to today</Text>}</Pressable>
    <Pressable accessibilityLabel={action === "complete" ? `Finishing ${task.title}` : `Complete ${task.title}`} accessibilityState={{ busy: action === "complete", disabled: working }} disabled={working} onPress={() => void run("complete")} style={({ pressed }) => [styles.completeAction, { backgroundColor: pressed ? colors.primaryPressed : colors.primary }, working && styles.actionDisabled]}>{action === "complete" ? <ActivityIndicator color={colors.textInverse} size="small" /> : <Text style={[styles.completeActionText, { color: colors.textInverse }]}>Done</Text>}</Pressable>
  </Animated.View>;
}
function MoneyPulse({ finance, onViewMoney, onReviewMoney }: { finance: FinanceSummary | null; onViewMoney: () => void; onReviewMoney: () => void }) { const { colors } = useTheme(); if (!finance) return null; const total = finance.month.totalsByCurrency[0]; const available = finance.allocation?.byCurrency[0]?.freeToUse ?? finance.profile?.availableBalance; return <View style={[styles.money, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={styles.sectionHeader}><Text style={[styles.sectionTitle, { color: colors.text }]}>Money</Text><Pressable accessibilityLabel="View money" onPress={onViewMoney}><Text style={[styles.link, { color: colors.primary }]}>Open</Text></Pressable></View><View style={styles.metrics}>{available !== undefined ? <Metric label="Available" value={available.toLocaleString()} /> : null}{total ? <Metric label="Spent" value={total.expenses.toLocaleString()} /> : null}</View><Pressable accessibilityLabel="Review money with Coach" onPress={onReviewMoney} style={({ pressed }) => [styles.moneyAction, { backgroundColor: pressed ? colors.surfacePressed : colors.primarySoft }]}><Text style={[styles.moneyActionText, { color: colors.primary }]}>Review with Coach</Text></Pressable></View>; }
function Metric({ label, value }: { label: string; value: string }) { const { colors } = useTheme(); return <View style={[styles.metric, { backgroundColor: colors.surfaceMuted }]}><Text style={[styles.metricLabel, { color: colors.textMuted }]}>{label}</Text><Text style={[styles.metricValue, { color: colors.text }]}>{value}</Text></View>; }
function UpcomingPayment({ payment, onOpenMoney }: { payment: DashboardReminder | null; onOpenMoney: () => void }) { const { colors } = useTheme(); if (!payment) return null; const amount = payment.amount === null ? null : `${payment.currency ?? ""} ${Number(payment.amount).toLocaleString()}`.trim(); return <Pressable accessibilityLabel={`Open payment ${payment.title} in Money`} onPress={onOpenMoney} style={({ pressed }) => [styles.payment, { backgroundColor: pressed ? colors.surfacePressed : colors.surface, borderColor: colors.border }]}><View><Text style={[styles.paymentLabel, { color: colors.textMuted }]}>Upcoming payment</Text><Text numberOfLines={1} style={[styles.paymentTitle, { color: colors.text }]}>{payment.title}</Text></View><View style={styles.paymentValue}><Text style={[styles.paymentAmount, { color: colors.text }]}>{amount ?? "Payment"}</Text><Text style={[styles.paymentDate, { color: colors.primary }]}>{new Date(payment.effectiveFor).toLocaleDateString("en-MY", { day: "numeric", month: "short" })}</Text></View></Pressable>; }
function RoutineProgressSection({ weekly, monthly }: { weekly: RoutineProgress[]; monthly: RoutineProgress[] }) { const { colors } = useTheme(); const items = monthly.length > 0 ? monthly : weekly; const period = monthly.length > 0 ? "This month" : "This week"; if (items.length === 0) return null; return <View style={[styles.routines, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.sectionTitle, { color: colors.text }]}>Routines</Text><Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>{period}</Text>{items.slice(0, 3).map((routine) => <RoutineGrid key={routine.planId} routine={routine} />)}</View>; }
function RoutineGrid({ routine }: { routine: RoutineProgress }) {
  const { colors } = useTheme();
  const ratio = routine.scheduled === 0 ? 0 : Math.min(1, routine.completed / routine.scheduled);
  const cells = Math.min(28, Math.max(4, routine.scheduled));
  const completedCells = Math.round(cells * ratio);
  return <View style={styles.routineRow}><View style={styles.routineCopy}><Text numberOfLines={1} style={[styles.routineTitle, { color: colors.text }]}>{routine.title}</Text><Text style={[styles.routineValue, { color: colors.primary }]}>{routine.completed}/{routine.scheduled}</Text></View><View accessibilityLabel={`${routine.title}: ${routine.completed} of ${routine.scheduled} completed`} style={styles.routineGrid}>{Array.from({ length: cells }, (_, index) => <View key={index} style={[styles.routineCell, { backgroundColor: index < completedCells ? colors.primary : colors.surfaceMuted, opacity: index < completedCells ? 0.26 + (index / Math.max(1, completedCells - 1)) * 0.74 : 1 }]} />)}</View></View>;
}
function Goals({ goals }: { goals: DashboardData["savingsGoals"] }) { const { colors } = useTheme(); if (goals.length === 0) return null; return <View style={styles.goals}>{goals.slice(0, 2).map((goal) => <View key={goal.id} style={[styles.goal, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={styles.goalHeader}><Text numberOfLines={1} style={[styles.goalTitle, { color: colors.text }]}>{goal.title}</Text><Text style={[styles.goalPercent, { color: colors.primary }]}>{goal.progressPercent}%</Text></View><GoalTrajectory percent={goal.progressPercent} color={goal.status === "completed" ? colors.success : goal.status === "archived" ? colors.textMuted : goal.monthlyContribution ? colors.primary : colors.warning} mutedColor={colors.surfaceMuted} /><Text style={[styles.goalMeta, { color: colors.textMuted }]}>{goal.savedAmount.toLocaleString()} of {goal.targetAmount.toLocaleString()} saved</Text></View>)}</View>; }
function GoalTrajectory({ percent, color, mutedColor }: { percent: number; color: string; mutedColor: string }) { const filled = Math.max(0, Math.min(12, Math.round(percent / 100 * 12))); return <View accessibilityLabel={`${Math.round(percent)} percent of savings goal saved`} style={styles.goalTrajectory}>{Array.from({ length: 12 }, (_, index) => <View key={index} style={[styles.goalMilestone, { backgroundColor: index < filled ? color : mutedColor, opacity: index < filled ? (filled <= 1 ? 1 : 0.48 + (index / (filled - 1)) * 0.52) : 1 }]} />)}</View>; }
function EmptyChecklist({ onViewSchedule }: { onViewSchedule: () => void }) { const { colors } = useTheme(); return <View style={styles.empty}><Text style={[styles.emptyTitle, { color: colors.text }]}>Nothing scheduled</Text><Pressable onPress={onViewSchedule} style={[styles.emptyAction, { backgroundColor: colors.primarySoft }]}><Text style={[styles.emptyActionText, { color: colors.primary }]}>Open plan</Text></Pressable></View>; }
function EndOfDayReview({ review, onReview }: { review: DashboardData["endOfDayReview"]; onReview: () => void }) { const { colors } = useTheme(); if (!review) return null; return <Pressable accessibilityLabel="Open Coach for an end-of-day review" onPress={onReview} style={({ pressed }) => [styles.dayReview, { backgroundColor: pressed ? colors.surfacePressed : colors.primarySoft }]}><View><Text style={[styles.paymentLabel, { color: colors.primary }]}>Day review</Text><Text style={[styles.dayReviewText, { color: colors.text }]}>{review.completed} done · {review.unfinished} remaining</Text></View><Text style={[styles.reviewAction, { color: colors.primary }]}>Review</Text></Pressable>; }

const styles = StyleSheet.create({
  content: { alignSelf: "center", flexGrow: 1, gap: spacing[4], maxWidth: 760, padding: spacing[4], paddingBottom: spacing[8], width: "100%" }, hero: { gap: spacing[1], paddingTop: spacing[2] }, greeting: { fontSize: 28, fontWeight: "600" }, date: { fontSize: 15, lineHeight: 22 },
  coachBrief: { alignItems: "center", borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, flexDirection: "row", gap: spacing[3], padding: spacing[4] }, coachCopy: { flex: 1, gap: 4 }, coachKicker: { fontSize: 12, fontWeight: "500" }, coachMessage: { fontSize: 15, fontWeight: "500", lineHeight: 21 }, coachAction: { alignItems: "center", borderRadius: radius.sm, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing[3] }, coachActionText: { fontSize: 13, fontWeight: "600", textAlign: "center" },
  checklist: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing[4] }, sectionHeader: { alignItems: "flex-start", flexDirection: "row", gap: spacing[2], justifyContent: "space-between", marginBottom: spacing[2] }, sectionTitle: { fontSize: 20, fontWeight: "600" }, sectionSubtitle: { fontSize: 14, lineHeight: 20, marginTop: 2 }, textAction: { borderRadius: radius.sm, minHeight: 36, justifyContent: "center", paddingHorizontal: spacing[3] }, textActionLabel: { fontSize: 13, fontWeight: "600" },
  attention: { borderLeftWidth: 3, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: spacing[4] }, attentionHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: spacing[2] }, attentionTitle: { fontSize: 16, fontWeight: "600" }, attentionCount: { fontSize: 13, fontWeight: "500" }, attentionRow: { alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", gap: spacing[2], overflow: "hidden", paddingTop: spacing[2] }, attentionTask: { flex: 1, fontSize: 14, fontWeight: "500" }, outlineAction: { alignItems: "center", borderRadius: radius.sm, justifyContent: "center", minHeight: 44, minWidth: 88, paddingHorizontal: spacing[1] }, outlineActionText: { fontSize: 12, fontWeight: "500" }, completeAction: { alignItems: "center", borderRadius: radius.sm, justifyContent: "center", minHeight: 44, minWidth: 56, paddingHorizontal: spacing[3] }, completeActionText: { fontSize: 12, fontWeight: "600" }, actionDisabled: { opacity: .68 },
  money: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, gap: spacing[3], padding: spacing[4] }, link: { fontSize: 13, fontWeight: "600", paddingVertical: spacing[1] }, metrics: { flexDirection: "row", gap: spacing[2] }, metric: { borderRadius: radius.md, flex: 1, gap: 4, padding: spacing[3] }, metricLabel: { fontSize: 12, fontWeight: "500" }, metricValue: { fontSize: 20, fontWeight: "600" }, moneyAction: { alignItems: "center", borderRadius: radius.sm, justifyContent: "center", minHeight: 48 }, moneyActionText: { fontSize: 14, fontWeight: "600" },
  payment: { alignItems: "center", borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, flexDirection: "row", justifyContent: "space-between", padding: spacing[4] }, paymentLabel: { fontSize: 12, fontWeight: "500" }, paymentTitle: { fontSize: 16, fontWeight: "600", marginTop: 4, maxWidth: 190 }, paymentValue: { alignItems: "flex-end", gap: 3 }, paymentAmount: { fontSize: 15, fontWeight: "600" }, paymentDate: { fontSize: 13, fontWeight: "500" },
  routines: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, gap: spacing[3], padding: spacing[4] }, routineRow: { alignItems: "center", flexDirection: "row", gap: spacing[3], justifyContent: "space-between" }, routineCopy: { flex: 1, gap: 4 }, routineTitle: { fontSize: 15, fontWeight: "500" }, routineValue: { fontSize: 13, fontWeight: "600" }, routineGrid: { flexDirection: "row", flexWrap: "wrap", gap: 4, justifyContent: "flex-end", width: 94 }, routineCell: { borderRadius: 3, height: 10, width: 10 },
  goals: { gap: spacing[2] }, goal: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, gap: spacing[2], padding: spacing[4] }, goalHeader: { alignItems: "center", flexDirection: "row", gap: spacing[2], justifyContent: "space-between" }, goalTitle: { flex: 1, fontSize: 16, fontWeight: "600" }, goalPercent: { fontSize: 14, fontWeight: "600" }, goalTrajectory: { flexDirection: "row", gap: 4 }, goalMilestone: { borderRadius: 3, flex: 1, height: 8 }, goalMeta: { fontSize: 13 },
  empty: { alignItems: "flex-start", gap: spacing[1], paddingVertical: spacing[4] }, emptyTitle: { fontSize: 16, fontWeight: "600" }, emptyAction: { borderRadius: radius.sm, marginTop: spacing[2], minHeight: 44, justifyContent: "center", paddingHorizontal: spacing[3] }, emptyActionText: { fontSize: 14, fontWeight: "600" }, error: { borderRadius: radius.md, fontSize: 14, lineHeight: 20, padding: spacing[3] },
  dayReview: { alignItems: "center", borderRadius: radius.lg, flexDirection: "row", justifyContent: "space-between", padding: spacing[4] }, dayReviewText: { fontSize: 16, fontWeight: "600", marginTop: 4 }, reviewAction: { fontSize: 14, fontWeight: "600" },
});
