import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import type { AgentResponse, WebSource } from "../../lib/agentApi";

export type ConversationMessage = { id: string; role: "user" | "agent"; text: string; sources?: WebSource[] };

type Props = {
  messages: ConversationMessage[];
  message: string;
  loading: boolean;
  error: string | null;
  response: AgentResponse | null;
  onMessageChange: (value: string) => void;
  onSend: (value: string) => void;
};

/** Conversation surface is presentation-only; orchestration stays in App. */
export function AgentScreen({ messages, message, loading, error, response, onMessageChange, onSend }: Props) {
  return <View style={styles.page}>
    <ScrollView contentContainerStyle={styles.messages} keyboardShouldPersistTaps="handled">
      {messages.length === 0 && <Text style={styles.hint}>Try: “I need to pay rent for the next two years.”</Text>}
      {messages.map((item) => <View key={item.id} style={[styles.bubble, item.role === "user" ? styles.userBubble : styles.agentBubble]}>
        <Text style={item.role === "user" ? styles.userText : styles.agentText}>{item.text}</Text>
        {item.role === "agent" && item.sources?.length ? <View style={styles.sourceList}>
          <Text style={styles.sourceHeading}>Sources</Text>
          {item.sources.map((source) => <Pressable key={source.url} onPress={() => Linking.openURL(source.url)}><Text numberOfLines={1} style={styles.sourceLink}>{source.title}</Text></Pressable>)}
        </View> : null}
      </View>)}
      {loading && <View style={styles.thinkingRow}><ActivityIndicator color="#2563eb" size="small" /><Text style={styles.thinkingText}>Agent is thinking…</Text></View>}
      {response?.action === "ask_question" && response.options.length > 0 ? <View style={styles.options}>
        {response.options.map((option) => <Pressable disabled={loading} key={option.value} onPress={() => onSend(option.value)} style={styles.optionButton}><Text style={styles.optionText}>{option.label}</Text></Pressable>)}
      </View> : null}
      {error && <Text style={styles.errorText}>{error}</Text>}
    </ScrollView>
    <View style={styles.composer}>
      <TextInput editable={!loading} multiline onChangeText={onMessageChange} placeholder="Tell your agent what you need…" style={styles.composerInput} value={message} />
      <Pressable disabled={loading || !message.trim()} onPress={() => onSend(message)} style={[styles.sendButton, (loading || !message.trim()) && styles.disabledButton]}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.sendText}>Send</Text>}
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  page: { flex: 1 }, messages: { flexGrow: 1, gap: 12, marginHorizontal: "auto", maxWidth: 1100, padding: 18, width: "100%" }, hint: { color: "#64748b", lineHeight: 22, padding: 16, textAlign: "center" },
  bubble: { borderRadius: 16, maxWidth: "88%", padding: 14 }, userBubble: { alignSelf: "flex-end", backgroundColor: "#2563eb" }, agentBubble: { alignSelf: "flex-start", backgroundColor: "#fff" }, userText: { color: "#fff", fontSize: 16, lineHeight: 22 }, agentText: { color: "#1e293b", fontSize: 16, lineHeight: 22 },
  sourceList: { borderTopColor: "#e2e8f0", borderTopWidth: 1, gap: 5, marginTop: 11, paddingTop: 9 }, sourceHeading: { color: "#64748b", fontSize: 12, fontWeight: "700", textTransform: "uppercase" }, sourceLink: { color: "#1d4ed8", fontSize: 13, fontWeight: "700", textDecorationLine: "underline" },
  thinkingRow: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 8, padding: 12 }, thinkingText: { color: "#64748b", fontSize: 14 }, options: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, optionButton: { backgroundColor: "#dbeafe", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 }, optionText: { color: "#1d4ed8", fontWeight: "700" }, errorText: { backgroundColor: "#fff1f2", borderRadius: 10, color: "#b91c1c", lineHeight: 21, padding: 13 },
  composer: { alignItems: "flex-end", backgroundColor: "#fff", borderTopColor: "#e2e8f0", borderTopWidth: 1, flexDirection: "row", gap: 10, padding: 12 }, composerInput: { backgroundColor: "#f1f5f9", borderRadius: 12, flex: 1, fontSize: 16, maxHeight: 100, minHeight: 50, padding: 13 }, sendButton: { alignItems: "center", backgroundColor: "#2563eb", borderRadius: 20, justifyContent: "center", minHeight: 50, paddingHorizontal: 16 }, disabledButton: { opacity: .55 }, sendText: { color: "#fff", fontWeight: "700" },
});
