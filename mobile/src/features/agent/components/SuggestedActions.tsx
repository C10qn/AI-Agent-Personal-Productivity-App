import { Pressable, StyleSheet, Text, View } from "react-native";

import { suggestedActions } from "../constants/suggestedActions";
import { useTheme } from "../../../theme/ThemeProvider";
import { radius, spacing } from "../../../theme/tokens";

type Props = { onSelect: (action: string) => void };

export function SuggestedActions({ onSelect }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: colors.text }]}>What needs attention?</Text>
      <Text style={[styles.description, { color: colors.textMuted }]}>Ask about today’s plan, routines, goals, or money</Text>
      <View style={styles.actions}>
        {suggestedActions.map((action) => (
          <Pressable key={action} onPress={() => onSelect(action)} style={({ pressed }) => [styles.action, { backgroundColor: pressed ? colors.surfacePressed : colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.actionText, { color: colors.primary }]}>{action}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "flex-start", flex: 1, gap: spacing[2], justifyContent: "center", minHeight: 360, paddingHorizontal: spacing[5], paddingVertical: spacing[10] },
  title: { fontSize: 28, fontWeight: "600" },
  description: { fontSize: 15, lineHeight: 22, maxWidth: 390 },
  actions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: spacing[2], justifyContent: "flex-start", marginTop: spacing[2] },
  action: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, minHeight: 44, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 11 },
  actionText: { fontSize: 14, fontWeight: "600" },
});
