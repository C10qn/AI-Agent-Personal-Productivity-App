import { createElement, type ChangeEvent } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/tokens";

type DateTimeFieldProps = {
  label: string;
  mode: "date" | "time";
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

/** Uses the browser's accessible native controls in the Expo web companion. */
export function DateTimeField({ label, mode, value, disabled = false, onChange }: DateTimeFieldProps) {
  const { colors } = useTheme();
  return <View style={styles.container}>
    <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
    {createElement("input", {
      "aria-label": label,
      disabled,
      onChange: (event: ChangeEvent<HTMLInputElement>) => onChange(event.currentTarget.value),
      style: {
        background: colors.surfaceMuted,
        border: `1px solid ${colors.border}`,
        borderRadius: radius.sm,
        boxSizing: "border-box",
        color: colors.text,
        fontSize: 15,
        display: "block",
        height: "56px",
        minHeight: "56px",
        padding: `0 ${spacing[3]}px`,
        width: "100%",
      },
      type: mode,
      value,
    })}
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: spacing[1] },
  label: { fontSize: 12, fontWeight: "500" },
});
