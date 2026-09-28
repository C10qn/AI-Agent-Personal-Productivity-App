import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ScreenContainer } from '../components/ScreenContainer';
import { colors } from '../theme/colors';

type Message = {
  id: number;
  text: string;
  sender: 'user' | 'assistant';
};

export function ChatScreen() {
  const [messageInput, setMessageInput] = useState('');
  const [temporaryMessages, setTemporaryMessages] = useState<Message[]>([]);

  function handleSend() {
    const message = messageInput.trim();
    if (!message) return;

    setTemporaryMessages((current) => [
      ...current,
      { id: Date.now(), text: message, sender: 'user' },
    ]);
    setMessageInput('');
  }

  return (
    <ScreenContainer scroll={false}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>PERSONAL MANAGEMENT</Text>
        <Text style={styles.title}>How can I help today?</Text>
        <Text style={styles.subtitle}>
          Ask about your plans, spending, or goals in one conversation.
        </Text>
      </View>

      <View style={styles.messages}>
        {temporaryMessages.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Your assistant is ready</Text>
            <Text style={styles.emptyText}>
              Chat features will connect to the backend in the AI agent module.
            </Text>
          </View>
        ) : (
          temporaryMessages.map((message) => (
            <View key={message.id} style={styles.userMessage}>
              <Text style={styles.userMessageText}>{message.text}</Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.composer}>
        <TextInput
          value={messageInput}
          onChangeText={setMessageInput}
          placeholder="Write a message"
          placeholderTextColor={colors.mutedText}
          style={styles.input}
          multiline
          maxLength={500}
        />
        <Pressable
          accessibilityLabel="Send message"
          accessibilityRole="button"
          onPress={handleSend}
          style={({ pressed }) => [styles.sendButton, pressed && styles.pressed]}
        >
          <Text style={styles.sendText}>Send</Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: 22,
  },
  eyebrow: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  title: {
    marginTop: 8,
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 8,
    color: colors.mutedText,
    fontSize: 15,
    lineHeight: 22,
  },
  messages: {
    flex: 1,
    justifyContent: 'flex-end',
    gap: 10,
  },
  emptyState: {
    padding: 18,
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  emptyText: {
    marginTop: 6,
    color: colors.mutedText,
    fontSize: 14,
    lineHeight: 20,
  },
  userMessage: {
    alignSelf: 'flex-end',
    maxWidth: '84%',
    padding: 12,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  userMessageText: {
    color: colors.surface,
    fontSize: 15,
    lineHeight: 21,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 18,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    maxHeight: 100,
    paddingHorizontal: 8,
    paddingVertical: 8,
    color: colors.text,
    fontSize: 15,
  },
  sendButton: {
    minWidth: 58,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  pressed: {
    opacity: 0.75,
  },
  sendText: {
    color: colors.surface,
    fontSize: 14,
    fontWeight: '700',
  },
});
