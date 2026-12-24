import { useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ModalBackdrop } from "../../../components/feedback/ModalBackdrop";
import { DateTimeField } from "../../../components/inputs/DateTimeField";
import { FloatingLabelInput } from "../../../components/inputs/FloatingLabelInput";
import type { ScheduleAvailability } from "../../../lib/agentApi";
import { useTheme } from "../../../theme/ThemeProvider";
import { animateLayoutChange } from "../../../theme/motion";
import { radius, spacing } from "../../../theme/tokens";
import { useReduceMotion } from "../../../theme/useReduceMotion";

export type ActivityRepeat = "none" | "daily" | "weekly" | "monthly" | "yearly";
type PlanType = "activity" | "payment" | "agent_task";
export type ActivityFieldErrors = Partial<Record<"title" | "amount" | "timing", string>>;
type Props = { visible: boolean; heading: string; title: string; date: string; time: string; endDate: string; endTime: string; durationMinutes: number; allDay: boolean; availability: ScheduleAvailability | null; notes: string; repeat: ActivityRepeat; planType: PlanType; amount: string; currency: string; allowNoRepeat: boolean; showRepeat: boolean; saving: boolean; error: string | null; errors: ActivityFieldErrors; onClose: () => void; onTitleChange: (v: string) => void; onDateChange: (v: string) => void; onTimeChange: (v: string) => void; onAllDayChange: (value: boolean) => void; onEndDateChange: (v: string) => void; onEndTimeChange: (v: string) => void; onDurationChange: (value: number) => void; onNotesChange: (v: string) => void; onRepeatChange: (v: ActivityRepeat) => void; onPlanTypeChange: (v: PlanType) => void; onAmountChange: (v: string) => void; onSelectSuggestion: (scheduledAt: string) => void; onKeepConflictingTime: () => void; onSave: () => void };

