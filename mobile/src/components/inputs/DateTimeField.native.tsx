import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/tokens";

type DateTimeFieldProps = {
  label: string;
  mode: "date" | "time";
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

function toPickerDate(value: string, mode: DateTimeFieldProps["mode"]) {
  if (!value) return new Date();
  return mode === "date" ? new Date(`${value}T12:00:00`) : new Date(`2000-01-01T${value}:00`);
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function toFieldValue(date: Date, mode: DateTimeFieldProps["mode"]) {
  return mode === "date"
    ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    : `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Native date/time selector. The date and time fields remain intentionally separate. */
export function DateTimeField({ label, mode, value, disabled = false, onChange }: DateTimeFieldProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  return <View style={styles.container}>
    <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
    <Pressable accessibilityLabel={label} disabled={disabled} onPress={() => setOpen(true)} style={[styles.field, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }, disabled && styles.disabled]}>
      <Text style={[styles.value, { color: colors.text }, !value && { color: colors.textMuted }]}>{value || `Select ${mode}`}</Text>
    </Pressable>
    {open && <>
      <DateTimePicker
        display={Platform.OS === "ios" ? "spinner" : "default"}
        mode={mode}
        value={toPickerDate(value, mode)}
        onChange={(_event, selected) => {
          if (Platform.OS !== "ios") setOpen(false);
          if (selected) onChange(toFieldValue(selected, mode));
        }}
      />
      {Platform.OS === "ios" && <Pressable onPress={() => setOpen(false)} style={styles.done}><Text style={[styles.doneText, { color: colors.primary }]}>Done</Text></Pressable>}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: spacing[1] },
  label: { fontSize: 12, fontWeight: "500" },
  field: { borderRadius: radius.sm, borderWidth: 1, justifyContent: "center", minHeight: 56, paddingHorizontal: spacing[3] },
  value: { fontSize: 15 },
  disabled: { opacity: 0.55 },
  done: { alignSelf: "flex-end", paddingHorizontal: 8, paddingVertical: 5 },
  doneText: { fontWeight: "600" },
});
