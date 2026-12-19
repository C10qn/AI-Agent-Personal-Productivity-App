import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { ModalBackdrop } from "../../components/feedback/ModalBackdrop";
import type { AgentResponse } from "../../lib/agentApi";
import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/tokens";
import { AgentScreen, type ConversationMessage } from "./AgentScreen";

type Props = {
  visible: boolean;
  messages: ConversationMessage[];
  message: string;
  loading: boolean;
  error: string | null;
  response: AgentResponse | null;
  showActionTrace?: boolean;
  onClose: () => void;
  onMessageChange: (value: string) => void;
  onSend: (value: string, displayText?: string) => void;
};

/** A contextual Coach workspace that never becomes part of the main Agent history. */
export function FocusedCoachModal({ visible, messages, message, loading, error, response, showActionTrace, onClose, onMessageChange, onSend }: Props) {
  const { colors } = useTheme();
  return <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
    <ModalBackdrop disabled={loading} onDismiss={onClose} style={styles.backdrop}>
      <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: colors.background, borderColor: colors.border }]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Coach</Text>
          <Pressable accessibilityLabel="Close Coach" onPress={onClose} style={({ pressed }) => [styles.close, { backgroundColor: pressed ? colors.surfacePressed : colors.surfaceMuted }]}><Text style={[styles.closeText, { color: colors.text }]}>×</Text></Pressable>
        </View>
        <AgentScreen error={error} loading={loading} message={message} messages={messages} onMessageChange={onMessageChange} onSend={onSend} response={response} showActionTrace={showActionTrace} />
      </View>
    </ModalBackdrop>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { alignItems: "center", backgroundColor: "rgba(3, 10, 16, .58)", flex: 1, justifyContent: "center", padding: spacing[3] },
  dialog: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, height: "90%", maxWidth: 760, overflow: "hidden", width: "100%" },
  header: { alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", justifyContent: "space-between", minHeight: 60, paddingHorizontal: spacing[4] },
  title: { fontSize: 18, fontWeight: "600" },
  close: { alignItems: "center", borderRadius: radius.sm, height: 40, justifyContent: "center", width: 40 },
  closeText: { fontSize: 27, fontWeight: "400", lineHeight: 30 },
});
