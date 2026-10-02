import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { Session } from "@supabase/supabase-js";

import { askAgent, confirmRecurringPlan, type AgentDraft, type AgentResponse } from "./src/lib/agentApi";
import { supabase } from "./src/lib/supabase";

const emptyDraft: AgentDraft = {
  title: null,
  planType: null,
  amount: null,
  currency: null,
  frequency: null,
  startsAt: null,
  endsAt: null,
  dueDay: null,
  reminderOffsets: [],
  calendarSyncEnabled: null,
};

type Message = { role: "user" | "agent"; text: string };

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState<AgentDraft>(emptyDraft);
  const [agentResponse, setAgentResponse] = useState<AgentResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function signIn() {
    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      setAuthMessage({ type: "error", text: "Enter both your email address and password." });
      return;
    }

    setLoading(true);
    setAuthMessage(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
      if (error) {
        setAuthMessage({ type: "error", text: error.message });
      }
    } finally {
      setLoading(false);
    }
  }

  async function signUp() {
    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      setAuthMessage({ type: "error", text: "Enter both your email address and password." });
      return;
    }
    if (password.length < 6) {
      setAuthMessage({ type: "error", text: "Use a password with at least 6 characters." });
      return;
    }

    setLoading(true);
    setAuthMessage(null);
    try {
      const { error } = await supabase.auth.signUp({ email: normalizedEmail, password });
      if (error) {
        setAuthMessage({ type: "error", text: error.message });
        return;
      }
      setAuthMessage({
        type: "success",
        text: "Account created. Check your email to confirm it, then sign in.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function sendToAgent(text: string) {
    const trimmedMessage = text.trim();
    if (!trimmedMessage || !session) return;

    setLoading(true);
    setErrorMessage(null);
    setMessages((current) => [...current, { role: "user", text: trimmedMessage }]);
    setMessage("");
    try {
      const response = await askAgent(session.access_token, trimmedMessage, draft);
      setDraft(response.draft);
      setAgentResponse(response);
      setMessages((current) => [...current, { role: "agent", text: response.question }]);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The agent could not respond. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function confirmPlan() {
    if (!session) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      await confirmRecurringPlan(session.access_token, draft);
      setMessages((current) => [...current, { role: "agent", text: "Your recurring plan has been saved." }]);
      setDraft(emptyDraft);
      setAgentResponse(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The plan could not be saved. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.authCard}>
          <Text style={styles.eyebrow}>AI AGENT PRODUCTIVITY</Text>
          <Text style={styles.title}>Welcome</Text>
          <Text style={styles.subtitle}>Sign in to test your private productivity agent.</Text>
          <TextInput autoCapitalize="none" editable={!loading} keyboardType="email-address" onChangeText={setEmail} placeholder="Email" style={styles.input} value={email} />
          <TextInput autoCapitalize="none" editable={!loading} onChangeText={setPassword} placeholder="Password" secureTextEntry style={styles.input} value={password} />
          <Pressable disabled={loading} onPress={signIn} style={styles.primaryButton}>
            {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Sign in</Text>}
          </Pressable>
          <Pressable disabled={loading} onPress={signUp} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>{loading ? "Please wait…" : "Create account"}</Text>
          </Pressable>
          {authMessage && (
            <Text style={authMessage.type === "error" ? styles.errorText : styles.successText}>
              {authMessage.text}
            </Text>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.flex}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>YOUR AGENT</Text>
            <Text style={styles.headerTitle}>Plan something</Text>
          </View>
          <Pressable onPress={() => supabase.auth.signOut()}><Text style={styles.signOut}>Sign out</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.messages}>
          {messages.length === 0 && <Text style={styles.hint}>Try: “I need to pay rent for the next two years.”</Text>}
          {messages.map((item, index) => (
            <View key={`${item.role}-${index}`} style={[styles.bubble, item.role === "user" ? styles.userBubble : styles.agentBubble]}>
              <Text style={item.role === "user" ? styles.userText : styles.agentText}>{item.text}</Text>
            </View>
          ))}
          {agentResponse?.action === "ask_question" && agentResponse.options.length > 0 && (
            <View style={styles.options}>
              {agentResponse.options.map((option) => (
                <Pressable disabled={loading} key={option.value} onPress={() => sendToAgent(option.value)} style={styles.optionButton}>
                  <Text style={styles.optionText}>{option.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {agentResponse?.action === "propose_recurring_plan" && (
            <Pressable disabled={loading} onPress={confirmPlan} style={styles.confirmButton}>
              <Text style={styles.primaryButtonText}>Confirm and save plan</Text>
            </Pressable>
          )}
          {errorMessage && <Text style={styles.errorText}>{errorMessage}</Text>}
        </ScrollView>
        <View style={styles.composer}>
          <TextInput editable={!loading} multiline onChangeText={setMessage} placeholder="Tell your agent what you need…" style={styles.composerInput} value={message} />
          <Pressable disabled={loading || !message.trim()} onPress={() => sendToAgent(message)} style={styles.sendButton}>
            {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Send</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f7f8fc" }, flex: { flex: 1 },
  authCard: { flex: 1, justifyContent: "center", padding: 24 },
  eyebrow: { color: "#4d5dcd", fontSize: 12, fontWeight: "700", letterSpacing: 1.2 },
  title: { color: "#19213f", fontSize: 36, fontWeight: "800", marginTop: 6 },
  subtitle: { color: "#65708a", fontSize: 16, lineHeight: 23, marginBottom: 28, marginTop: 8 },
  input: { backgroundColor: "#ffffff", borderColor: "#d8dcec", borderRadius: 12, borderWidth: 1, fontSize: 16, marginBottom: 12, padding: 15 },
  primaryButton: { alignItems: "center", backgroundColor: "#4355c5", borderRadius: 12, padding: 16 },
  primaryButtonText: { color: "#ffffff", fontWeight: "700" },
  secondaryButton: { alignItems: "center", padding: 16 }, secondaryButtonText: { color: "#4355c5", fontWeight: "700" },
  header: { alignItems: "center", backgroundColor: "#ffffff", flexDirection: "row", justifyContent: "space-between", padding: 20 },
  headerTitle: { color: "#19213f", fontSize: 24, fontWeight: "800", marginTop: 2 }, signOut: { color: "#4355c5", fontWeight: "700" },
  messages: { flexGrow: 1, gap: 12, padding: 18 }, hint: { color: "#65708a", lineHeight: 22, padding: 16, textAlign: "center" },
  bubble: { borderRadius: 16, maxWidth: "88%", padding: 14 }, userBubble: { alignSelf: "flex-end", backgroundColor: "#4355c5" }, agentBubble: { alignSelf: "flex-start", backgroundColor: "#ffffff" },
  userText: { color: "#ffffff", fontSize: 16, lineHeight: 22 }, agentText: { color: "#28324b", fontSize: 16, lineHeight: 22 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, optionButton: { backgroundColor: "#e9ebff", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 }, optionText: { color: "#3647ad", fontWeight: "700" },
  errorText: { backgroundColor: "#fff0f0", borderRadius: 10, color: "#a12929", lineHeight: 21, padding: 13 },
  successText: { backgroundColor: "#e7f8ee", borderRadius: 10, color: "#17724d", lineHeight: 21, marginTop: 12, padding: 13 },
  confirmButton: { alignItems: "center", backgroundColor: "#269b70", borderRadius: 12, marginTop: 4, padding: 16 },
  composer: { alignItems: "flex-end", backgroundColor: "#ffffff", borderTopColor: "#e6e8f0", borderTopWidth: 1, flexDirection: "row", gap: 10, padding: 12 },
  composerInput: { backgroundColor: "#f2f3f8", borderRadius: 12, flex: 1, fontSize: 16, maxHeight: 100, minHeight: 50, padding: 13 },
  sendButton: { alignItems: "center", backgroundColor: "#4355c5", borderRadius: 12, justifyContent: "center", minHeight: 50, paddingHorizontal: 16 },
});