/** Shared mobile editor: essential fields stay visible while details collapse into scrollable sections. */
export function ActivityEditorModal(props: Props) {
  const { colors } = useTheme();
  const [timingOpen, setTimingOpen] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const repeatOptions = (props.allowNoRepeat ? ["none", "daily", "weekly", "monthly", "yearly"] : ["daily", "weekly", "monthly", "yearly"]) as ActivityRepeat[];
  const recurring = props.showRepeat && props.repeat !== "none";
  const recurringPayment = recurring && props.planType === "payment";

  return <Modal animationType="fade" transparent visible={props.visible} onRequestClose={props.onClose}>
    <ModalBackdrop disabled={props.saving} onDismiss={props.onClose} style={styles.backdrop}>
      <View accessibilityViewIsModal style={[styles.modal, { backgroundColor: colors.surface, borderColor: colors.border }]}> 
        <Text style={[styles.title, { color: colors.text }]}>{props.heading}</Text>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.scroll}>
          {props.error ? <Text accessibilityLiveRegion="assertive" accessibilityRole="alert" style={[styles.errorSummary, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{props.error}</Text> : null}
          <FloatingLabelInput editable={!props.saving} errorText={props.errors.title} label="Title" onChangeText={props.onTitleChange} value={props.title} />

          {props.showRepeat ? <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.text }]}>Repeat</Text>
            <View style={styles.choices}>{repeatOptions.map((option) => <Choice key={option} active={props.repeat === option} disabled={props.saving} label={option === "none" ? "Does not repeat" : option[0].toUpperCase() + option.slice(1)} onPress={() => props.onRepeatChange(option)} />)}</View>
          </View> : null}

          {recurring && props.planType !== "agent_task" ? <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.text }]}>Plan type</Text>
            <View style={styles.choices}>{(["activity", "payment"] as const).map((option) => <Choice key={option} active={props.planType === option} disabled={props.saving} label={option === "payment" ? "Payment" : "Activity"} onPress={() => props.onPlanTypeChange(option)} />)}</View>
            {props.planType === "payment" ? <FloatingLabelInput editable={!props.saving} errorText={props.errors.amount} inputMode="decimal" keyboardType="decimal-pad" label="Amount" onChangeText={props.onAmountChange} value={props.amount} /> : null}
          </View> : null}

          <Section open={timingOpen} title={recurringPayment ? "Due date" : "Timing"} onPress={() => setTimingOpen((value) => !value)}>
            {!recurringPayment ? <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: props.allDay }} aria-checked={props.allDay} disabled={props.saving} onPress={() => props.onAllDayChange(!props.allDay)} style={[styles.allDayToggle, { backgroundColor: props.allDay ? colors.primarySoft : colors.surfaceMuted }]}>
              <View style={[styles.toggleKnob, { borderColor: props.allDay ? colors.primary : colors.textMuted }, props.allDay && { backgroundColor: colors.primary }]} />
              <Text style={[styles.allDayText, { color: props.allDay ? colors.primary : colors.text }]}>All-day</Text>
            </Pressable> : null}
            <DateTimeField label={recurringPayment ? "First due date" : "Start date"} mode="date" value={props.date} disabled={props.saving} onChange={props.onDateChange} />
            {!props.allDay && !recurringPayment ? <DateTimeField label="Start time" mode="time" value={props.time} disabled={props.saving} onChange={props.onTimeChange} /> : null}
            {props.errors.timing ? <Text accessibilityLiveRegion="polite" style={[styles.fieldError, { color: colors.danger }]}>{props.errors.timing}</Text> : null}
            {!props.allDay && !recurringPayment ? <View style={styles.fieldGroup}><Text style={[styles.label, { color: colors.text }]}>Duration</Text><View style={styles.choices}>{[30, 60, 90, 120].map((minutes) => <Choice key={minutes} active={props.durationMinutes === minutes} disabled={props.saving} label={minutes < 60 ? `${minutes} min` : `${minutes / 60} hr`} onPress={() => props.onDurationChange(minutes)} />)}</View></View> : null}
          </Section>

          <Section open={detailsOpen} title="More details" onPress={() => setDetailsOpen((value) => !value)}>
            {recurring ? recurringPayment ? <DateTimeField label="Stop repeating on (optional)" mode="date" value={props.endDate} disabled={props.saving} onChange={props.onEndDateChange} /> : <View style={styles.row}><DateTimeField label="End date (optional)" mode="date" value={props.endDate} disabled={props.saving} onChange={props.onEndDateChange} /><DateTimeField label="End time (optional)" mode="time" value={props.endTime} disabled={props.saving} onChange={props.onEndTimeChange} /></View> : null}
            <FloatingLabelInput editable={!props.saving} label="Notes" multiline optional onChangeText={props.onNotesChange} value={props.notes} />
          </Section>

          {!recurringPayment && props.availability ? <View style={[styles.conflict, { backgroundColor: colors.warningSoft, borderColor: colors.warning }]}><Text style={[styles.conflictTitle, { color: colors.warning }]}>Time conflict</Text><Text style={[styles.conflictText, { color: colors.warning }]}>{props.availability.conflicts.map((item) => item.title).join(", ")} already overlaps this time.</Text>{props.availability.suggestions.map((suggestion) => <Pressable key={suggestion} onPress={() => props.onSelectSuggestion(suggestion)} style={[styles.suggestion, { backgroundColor: colors.surface, borderColor: colors.warning }]}><Text style={[styles.suggestionText, { color: colors.warning }]}>Use {new Date(suggestion).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kuala_Lumpur" })}</Text></Pressable>)}<Pressable onPress={props.onKeepConflictingTime}><Text style={[styles.keepText, { color: colors.warning }]}>Keep this time anyway</Text></Pressable></View> : null}
        </ScrollView>
        <View style={[styles.actions, { borderTopColor: colors.border }]}><Pressable disabled={props.saving} onPress={props.onClose} style={styles.cancel}><Text style={[styles.cancelText, { color: colors.text }]}>Cancel</Text></Pressable><Pressable disabled={props.saving} onPress={props.onSave} style={[styles.save, { backgroundColor: colors.primary }]}><Text style={[styles.saveText, { color: colors.textInverse }]}>{props.saving ? "Saving…" : "Save"}</Text></Pressable></View>
      </View>
    </ModalBackdrop>
  </Modal>;
}

function Choice({ active, disabled, label, onPress }: { active: boolean; disabled: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: active, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.choice, { backgroundColor: active ? colors.primarySoft : pressed ? colors.surfacePressed : colors.surfaceMuted }]}><Text style={[styles.choiceText, { color: active ? colors.primary : colors.text }]}>{label}</Text></Pressable>;
}

function Section({ children, open, title, onPress }: { children: ReactNode; open: boolean; title: string; onPress: () => void }) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const toggle = () => { animateLayoutChange(reduceMotion); onPress(); };
  return <View style={[styles.section, { borderColor: colors.border }]}><Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={toggle} style={({ pressed }) => [styles.sectionHeader, { backgroundColor: pressed ? colors.surfacePressed : colors.surfaceMuted }]}><Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text><Text style={[styles.sectionAction, { color: colors.primary }]}>{open ? "Hide" : "Show"}</Text></Pressable>{open ? <View style={styles.sectionBody}>{children}</View> : null}</View>;
}

const styles = StyleSheet.create({
  backdrop: { alignItems: "center", backgroundColor: "rgba(3, 10, 16, .60)", flex: 1, justifyContent: "center", padding: spacing[4] },
  modal: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, maxHeight: "92%", maxWidth: 520, overflow: "hidden", width: "100%" },
  title: { fontSize: 21, fontWeight: "600", paddingHorizontal: spacing[5], paddingTop: spacing[5] },
  scroll: { flexShrink: 1 },
  form: { gap: spacing[3], padding: spacing[5] },
  fieldGroup: { gap: spacing[2] },
  row: { flexDirection: "row", gap: spacing[2] },
  allDayToggle: { alignItems: "center", alignSelf: "flex-start", borderRadius: radius.sm, flexDirection: "row", gap: spacing[2], minHeight: 44, paddingHorizontal: spacing[3] },
  toggleKnob: { borderRadius: 7, borderWidth: 1.5, height: 14, width: 14 },
  allDayText: { fontSize: 13, fontWeight: "500" },
  label: { fontSize: 14, fontWeight: "500" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] },
  choice: { alignItems: "center", borderRadius: radius.sm, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing[3] },
  choiceText: { fontSize: 12, fontWeight: "500" },
  section: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  sectionHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", minHeight: 48, paddingHorizontal: spacing[4] },
  sectionTitle: { fontSize: 14, fontWeight: "600" },
  sectionAction: { fontSize: 13, fontWeight: "600" },
  sectionBody: { gap: spacing[3], padding: spacing[4] },
  conflict: { borderRadius: radius.sm, borderWidth: 1, gap: spacing[2], padding: spacing[3] },
  conflictTitle: { fontWeight: "600" },
  conflictText: { fontSize: 13 },
  suggestion: { borderRadius: radius.sm, borderWidth: 1, paddingHorizontal: spacing[3], paddingVertical: spacing[2] },
  suggestionText: { fontWeight: "500" },
  keepText: { fontSize: 13, fontWeight: "500", paddingTop: 2 },
  errorSummary: { borderRadius: radius.sm, fontSize: 13, fontWeight: "600", lineHeight: 19, padding: spacing[3] },
  fieldError: { fontSize: 12, lineHeight: 17, marginTop: -4, paddingHorizontal: 2 },
  actions: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", gap: spacing[2], justifyContent: "flex-end", paddingHorizontal: spacing[5], paddingVertical: spacing[3] },
  cancel: { alignItems: "center", borderRadius: radius.sm, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing[4] },
  cancelText: { fontSize: 13, fontWeight: "500" },
  save: { alignItems: "center", borderRadius: radius.sm, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing[5] },
  saveText: { fontWeight: "500" },
});
