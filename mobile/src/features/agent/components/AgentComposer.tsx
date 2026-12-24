import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";

import { useTheme } from "../../../theme/ThemeProvider";
import { radius, spacing } from "../../../theme/tokens";

const sendIcon = require("../../../../icons/send.png");
const MIN_INPUT_HEIGHT = 52;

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
  const [inputHeight, setInputHeight] = useState(MIN_INPUT_HEIGHT);
  const isWeb = Platform.OS === "web";

  useEffect(() => {
    if (!value) setInputHeight(MIN_INPUT_HEIGHT);
  }, [value]);

  return (
    <View style={styles.composer}>
      <TextInput
        editable={!loading}
        multiline={isWeb}
        numberOfLines={1}
        onChangeText={onChange}
        onContentSizeChange={(event) => {
          if (isWeb) setInputHeight(Math.max(MIN_INPUT_HEIGHT, Math.ceil(event.nativeEvent.contentSize.height)));
        }}
        onKeyPress={(event) => {
          const nativeEvent = event.nativeEvent as typeof event.nativeEvent & { shiftKey?: boolean };
          if (isWeb && nativeEvent.key === "Enter" && !nativeEvent.shiftKey && canSend) {
            event.preventDefault();
            onSend();
          }
        }}
        placeholder="Ask a question or request an action…"
        placeholderTextColor={colors.textMuted}
        scrollEnabled={!isWeb}
        style={[styles.input, !isWeb && styles.inputNative, { backgroundColor: colors.surfaceMuted, borderColor: colors.border, color: colors.text, height: isWeb ? inputHeight : MIN_INPUT_HEIGHT }]}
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
  input: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, flex: 1, fontSize: 16, lineHeight: 22, minHeight: MIN_INPUT_HEIGHT, outlineStyle: "solid", outlineWidth: 0, overflow: "hidden", padding: 13, textAlignVertical: "top" },
  inputNative: { textAlignVertical: "center" },
  sendButton: { alignItems: "center", borderRadius: radius.md, justifyContent: "center", minHeight: 52, width: 52 },
  disabledButton: { opacity: 0.55 },
  sendIcon: { height: 22, width: 22 },
});
