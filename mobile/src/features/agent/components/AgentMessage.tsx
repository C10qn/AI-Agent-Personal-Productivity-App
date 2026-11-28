import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

import type { WebSearchResult, WebSource } from "../../../lib/agentApi";
import { useTheme } from "../../../theme/ThemeProvider";

type Props = {
  role: "user" | "agent";
  text: string;
  createdAt?: string;
  sources?: WebSource[];
  searchResults?: WebSearchResult[];
};

/** Renders a conversational turn without visual containers around assistant replies. */
export function AgentMessage({ role, text, createdAt, sources, searchResults }: Props) {
  const { colors } = useTheme();
  const time = createdAt ? new Intl.DateTimeFormat("en-MY", { timeZone: "Asia/Kuala_Lumpur", hour: "numeric", minute: "2-digit" }).format(new Date(createdAt)) : null;
  return (
    <View style={[styles.bubble, role === "user" ? [styles.userBubble, { backgroundColor: colors.primary }] : styles.agentBubble]}>
      <Text style={[role === "user" ? styles.userText : styles.agentText, { color: role === "user" ? colors.textInverse : colors.text }]}>{text}</Text>
      {role === "agent" && searchResults?.length ? (
        <View style={[styles.resultList, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {searchResults.map((result, index) => (
            <View key={result.url} style={[styles.resultItem, { borderBottomColor: colors.border }]}>
              <View style={styles.resultHeader}>
                <Text accessibilityLabel={`Result ${index + 1}`} style={[styles.resultNumber, { color: colors.primary }]}>{index + 1}.</Text>
                <Text style={[styles.resultTitle, { color: colors.text }]}>{result.title}</Text>
              </View>
              {result.excerpt ? <Text numberOfLines={3} style={[styles.resultExcerpt, { color: colors.textMuted }]}>{result.excerpt}</Text> : null}
              <Pressable accessibilityHint="Opens the original source in your browser." accessibilityLabel={`Open source: ${result.title}`} accessibilityRole="link" onPress={() => Linking.openURL(result.url)}>
                <Text style={[styles.resultLink, { color: colors.primary }]}>Open source ↗</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : role === "agent" && sources?.length ? (
        <View style={styles.sourceList}>
          <Text style={[styles.sourceHeading, { color: colors.textMuted }]}>Sources</Text>
          {sources.map((source) => (
            <Pressable key={source.url} onPress={() => Linking.openURL(source.url)}>
              <Text numberOfLines={1} style={[styles.sourceLink, { color: colors.primary }]}>{source.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {time ? <Text style={[styles.timestamp, role === "agent" ? styles.agentTimestamp : styles.userTimestamp, { color: role === "user" ? colors.textInverse : colors.textMuted }]}>{time}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: "88%", padding: 4 },
  userBubble: { alignSelf: "flex-end", borderRadius: 18, padding: 14 },
  agentBubble: { alignSelf: "flex-start", paddingRight: 14 },
  userText: { fontSize: 16, lineHeight: 22 },
  agentText: { fontSize: 16, lineHeight: 22 },
  timestamp: { fontSize: 11, lineHeight: 16, marginTop: 6 },
  agentTimestamp: { alignSelf: "flex-start" },
  userTimestamp: { alignSelf: "flex-end" },
  resultList: { borderRadius: 14, borderWidth: 1, marginTop: 14, overflow: "hidden" },
  resultItem: { borderBottomWidth: 1, gap: 7, padding: 14 },
  resultHeader: { alignItems: "flex-start", flexDirection: "row", gap: 6 },
  resultNumber: { fontSize: 15, fontWeight: "600", lineHeight: 20 },
  resultTitle: { flex: 1, fontSize: 15, fontWeight: "600", lineHeight: 20 },
  resultExcerpt: { fontSize: 14, lineHeight: 20 },
  resultLink: { fontSize: 13, fontWeight: "500", textDecorationLine: "underline" },
  sourceList: { gap: 5, marginTop: 11, paddingTop: 9 },
  sourceHeading: { fontSize: 12, fontWeight: "500", textTransform: "uppercase" },
  sourceLink: { fontSize: 13, fontWeight: "500", textDecorationLine: "underline" },
});
