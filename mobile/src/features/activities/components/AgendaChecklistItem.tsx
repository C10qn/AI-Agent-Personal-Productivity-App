import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

import type { DashboardReminder } from "../../../lib/agentApi";
import { formatTime } from "../../../utils/date";
import { useTheme } from "../../../theme/ThemeProvider";

type Props = {
  reminder: DashboardReminder;
  completing: boolean;
  onComplete: (reminder: DashboardReminder) => void;
};

/** A native, single-progress checklist row for the dashboard agenda. */
export function AgendaChecklistItem({ reminder, completing, onComplete }: Props) {
  const { colors } = useTheme();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(progress, {
      toValue: completing ? 1 : 0,
      friction: 18,
      tension: 210,
      useNativeDriver: false,
    }).start();
  }, [completing, progress]);

  const fillScale = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const tickOpacity = progress.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0, 1] });
  const titleOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] });
  const ruleScale = progress.interpolate({ inputRange: [0, 0.12, 0.84, 1], outputRange: [0, 0, 1, 1] });
  const readOnly = reminder.readOnly || reminder.source === "device_calendar";
  const dateOnlyPayment = reminder.allDay && reminder.planType === "payment";

  return <View style={[styles.row, reminder.allDay && !dateOnlyPayment && { backgroundColor: colors.primarySoft }, { borderBottomColor: colors.border }]}>
    <Text style={[styles.time, { color: reminder.allDay && !dateOnlyPayment ? colors.primary : colors.textMuted }]}>{dateOnlyPayment ? "Due" : reminder.allDay ? "All day" : formatTime(reminder.effectiveFor)}</Text>
    <View style={styles.titleArea}>
      <Animated.Text numberOfLines={1} style={[styles.title, { color: colors.text, opacity: titleOpacity }]}>{reminder.title}</Animated.Text>
      <Animated.View pointerEvents="none" style={[styles.strike, { backgroundColor: colors.textMuted, transform: [{ scaleX: ruleScale }] }]} />
    </View>
    {readOnly ? <View accessibilityLabel={`${reminder.title}, imported calendar event`} style={[styles.readOnlyBadge, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}><Text style={[styles.readOnlyText, { color: colors.textMuted }]}>Calendar</Text></View> : <Pressable accessibilityHint="Marks this task as complete" accessibilityLabel={`Complete ${reminder.title}`} accessibilityRole="checkbox" accessibilityState={{ checked: completing, disabled: completing }} disabled={completing} onPress={() => onComplete(reminder)} style={({ pressed }) => [styles.control, { backgroundColor: pressed ? colors.surfacePressed : "transparent", borderColor: colors.textMuted }]}>
      <Animated.View style={[styles.fill, { backgroundColor: colors.primary, transform: [{ scale: fillScale }] }]} />
      <Animated.Text style={[styles.tick, { opacity: tickOpacity }]}>✓</Animated.Text>
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  row: { alignItems: "center", borderBottomWidth: 1, borderRadius: 12, flexDirection: "row", gap: 12, minHeight: 64, paddingHorizontal: 8, paddingVertical: 8 },
  time: { fontSize: 13, fontWeight: "600", width: 68 },
  titleArea: { flex: 1, justifyContent: "center" },
  title: { fontSize: 16, fontWeight: "500" },
  strike: { borderRadius: 1, height: 1.5, left: 0, position: "absolute", right: 0, transformOrigin: "left", top: "50%" },
  control: { alignItems: "center", borderRadius: 18, borderWidth: 2, height: 44, justifyContent: "center", overflow: "hidden", width: 44 },
  fill: { borderRadius: 16, bottom: 4, left: 4, position: "absolute", right: 4, top: 4 },
  tick: { fontSize: 17, fontWeight: "600" },
  readOnlyBadge: { alignItems: "center", borderRadius: 14, borderWidth: 1, justifyContent: "center", minHeight: 32, paddingHorizontal: 10 },
  readOnlyText: { fontSize: 12, fontWeight: "500" },
});
