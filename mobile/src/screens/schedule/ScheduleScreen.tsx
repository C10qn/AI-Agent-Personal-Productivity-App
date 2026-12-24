import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import type { DashboardReminder, RecurringPlan } from "../../lib/agentApi";
import { useTheme } from "../../theme/ThemeProvider";
import { animateLayoutChange } from "../../theme/motion";
import { radius, spacing } from "../../theme/tokens";
import { useReduceMotion } from "../../theme/useReduceMotion";
import { formatTime, sameLocalDay, startOfWeek } from "../../utils/date";

type Filter = "all" | "task" | "event" | "payment" | "recurring";

type ScheduleScreenProps = {
  selectedDate: Date;
  items: DashboardReminder[];
  agendaItems: DashboardReminder[];
  recurringPlans: RecurringPlan[];
  error: string | null;
  expandedId: string | null;
  onSelectDate: (date: Date) => void;
  onToggleItem: (id: string) => void;
  onCreate: () => void;
  onEdit: (item: DashboardReminder) => void;
  onDelete: (item: DashboardReminder) => Promise<boolean>;
  onMarkPaymentPaid: (item: DashboardReminder) => Promise<boolean>;
  onManageRoutines: () => void;
};

/** Day-by-day agenda that makes the source of each item explicit. */
export function ScheduleScreen({ selectedDate, items, agendaItems, recurringPlans, error, expandedId, onSelectDate, onToggleItem, onCreate, onEdit, onDelete, onMarkPaymentPaid, onManageRoutines }: ScheduleScreenProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const { colors } = useTheme();
  const week = Array.from({ length: 7 }, (_, index) => { const day = startOfWeek(selectedDate); day.setDate(day.getDate() + index); return day; });
  const planById = useMemo(() => new Map(recurringPlans.map((plan) => [plan.id, plan])), [recurringPlans]);
  const shiftWeek = (amount: number) => { const next = new Date(selectedDate); next.setDate(next.getDate() + amount); onSelectDate(next); };
  const visibleItems = items.filter((item) => matchesFilter(item, filter));
  const scheduledItems = visibleItems.filter((item) => item.status !== "completed" && item.status !== "paid");
  const completedItems = visibleItems.filter((item) => item.status === "completed" || item.status === "paid");
  const activePlans = recurringPlans.filter((plan) => plan.status === "active");

  return <ScrollView style={[styles.scroll, { backgroundColor: colors.background }]} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <View style={styles.topRow}><Text accessibilityRole="header" style={[styles.dayTitle, { color: colors.text }]}>{selectedDate.toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long" })}</Text><Pressable accessibilityLabel="Add to plan" accessibilityRole="button" onPress={onCreate} style={({ pressed }) => [styles.add, { backgroundColor: pressed ? colors.primaryPressed : colors.primary }]}><Text style={[styles.addText, { color: colors.textInverse }]}>Add</Text></Pressable></View>

    <View style={styles.month}><Pressable accessibilityLabel="Previous week" hitSlop={8} onPress={() => shiftWeek(-7)}><Text style={[styles.arrow, { color: colors.primary }]}>‹</Text></Pressable><Text style={[styles.monthTitle, { color: colors.text }]}>{selectedDate.toLocaleDateString("en-MY", { month: "long", year: "numeric" })}</Text><Pressable accessibilityLabel="Next week" hitSlop={8} onPress={() => shiftWeek(7)}><Text style={[styles.arrow, { color: colors.primary }]}>›</Text></Pressable></View>
    <View style={[styles.week, { backgroundColor: colors.surface, borderColor: colors.border }]}>{week.map((day) => {
      const dayItems = agendaItems.filter((item) => sameLocalDay(new Date(item.effectiveFor), day));
      const hasRecurring = dayItems.some((item) => item.source === "recurring");
      const hasOneTime = dayItems.some((item) => item.source === "single");
      const selected = sameLocalDay(day, selectedDate);
      return <Pressable accessibilityLabel={day.toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long" })} key={day.toISOString()} onPress={() => onSelectDate(day)} style={styles.day}><Text style={[styles.weekday, { color: colors.textMuted }]}>{day.toLocaleDateString("en-MY", { weekday: "short" })}</Text><View style={[styles.dayNumber, selected && { backgroundColor: colors.primary }]}><Text style={[styles.dayNumberText, { color: selected ? colors.textInverse : colors.text }]}>{day.getDate()}</Text></View><View style={styles.dayMarkers}>{hasRecurring ? <View style={[styles.marker, { backgroundColor: colors.success }]} /> : null}{hasOneTime ? <View style={[styles.marker, { backgroundColor: colors.primary }]} /> : null}</View></Pressable>;
    })}</View>

    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}><FilterChip active={filter === "all"} label="All" onPress={() => setFilter("all")} /><FilterChip active={filter === "task"} label="Tasks" onPress={() => setFilter("task")} /><FilterChip active={filter === "event"} label="Events" onPress={() => setFilter("event")} /><FilterChip active={filter === "payment"} label="Payments" onPress={() => setFilter("payment")} /><FilterChip active={filter === "recurring"} label="Routines" onPress={() => setFilter("recurring")} /></ScrollView>
    {!sameLocalDay(selectedDate, new Date()) ? <Pressable accessibilityLabel="Show today" onPress={() => onSelectDate(new Date())} style={({ pressed }) => [styles.todayButton, pressed && { backgroundColor: colors.surfacePressed }]}><Text style={[styles.todayText, { color: colors.primary }]}>Return to today</Text></Pressable> : null}

    {error ? <Text style={[styles.error, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{error}</Text> : null}
    {!error && visibleItems.length === 0 ? <EmptyAgenda onCreate={onCreate} /> : <AgendaGroups items={scheduledItems} completedItems={completedItems} expandedId={expandedId} planById={planById} onToggle={onToggleItem} onEdit={onEdit} onDelete={onDelete} onMarkPaymentPaid={onMarkPaymentPaid} />}

    {activePlans.length > 0 ? <View style={[styles.routinesCard, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={styles.routinesHeading}><Text style={[styles.sectionTitle, { color: colors.text }]}>Routines</Text><Pressable accessibilityLabel="Manage routines" onPress={onManageRoutines}><Text style={[styles.manageLink, { color: colors.primary }]}>Manage</Text></Pressable></View>{activePlans.slice(0, 3).map((plan) => <View key={plan.id} style={[styles.routineRow, { borderTopColor: colors.border }]}><View style={styles.routineCopy}><Text style={[styles.routineTitle, { color: colors.text }]}>{plan.title}</Text><Text style={[styles.routineMeta, { color: colors.textMuted }]}>{capitalize(plan.frequency)}</Text></View></View>)}</View> : null}
  </ScrollView>;
}

function AgendaGroups({ items, completedItems, expandedId, planById, onToggle, onEdit, onDelete, onMarkPaymentPaid }: { items: DashboardReminder[]; completedItems: DashboardReminder[]; expandedId: string | null; planById: Map<string, RecurringPlan>; onToggle: (id: string) => void; onEdit: (item: DashboardReminder) => void; onDelete: (item: DashboardReminder) => Promise<boolean>; onMarkPaymentPaid: (item: DashboardReminder) => Promise<boolean> }) {
  const { colors } = useTheme();
  const allDay = items.filter((item) => item.allDay);
  const timed = items.filter((item) => !item.allDay);
  return <View style={styles.agenda}>{allDay.length > 0 ? <Text style={[styles.groupHeading, { color: colors.textMuted }]}>All day</Text> : null}{allDay.map((item) => <ScheduleItem key={`${item.source}-${item.id}`} item={item} plan={item.planId ? planById.get(item.planId) : undefined} expanded={expandedId === `${item.source}-${item.id}`} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} onMarkPaymentPaid={onMarkPaymentPaid} />)}{timed.map((item) => <ScheduleItem key={`${item.source}-${item.id}`} item={item} plan={item.planId ? planById.get(item.planId) : undefined} expanded={expandedId === `${item.source}-${item.id}`} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} onMarkPaymentPaid={onMarkPaymentPaid} />)}{completedItems.length > 0 ? <Text style={[styles.groupHeading, { color: colors.textMuted }]}>Completed and paid</Text> : null}{completedItems.map((item) => <ScheduleItem key={`${item.source}-${item.id}`} item={item} plan={item.planId ? planById.get(item.planId) : undefined} expanded={expandedId === `${item.source}-${item.id}`} onToggle={onToggle} onEdit={onEdit} onDelete={onDelete} onMarkPaymentPaid={onMarkPaymentPaid} />)}</View>;
}

function ScheduleItem({ item, plan, expanded, onToggle, onEdit, onDelete, onMarkPaymentPaid }: { item: DashboardReminder; plan?: RecurringPlan; expanded: boolean; onToggle: (id: string) => void; onEdit: (item: DashboardReminder) => void; onDelete: (item: DashboardReminder) => Promise<boolean>; onMarkPaymentPaid: (item: DashboardReminder) => Promise<boolean> }) {
  const { colors } = useTheme();
  const id = `${item.source}-${item.id}`;
  const completed = item.status === "completed" || item.status === "paid";
  const payment = item.planType === "payment";
  const importedFromDeviceCalendar = item.source === "device_calendar";
  const sourceLabel = itemLabel(item, plan);
  const visibleLabel = item.allDay && !payment && !importedFromDeviceCalendar ? "All day" : sourceLabel;
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [paying, setPaying] = useState(false);
  const reduceMotion = useReduceMotion();
  const toggleItem = () => { animateLayoutChange(reduceMotion); onToggle(id); };
  const showDeleteConfirmation = () => { animateLayoutChange(reduceMotion); setConfirmingDelete(true); };
  const hideDeleteConfirmation = () => { animateLayoutChange(reduceMotion); setConfirmingDelete(false); };
  const deleteItem = async () => { setDeleting(true); const deleted = await onDelete(item); if (!deleted) setDeleting(false); };
  const payItem = async () => { setPaying(true); const succeeded = await onMarkPaymentPaid(item); if (!succeeded) setPaying(false); };
  return <Pressable accessibilityLabel={`${item.title}, ${item.allDay ? "All day, " : ""}${sourceLabel}`} accessibilityState={{ expanded }} onPress={toggleItem} style={styles.item}>{item.allDay ? <View style={styles.allDaySpacer} /> : <Text style={[styles.time, { color: colors.textMuted }]}>{formatTime(item.effectiveFor)}</Text>}<View style={[styles.card, { backgroundColor: completed ? colors.surfaceMuted : item.allDay && !payment ? colors.primarySoft : colors.surface, borderColor: colors.border }, completed && styles.completedCard]}><Text style={[styles.itemLabel, { color: item.allDay && !payment ? colors.primary : item.source === "recurring" ? colors.success : colors.primary }]}>{visibleLabel}</Text><Text style={[styles.itemTitle, { color: completed ? colors.textMuted : colors.text }]}>{item.title}</Text>{expanded ? <View style={[styles.expanded, { borderTopColor: colors.border }]}><Text style={[styles.detail, { color: colors.textMuted }]}>{importedFromDeviceCalendar ? "Managed in your device calendar" : payment && item.amount ? `${item.currency} ${item.amount}` : item.source === "recurring" ? "Routine" : "Scheduled"}</Text>{!completed && !importedFromDeviceCalendar ? <>{confirmingDelete ? <View style={[styles.deleteConfirmation, { backgroundColor: colors.warningSoft, borderColor: colors.warning }]}><Text style={[styles.deletePrompt, { color: colors.warning }]}>{item.source === "recurring" ? "Cancel this occurrence only?" : "Delete this item?"}</Text><View style={styles.actions}><Action label="Keep" onPress={hideDeleteConfirmation} /><Action destructive disabled={deleting} label={deleting ? "Deleting…" : "Delete"} onPress={() => void deleteItem()} /></View></View> : <View style={styles.actions}>{payment ? <Action positive disabled={paying} label={paying ? "Recording…" : "Mark paid"} onPress={() => void payItem()} /> : null}<Action label="Edit" onPress={() => onEdit(item)} /><Action destructive label="Delete" onPress={showDeleteConfirmation} /></View>}</> : null}</View> : null}</View></Pressable>;
}

function Action({ label, onPress, disabled, destructive, positive }: { label: string; onPress: () => void; disabled?: boolean; destructive?: boolean; positive?: boolean }) { const { colors } = useTheme(); const textColor = destructive ? colors.danger : positive ? colors.success : colors.primary; return <Pressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.action, { backgroundColor: pressed ? colors.surfacePressed : colors.surfaceMuted }, disabled && styles.disabled]}><Text style={[styles.actionText, { color: textColor }]}>{label}</Text></Pressable>; }
function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) { const { colors } = useTheme(); return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={({ pressed }) => [styles.filter, { backgroundColor: active ? colors.primarySoft : pressed ? colors.surfacePressed : colors.surfaceMuted, borderColor: active ? colors.primary : "transparent" }]}><Text style={[styles.filterText, { color: active ? colors.primary : colors.textMuted }]}>{label}</Text></Pressable>; }
function EmptyAgenda({ onCreate }: { onCreate: () => void }) { const { colors } = useTheme(); return <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.emptyTitle, { color: colors.text }]}>Nothing planned</Text><Pressable onPress={onCreate} style={[styles.emptyAction, { backgroundColor: colors.primarySoft }]}><Text style={[styles.emptyActionText, { color: colors.primary }]}>Add</Text></Pressable></View>; }

