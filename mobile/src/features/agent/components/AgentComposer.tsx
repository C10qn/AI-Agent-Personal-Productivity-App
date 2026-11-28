import { useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";

import { useTheme } from "../../../theme/ThemeProvider";
import { radius, spacing } from "../../../theme/tokens";

const sendIcon = require("../../../../icons/send.png");

type Props = {
  value: string;
  loading: boolean;
  onChange: (value: string) => void;
  onSend: () => void;
};

/** The composer stays outside the scroll view so it is always available while reading chat history. */
export function AgentComposer({ value, loading, onChange, onSend }: Props) {
  const canSend = !loading && Boolean(value.trim());
  const { colors } = useTheme();
  const [inputHeight, setInputHeight] = useState(52);

  return (
    <View style={styles.composer}>
      <TextInput
        editable={!loading}
        multiline
        onChangeText={(nextValue) => {
          if (!nextValue) setInputHeight(52);
          onChange(nextValue);
        }}
        onContentSizeChange={(event) => setInputHeight(Math.max(52, Math.ceil(event.nativeEvent.contentSize.height)))}
        onKeyPress={(event) => {
          const nativeEvent = event.nativeEvent as typeof event.nativeEvent & { shiftKey?: boolean };
          if (Platform.OS === "web" && nativeEvent.key === "Enter" && !nativeEvent.shiftKey && canSend) {
            event.preventDefault();
            onSend();
          }
        }}
        placeholder="Message Coach"
        placeholderTextColor={colors.textMuted}
        scrollEnabled={false}
        style={[styles.input, { backgroundColor: colors.surfaceMuted, borderColor: colors.border, color: colors.text, height: inputHeight }]}
        value={value}
      />
      <Pressable accessibilityLabel="Send message" disabled={!canSend} onPress={onSend} style={({ pressed }) => [styles.sendButton, { backgroundColor: pressed ? colors.primaryPressed : colors.primary }, !canSend && styles.disabledButton]}>
        {loading ? <ActivityIndicator color={colors.textInverse} /> : <Image source={sendIcon} style={[styles.sendIcon, { tintColor: colors.textInverse }]} />}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  composer: { alignItems: "flex-end", flexDirection: "row", gap: spacing[2], padding: spacing[3] },
  input: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, flex: 1, fontSize: 16, minHeight: 52, overflow: "hidden", padding: 13, textAlignVertical: "top" },
  sendButton: { alignItems: "center", borderRadius: radius.md, justifyContent: "center", minHeight: 52, width: 52 },
  disabledButton: { opacity: 0.55 },
  sendIcon: { height: 22, width: 22 },
});
