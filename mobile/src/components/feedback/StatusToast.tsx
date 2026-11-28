import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text } from "react-native";

import { useTheme } from "../../theme/ThemeProvider";
import { motion } from "../../theme/motion";
import { radius, spacing } from "../../theme/tokens";
import { useReduceMotion } from "../../theme/useReduceMotion";

type Props = { message: string | null; onDismiss: () => void };

/** Brief, non-blocking confirmation for successful user-initiated changes. */
export function StatusToast({ message, onDismiss }: Props) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    progress.stopAnimation();
    if (reduceMotion) progress.setValue(1);
    else {
      progress.setValue(0);
      Animated.timing(progress, { duration: motion.standard, easing: Easing.out(Easing.cubic), toValue: 1, useNativeDriver: true }).start();
    }

    const timer = setTimeout(() => {
      if (reduceMotion) onDismiss();
      else Animated.timing(progress, { duration: motion.quick, easing: Easing.in(Easing.cubic), toValue: 0, useNativeDriver: true }).start(onDismiss);
    }, 2_600);
    return () => clearTimeout(timer);
  }, [message, onDismiss, progress, reduceMotion]);

  if (!message) return null;
  return <Animated.View accessibilityLiveRegion="polite" pointerEvents="none" style={[styles.toast, { backgroundColor: colors.text, opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
    <Text style={[styles.check, { color: colors.successSoft }]}>✓</Text><Text style={[styles.message, { color: colors.background }]}>{message}</Text>
  </Animated.View>;
}

const styles = StyleSheet.create({
  toast: { alignItems: "center", alignSelf: "center", borderRadius: radius.pill, bottom: 88, flexDirection: "row", gap: spacing[2], maxWidth: 420, minHeight: 44, paddingHorizontal: spacing[4], position: "absolute", zIndex: 20 },
  check: { fontSize: 16, fontWeight: "700" },
  message: { fontSize: 14, fontWeight: "600" },
});
