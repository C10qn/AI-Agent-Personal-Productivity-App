import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { navigationDestinations, screenTitles, type AppScreen } from "../../models/navigation";
import { useTheme } from "../../theme/ThemeProvider";
import { motion } from "../../theme/motion";
import { radius, spacing } from "../../theme/tokens";
import { useReduceMotion } from "../../theme/useReduceMotion";

const navigationIcons = {
  dashboard: require("../../../icons/dashboard.png"),
  recurring: require("../../../icons/recurring.png"),
  agent: require("../../../icons/aiagent.png"),
  schedule: require("../../../icons/schedule.png"),
  finance: require("../../../icons/finance.png"),
  profile: require("../../../icons/user.png"),
} as const;

type AppShellProps = {
  screen: AppScreen;
  children: ReactNode;
  onNavigate: (screen: AppScreen) => void;
};

/** Owns responsive app navigation while keeping screen feature logic independent. */
export function AppShell({ screen, children, onNavigate }: AppShellProps) {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const isWide = width >= 768;
  const reduceMotion = useReduceMotion();
  const screenProgress = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    screenProgress.stopAnimation();
    if (reduceMotion) {
      screenProgress.setValue(1);
      return;
    }

    screenProgress.setValue(0);
    Animated.timing(screenProgress, {
      duration: motion.standard,
      easing: Easing.out(Easing.cubic),
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [reduceMotion, screen, screenProgress]);

  const screenMotionStyle = reduceMotion ? undefined : {
    opacity: screenProgress.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }),
    transform: [{ translateY: screenProgress.interpolate({ inputRange: [0, 1], outputRange: [motion.screenOffset, 0] }) }],
  };

  return <View style={[styles.root, { backgroundColor: colors.background }]}>
    <View style={[styles.topAppBar, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
      <View>
        <Text style={[styles.productName, { color: colors.textMuted }]}>AI Productivity</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{screenTitles[screen]}</Text>
      </View>
        <ThemeModeSwitch />
    </View>
    <View style={styles.body}>
      {isWide ? <View style={[styles.rail, { backgroundColor: colors.surface, borderRightColor: colors.border }]}>{navigationDestinations.map((destination) => <Destination key={destination.screen} destination={destination} active={destination.screen === screen} onPress={onNavigate} rail />)}</View> : null}
      <Animated.View style={[styles.content, screenMotionStyle]}>{children}</Animated.View>
    </View>
    {!isWide ? <View style={[styles.bottomNavigation, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>{navigationDestinations.map((destination) => <Destination key={destination.screen} destination={destination} active={destination.screen === screen} onPress={onNavigate} />)}</View> : null}
  </View>;
}

/** Global appearance belongs in the shell, not in a profile-only setting. */
function ThemeModeSwitch() {
  const { colors, mode, setMode } = useTheme();
  return <View accessibilityLabel="Appearance" accessibilityRole="radiogroup" style={[styles.themeSwitch, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
    <ThemeModeOption active={mode === "light"} icon="sun" label="Use light mode" onPress={() => setMode("light")} />
    <ThemeModeOption active={mode === "dark"} icon="moon" label="Use dark mode" onPress={() => setMode("dark")} />
  </View>;
}

function ThemeModeOption({ active, icon, label, onPress }: { active: boolean; icon: "sun" | "moon"; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const iconColor = active ? colors.primary : colors.textMuted;
  return <Pressable accessibilityLabel={label} accessibilityRole="radio" accessibilityState={{ checked: active }} onPress={onPress} style={({ pressed }) => [styles.themeOption, { backgroundColor: active ? colors.surface : "transparent" }, pressed && { backgroundColor: colors.surfacePressed }]}>
    <ThemeIcon color={iconColor} name={icon} />
  </Pressable>;
}

/** Vector paths match the downloaded Lucide Sun and Moon icons while adapting to theme tokens. */
function ThemeIcon({ color, name }: { color: string; name: "sun" | "moon" }) {
  if (name === "moon") return <Svg height={21} viewBox="0 0 24 24" width={21}><Path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} /></Svg>;
  return <Svg height={21} viewBox="0 0 24 24" width={21}><Circle cx={12} cy={12} fill="none" r={4} stroke={color} strokeWidth={2} /><Path d="M12 2v2M12 20v2m-7.07-17.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} /></Svg>;
}

function Destination({ destination, active, onPress, rail = false }: {
  destination: typeof navigationDestinations[number];
  active: boolean;
  onPress: (screen: AppScreen) => void;
  rail?: boolean;
}) {
  const { colors } = useTheme();
  return <Pressable
    accessibilityLabel={destination.label}
    accessibilityRole="tab"
    accessibilityState={{ selected: active }}
    onPress={() => onPress(destination.screen)}
    style={({ pressed }) => [rail ? styles.railDestination : styles.bottomDestination, pressed && { backgroundColor: colors.surfacePressed }]}
  >
    <View style={[styles.indicator, { backgroundColor: active ? colors.primarySoft : "transparent" }]}>
      <Image accessibilityIgnoresInvertColors source={navigationIcons[destination.screen]} style={[styles.icon, { tintColor: active ? colors.primary : colors.textMuted }]} />
    </View>
    <Text numberOfLines={1} style={[rail ? styles.railLabel : styles.bottomLabel, { color: active ? colors.primary : colors.textMuted }, active && styles.activeLabel]}>{destination.label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topAppBar: { alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", justifyContent: "space-between", minHeight: 72, paddingHorizontal: spacing[4], paddingVertical: spacing[2] },
  productName: { fontSize: 13, fontWeight: "500" },
  title: { fontSize: 24, fontWeight: "600", marginTop: 2 },
  themeSwitch: { borderRadius: radius.pill, borderWidth: 1, flexDirection: "row", gap: 2, padding: 3 },
  themeOption: { alignItems: "center", borderRadius: radius.pill, height: 44, justifyContent: "center", width: 44 },
  body: { flex: 1, flexDirection: "row" },
  content: { flex: 1 },
  rail: { gap: spacing[1], padding: spacing[3], width: 156 },
  railDestination: { alignItems: "center", borderRadius: radius.md, flexDirection: "row", gap: spacing[2], minHeight: 52, paddingHorizontal: spacing[2] },
  bottomNavigation: { alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, flexDirection: "row", justifyContent: "space-around", minHeight: 72, paddingHorizontal: spacing[1], paddingVertical: spacing[1] },
  bottomDestination: { alignItems: "center", borderRadius: radius.md, flex: 1, gap: 2, justifyContent: "center", minHeight: 56 },
  indicator: { alignItems: "center", borderRadius: radius.md, height: 32, justifyContent: "center", width: 48 },
  icon: { height: 21, width: 21 },
  railLabel: { fontSize: 14, fontWeight: "500" },
  bottomLabel: { fontSize: 11, fontWeight: "500" },
  activeLabel: { fontWeight: "600" },
});
