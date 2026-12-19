import type { PropsWithChildren } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

type Props = PropsWithChildren<{
  disabled?: boolean;
  onDismiss: () => void;
  style?: StyleProp<ViewStyle>;
}>;

/** Keeps the dismiss target behind the dialog so taps inside the form never close it. */
export function ModalBackdrop({ children, disabled = false, onDismiss, style }: Props) {
  return <View style={[styles.root, style]}>
    <Pressable
      accessibilityLabel="Close dialog"
      accessibilityRole="button"
      disabled={disabled}
      onPress={onDismiss}
      style={StyleSheet.absoluteFill}
    />
    {children}
  </View>;
}

const styles = StyleSheet.create({ root: { flex: 1 } });
