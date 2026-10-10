import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { navigationDestinations, screenTitles, type AppScreen } from "../../models/navigation";

type AppShellProps = {
  screen: AppScreen;
  children: ReactNode;
  onNavigate: (screen: AppScreen) => void;
  onAccountPress: () => void;
};

/** Owns the responsive navigation shell; feature pages only render their content. */
export function AppShell({ screen, children, onNavigate, onAccountPress }: AppShellProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  return <View style={styles.root}>
    <View style={styles.topAppBar}>
      <Text style={styles.title}>{screenTitles[screen]}</Text>
      <Pressable accessibilityLabel="Account and settings" onPress={onAccountPress} style={styles.accountButton}>
        <Text style={styles.accountIcon}>◯</Text>
      </Pressable>
    </View>
    <View style={styles.body}>
      {isWide && <View style={styles.rail}>{navigationDestinations.map((destination) => <Destination key={destination.screen} destination={destination} active={destination.screen === screen} onPress={onNavigate} rail />)}</View>}
      <View style={styles.content}>{children}</View>
    </View>
    {!isWide && <View style={styles.bottomNavigation}>{navigationDestinations.map((destination) => <Destination key={destination.screen} destination={destination} active={destination.screen === screen} onPress={onNavigate} />)}</View>}
  </View>;
}

function Destination({ destination, active, onPress, rail = false }: {
  destination: typeof navigationDestinations[number]; active: boolean; onPress: (screen: AppScreen) => void; rail?: boolean;
}) {
  return <Pressable onPress={() => onPress(destination.screen)} style={rail ? [styles.railDestination, active && styles.railDestinationActive] : styles.bottomDestination}>
    <View style={[styles.indicator, active && styles.indicatorActive]}><Text style={styles.icon}>{destination.icon}</Text></View>
    <Text style={[rail ? styles.railLabel : styles.bottomLabel, active && styles.activeLabel]}>{destination.label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f8fafc" },
  topAppBar: { alignItems: "center", backgroundColor: "#ffffff", borderBottomColor: "#e2e8f0", borderBottomWidth: 1, flexDirection: "row", height: 64, justifyContent: "space-between", paddingHorizontal: 20 },
  title: { color: "#0f172a", fontSize: 22, fontWeight: "700" }, accountButton: { alignItems: "center", backgroundColor: "#f1f5f9", borderRadius: 24, height: 42, justifyContent: "center", width: 42 }, accountIcon: { color: "#0f172a", fontSize: 26 },
  body: { flex: 1, flexDirection: "row" }, content: { flex: 1 }, rail: { backgroundColor: "#f8fafc", borderRightColor: "#e2e8f0", borderRightWidth: 1, gap: 8, padding: 16, width: 138 },
  railDestination: { alignItems: "center", borderRadius: 18, gap: 5, paddingVertical: 12 }, railDestinationActive: { backgroundColor: "#dbeafe" },
  bottomNavigation: { alignItems: "center", backgroundColor: "#f1f5f9", borderTopColor: "#e2e8f0", borderTopWidth: 1, flexDirection: "row", height: 80, justifyContent: "space-around", paddingHorizontal: 4 }, bottomDestination: { alignItems: "center", flex: 1, gap: 2 },
  indicator: { alignItems: "center", borderRadius: 18, height: 32, justifyContent: "center", width: 52 }, indicatorActive: { backgroundColor: "#dbeafe" }, icon: { color: "#1e3a8a", fontSize: 19, fontWeight: "700" }, railLabel: { color: "#64748b", fontSize: 12, fontWeight: "600" }, bottomLabel: { color: "#64748b", fontSize: 10, fontWeight: "600" }, activeLabel: { color: "#1d4ed8", fontWeight: "800" },
});
