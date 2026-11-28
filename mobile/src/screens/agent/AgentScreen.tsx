import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useEffect, useRef } from "react";

import { AgentComposer } from "../../features/agent/components/AgentComposer";
import { AgentMessage } from "../../features/agent/components/AgentMessage";
import { SuggestedActions } from "../../features/agent/components/SuggestedActions";
import type { AgentResponse, WebSearchResult, WebSource } from "../../lib/agentApi";
import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/tokens";

export type ConversationMessage = { id: string; role: "user" | "agent"; text: string; createdAt?: string; sources?: WebSource[]; searchResults?: WebSearchResult[] };

type Props = {
  messages: ConversationMessage[];
  message: string;
  loading: boolean;
  error: string | null;
  response: AgentResponse | null;
  showActionTrace?: boolean;
  onMessageChange: (value: string) => void;
  onSend: (value: string, displayText?: string) => void;
};

/** Chat-first Agent experience, retaining the app's original interaction structure. */
export function AgentScreen({ messages, message, loading, error, response, showActionTrace = true, onMessageChange, onSend }: Props) {
  const scrollRef = useRef<ScrollView>(null);
  const { colors } = useTheme();
  const choices = response?.action === "ask_question" ? response.options : [];

  useEffect(() => { scrollRef.current?.scrollToEnd({ animated: true }); }, [loading, messages.length, response?.question]);
  const sendCurrentMessage = () => { if (message.trim() && !loading) onSend(message); };

  return <View style={[styles.page, { backgroundColor: colors.background }]}><View style={styles.body}><View style={styles.chatColumn}>
    <ScrollView ref={scrollRef} contentContainerStyle={styles.messages} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })} showsVerticalScrollIndicator={false}>
      {messages.length === 0 ? <SuggestedActions onSelect={onSend} /> : null}
      {messages.map((item) => <AgentMessage key={item.id} createdAt={item.createdAt} role={item.role} searchResults={item.searchResults} sources={item.sources} text={item.text} />)}
      {showActionTrace && response?.trace?.length ? <View style={[styles.trace, { backgroundColor: colors.primarySoft }]}><Text style={[styles.traceLabel, { color: colors.primary }]}>Action trace</Text>{response.trace.map((event, index) => <Text key={`${event.kind}-${index}`} style={[styles.traceText, { color: colors.textMuted }]}>• {event.label}</Text>)}</View> : null}
      {loading ? <View style={styles.thinkingRow}><ActivityIndicator color={colors.primary} size="small" /><Text style={[styles.thinkingText, { color: colors.textMuted }]}>Agent is thinking…</Text></View> : null}
      {error ? <Text style={[styles.errorText, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{error}</Text> : null}
    </ScrollView>
    {choices.length > 0 ? <View style={[styles.choices, { backgroundColor: colors.background, borderTopColor: colors.border }]}>{choices.map((option) => <Pressable disabled={loading} key={option.value} onPress={() => onSend(option.value, option.label)} style={({ pressed }) => [styles.choiceButton, { backgroundColor: pressed ? colors.surfacePressed : colors.primarySoft, borderColor: colors.primary }]}><Text style={[styles.choiceText, { color: colors.primary }]}>{option.label}</Text></Pressable>)}</View> : null}
    <AgentComposer loading={loading} onChange={onMessageChange} onSend={sendCurrentMessage} value={message} />
  </View></View></View>;
}

const styles = StyleSheet.create({
  page: { flex: 1 }, body: { flex: 1, width: "100%" }, chatColumn: { alignSelf: "center", flex: 1, maxWidth: 760, width: "100%" }, messages: { flexGrow: 1, gap: spacing[3], paddingHorizontal: spacing[5], paddingVertical: spacing[5] }, thinkingRow: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: spacing[2], padding: spacing[3] }, thinkingText: { fontSize: 14 }, errorText: { borderRadius: radius.md, fontSize: 14, lineHeight: 21, padding: spacing[3] }, trace: { alignSelf: "flex-start", borderRadius: radius.md, gap: 3, marginTop: -4, padding: spacing[3] }, traceLabel: { fontSize: 11, fontWeight: "600", textTransform: "uppercase" }, traceText: { fontSize: 13, lineHeight: 18 }, choices: { borderTopWidth: StyleSheet.hairlineWidth, gap: spacing[2], paddingHorizontal: spacing[3], paddingTop: spacing[2] }, choiceButton: { alignItems: "flex-start", borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, minHeight: 44, justifyContent: "center", paddingHorizontal: spacing[3], paddingVertical: spacing[2] }, choiceText: { fontSize: 14, fontWeight: "600" },
});