function matchesFilter(item: DashboardReminder, filter: Filter) { if (filter === "all") return true; if (filter === "recurring") return item.source === "recurring"; if (filter === "payment") return item.planType === "payment"; if (filter === "event") return item.planType === "appointment"; return item.planType === "task" || item.planType === "agent_task"; }
function itemLabel(item: DashboardReminder, plan?: RecurringPlan) { if (item.source === "device_calendar") return "Device calendar · Read only"; if (item.source === "recurring") return `Repeats · ${capitalize(plan?.frequency ?? "scheduled")}${item.planType === "payment" ? " payment" : ""}`; if (item.planType === "payment") return "One-time · Payment"; if (item.planType === "appointment") return "One-time · Event"; if (item.planType === "task" || item.planType === "agent_task") return "One-time · Task"; return "One-time plan"; }
function capitalize(value: string) { return value.slice(0, 1).toUpperCase() + value.slice(1); }

const styles = StyleSheet.create({
  scroll: { flex: 1 }, content: { alignSelf: "center", gap: spacing[3], maxWidth: 760, padding: spacing[4], paddingBottom: spacing[8], width: "100%" }, topRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, dayTitle: { flex: 1, fontSize: 23, fontWeight: "600", marginRight: spacing[3] }, add: { alignItems: "center", borderRadius: radius.sm, justifyContent: "center", minHeight: 48, paddingHorizontal: spacing[4] }, addText: { fontSize: 14, fontWeight: "600" }, month: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginTop: spacing[1] }, arrow: { fontSize: 30, paddingHorizontal: spacing[2] }, monthTitle: { fontSize: 18, fontWeight: "600" }, week: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: spacing[2], paddingVertical: spacing[3] }, day: { alignItems: "center", gap: 4, minHeight: 52, minWidth: 38 }, weekday: { fontSize: 11, fontWeight: "500" }, dayNumber: { alignItems: "center", borderRadius: radius.sm, height: 32, justifyContent: "center", width: 32 }, dayNumberText: { fontWeight: "600" }, dayMarkers: { flexDirection: "row", gap: 3, height: 5 }, marker: { borderRadius: 3, height: 5, width: 5 }, filterRow: { flexDirection: "row", gap: spacing[2], paddingRight: spacing[4] }, filter: { borderRadius: radius.sm, borderWidth: 1, minHeight: 44, justifyContent: "center", paddingHorizontal: spacing[3] }, filterText: { fontSize: 13, fontWeight: "500" }, todayButton: { alignSelf: "flex-start", borderRadius: radius.sm, minHeight: 36, justifyContent: "center", paddingHorizontal: spacing[2] }, todayText: { fontSize: 13, fontWeight: "500" }, error: { borderRadius: radius.md, padding: spacing[3] }, agenda: { gap: spacing[2] }, groupHeading: { fontSize: 13, fontWeight: "500", marginTop: spacing[2] }, item: { flexDirection: "row", gap: spacing[3] }, allDaySpacer: { width: 64 }, time: { fontSize: 13, paddingTop: spacing[4], textAlign: "right", width: 64 }, card: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, flex: 1, marginBottom: spacing[1], padding: spacing[3] }, completedCard: { opacity: .72 }, itemLabel: { fontSize: 12, fontWeight: "500" }, itemTitle: { fontSize: 16, fontWeight: "600", marginTop: 4 }, expanded: { borderTopWidth: StyleSheet.hairlineWidth, gap: spacing[3], marginTop: spacing[3], paddingTop: spacing[3] }, detail: { fontSize: 14 }, deleteConfirmation: { borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth, gap: spacing[2], padding: spacing[3] }, deletePrompt: { fontSize: 13, fontWeight: "500" }, actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] }, action: { borderRadius: radius.sm, minHeight: 40, justifyContent: "center", paddingHorizontal: spacing[3] }, actionText: { fontSize: 13, fontWeight: "600" }, routinesCard: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, gap: spacing[2], marginTop: spacing[2], padding: spacing[4] }, routinesHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, sectionTitle: { fontSize: 19, fontWeight: "600" }, manageLink: { fontSize: 14, fontWeight: "600", padding: spacing[1] }, routineRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing[2] }, routineCopy: { gap: 2 }, routineTitle: { fontSize: 15, fontWeight: "500" }, routineMeta: { fontSize: 13, fontWeight: "500" }, empty: { alignItems: "flex-start", borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, gap: spacing[2], padding: spacing[4] }, emptyTitle: { fontSize: 17, fontWeight: "600" }, emptyAction: { borderRadius: radius.sm, marginTop: spacing[1], minHeight: 44, justifyContent: "center", paddingHorizontal: spacing[3] }, emptyActionText: { fontSize: 14, fontWeight: "600" }, disabled: { opacity: .5 },
});
