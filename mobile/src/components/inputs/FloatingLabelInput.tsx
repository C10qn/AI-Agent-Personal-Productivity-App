import { useState, type ReactNode } from "react";
import { StyleSheet, Text, TextInput, type StyleProp, type TextInputProps, type ViewStyle, View } from "react-native";

import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/tokens";

type Props = TextInputProps & {
  label: string;
  optional?: boolean;
  helperText?: string;
  errorText?: string;
  containerStyle?: StyleProp<ViewStyle>;
  rightAccessory?: ReactNode;
};

/** An outlined input whose label rises to the border while focused or filled. */
export function FloatingLabelInput({ label, optional = false, helperText, errorText, containerStyle, multiline, onBlur, onFocus, rightAccessory, style, value, placeholder, ...inputProps }: Props) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const floating = focused || Boolean(value) || Boolean(placeholder);
  const labelText = `${label}${optional ? " (optional)" : ""}`;

  return <View style={[styles.group, containerStyle]}>
    <View style={[styles.field, { backgroundColor: colors.surfaceMuted, borderColor: errorText ? colors.danger : focused ? colors.primary : colors.border }, multiline && styles.multiline]}>
      <Text style={[styles.label, { color: errorText ? colors.danger : focused ? colors.primary : colors.textMuted }, floating && { backgroundColor: colors.surface }, floating ? styles.labelFloating : styles.labelResting]}>{labelText}</Text>
      <TextInput
        accessibilityLabel={labelText}
        accessibilityState={{ disabled: inputProps.editable === false }}
        aria-invalid={Boolean(errorText)}
        multiline={multiline}
        onBlur={(event) => { setFocused(false); onBlur?.(event); }}
        onFocus={(event) => { setFocused(true); onFocus?.(event); }}
        placeholder={placeholder ?? ""}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, multiline && styles.inputMultiline, floating && styles.inputFloating, rightAccessory ? styles.inputWithAccessory : null, { color: colors.text }, style]}
        value={value}
        {...inputProps}
      />
      {rightAccessory ? <View style={styles.accessory}>{rightAccessory}</View> : null}
    </View>
    {errorText ? <Text accessibilityLiveRegion="polite" style={[styles.helper, { color: colors.danger }]}>{errorText}</Text> : helperText ? <Text style={[styles.helper, { color: colors.textMuted }]}>{helperText}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  group: { gap: spacing[1] },
  field: { borderRadius: radius.sm, borderWidth: 1, minHeight: 56, position: "relative" },
  multiline: { minHeight: 104 },
  label: { fontWeight: "500", left: spacing[3], pointerEvents: "none", position: "absolute", zIndex: 1 },
  labelResting: { fontSize: 16, top: 17 },
  labelFloating: { fontSize: 12, fontWeight: "600", left: spacing[3], top: -8 },
  input: { fontSize: 16, minHeight: 54, outlineStyle: "solid", outlineWidth: 0, paddingHorizontal: spacing[3], paddingTop: spacing[2], paddingBottom: spacing[2] },
  inputFloating: { paddingTop: 18, paddingBottom: 4 },
  inputWithAccessory: { paddingRight: 76 },
  inputMultiline: { minHeight: 102, textAlignVertical: "top" },
  accessory: { bottom: 5, justifyContent: "center", position: "absolute", right: spacing[1], top: 5 },
  helper: { fontSize: 12, lineHeight: 17, paddingHorizontal: 2 },
});
