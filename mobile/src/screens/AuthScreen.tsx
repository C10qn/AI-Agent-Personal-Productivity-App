import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { FloatingLabelInput } from "../components/inputs/FloatingLabelInput";
import { WebAutofillTheme } from "../components/inputs/WebAutofillTheme";
import { loginUser, registerUser } from "../services/authService";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing } from "../theme/tokens";

type AuthMode = "login" | "register";

/** A focused entry point that shares the signed-in app's visual language. */
export function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { colors } = useTheme();
  const isRegistering = mode === "register";

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setMessage(null);
  }

  async function handleSubmit() {
    const trimmedEmail = email.trim();
    const trimmedUsername = username.trim();
    if (!trimmedEmail || !password || (isRegistering && !trimmedUsername)) {
      setMessage("Fill in the required fields to continue.");
      return;
    }
    if (isRegistering && password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }
    if (isRegistering && password.length < 6) {
      setMessage("Use a password with at least 6 characters.");
      return;
    }

    setIsSubmitting(true);
    setMessage(null);
    const { data, error } = isRegistering
      ? await registerUser({ username: trimmedUsername, email: trimmedEmail, password })
      : await loginUser({ email: trimmedEmail, password });
    setIsSubmitting(false);

    if (error) {
      setMessage(error.message);
      return;
    }
    if (isRegistering && !data.session) {
      setMessage("Account created. Check your email to confirm it.");
      return;
    }
    setPassword("");
    setConfirmPassword("");
  }

  const title = isRegistering ? "Create your workspace" : "Sign in to your plan";
  const subtitle = isRegistering ? "Keep your schedule, routines, money, and goals together." : "Continue with today’s plan, routines, and money.";

  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.root, { backgroundColor: colors.background }]}>
    <WebAutofillTheme />
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.page}>
        <View style={styles.brand}><Text style={[styles.productName, { color: colors.text }]}>AI Productivity</Text><Text style={[styles.brandDescription, { color: colors.textMuted }]}>Personal command centre</Text></View>
        <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>{subtitle}</Text>

          <View accessibilityRole="tablist" style={[styles.modeSwitch, { backgroundColor: colors.surfaceMuted }]}>
            <ModeButton active={!isRegistering} label="Sign in" onPress={() => switchMode("login")} />
            <ModeButton active={isRegistering} label="Create account" onPress={() => switchMode("register")} />
          </View>

          {isRegistering ? <FloatingLabelInput autoCapitalize="words" autoComplete="username" containerStyle={styles.fieldSpacing} editable={!isSubmitting} label="Name" onChangeText={setUsername} value={username} /> : null}
          <FloatingLabelInput autoCapitalize="none" autoComplete="email" containerStyle={styles.fieldSpacing} editable={!isSubmitting} keyboardType="email-address" label="Email" onChangeText={setEmail} textContentType="emailAddress" value={email} />
          <FloatingLabelInput autoCapitalize="none" autoComplete="off" containerStyle={styles.fieldSpacing} editable={!isSubmitting} importantForAutofill="noExcludeDescendants" label="Password" onChangeText={setPassword} secureTextEntry textContentType="none" value={password} />
          {isRegistering ? <FloatingLabelInput autoCapitalize="none" autoComplete="off" containerStyle={styles.fieldSpacing} editable={!isSubmitting} importantForAutofill="noExcludeDescendants" label="Confirm password" onChangeText={setConfirmPassword} secureTextEntry textContentType="none" value={confirmPassword} /> : null}
          {message ? <Text accessibilityLiveRegion="polite" style={[styles.message, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{message}</Text> : null}

          <Pressable accessibilityLabel={isRegistering ? "Create account" : "Sign in"} accessibilityRole="button" disabled={isSubmitting} onPress={() => void handleSubmit()} style={({ pressed }) => [styles.primaryButton, { backgroundColor: pressed ? colors.primaryPressed : colors.primary }, isSubmitting && styles.disabled]}>
            {isSubmitting ? <ActivityIndicator color={colors.textInverse} /> : <Text style={[styles.primaryButtonText, { color: colors.textInverse }]}>{isRegistering ? "Create account" : "Sign in"}</Text>}
          </Pressable>
        </View>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

function ModeButton({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress} style={({ pressed }) => [styles.modeButton, { backgroundColor: active ? colors.surface : "transparent", borderColor: active ? colors.border : "transparent" }, pressed && { backgroundColor: colors.surfacePressed }]}><Text style={[styles.modeText, { color: active ? colors.primary : colors.textMuted }]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing[5] },
  page: { alignSelf: "center", maxWidth: 430, width: "100%" },
  brand: { alignItems: "flex-start", gap: spacing[1], marginBottom: spacing[6] },
  productName: { fontSize: 18, fontWeight: "600" },
  brandDescription: { fontSize: 13 },
  panel: { borderRadius: radius.lg, borderWidth: 1, padding: spacing[5] },
  title: { fontSize: 28, fontWeight: "600" },
  subtitle: { fontSize: 15, lineHeight: 22, marginTop: spacing[2] },
  modeSwitch: { flexDirection: "row", gap: spacing[1], marginBottom: spacing[3], marginTop: spacing[5], padding: spacing[1], borderRadius: radius.md },
  modeButton: { alignItems: "center", borderRadius: 12, borderWidth: 1, flex: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing[2] },
  modeText: { fontSize: 14, fontWeight: "500" },
  fieldSpacing: { marginTop: spacing[3] },
  message: { borderRadius: radius.sm, fontSize: 14, lineHeight: 20, marginTop: spacing[3], padding: spacing[3] },
  primaryButton: { alignItems: "center", borderRadius: radius.md, justifyContent: "center", marginTop: spacing[5], minHeight: 52, paddingHorizontal: spacing[4] },
  primaryButtonText: { fontSize: 16, fontWeight: "600" },
  disabled: { opacity: 0.55 },
});
