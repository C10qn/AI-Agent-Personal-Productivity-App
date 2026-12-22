import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { FloatingLabelInput } from "../components/inputs/FloatingLabelInput";
import { WebAutofillTheme } from "../components/inputs/WebAutofillTheme";
import { loginUser, registerUser, requestPasswordReset } from "../services/authService";
import { useTheme } from "../theme/ThemeProvider";
import { animateLayoutChange } from "../theme/motion";
import { radius, spacing } from "../theme/tokens";
import { useReduceMotion } from "../theme/useReduceMotion";

type AuthMode = "login" | "register";
type AuthField = "username" | "email" | "password" | "confirmPassword";
type FieldErrors = Partial<Record<AuthField, string>>;
type Notice = { tone: "error" | "success"; text: string };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A focused entry point that shares the signed-in app's visual language. */
export function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRecovering, setIsRecovering] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const isRegistering = mode === "register";
  const busy = isSubmitting || isRecovering;

  function switchMode(nextMode: AuthMode) {
    if (nextMode === mode) return;
    animateLayoutChange(reduceMotion);
    setMode(nextMode);
    setFieldErrors({});
    setNotice(null);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  function clearFieldError(field: AuthField) {
    setFieldErrors((current) => current[field] ? { ...current, [field]: undefined } : current);
    if (notice?.tone === "error") setNotice(null);
  }

  function validate() {
    const errors: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (isRegistering && !username.trim()) errors.username = "Enter your username.";
    if (!trimmedEmail) errors.email = "Enter your email address.";
    else if (!emailPattern.test(trimmedEmail)) errors.email = "Enter a valid email address.";
    if (!password) errors.password = "Enter your password.";
    else if (isRegistering && password.length < 6) errors.password = "Use at least 6 characters.";
    if (isRegistering && !confirmPassword) errors.confirmPassword = "Confirm your password.";
    else if (isRegistering && password !== confirmPassword) errors.confirmPassword = "Passwords do not match.";
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit() {
    if (busy || !validate()) return;
    setIsSubmitting(true);
    setNotice(null);
    try {
      const trimmedEmail = email.trim();
      const { data, error } = isRegistering
        ? await registerUser({ username: username.trim(), email: trimmedEmail, password })
        : await loginUser({ email: trimmedEmail, password });

      if (error) {
        setNotice({ tone: "error", text: friendlyAuthError(error.message, isRegistering) });
        return;
      }
      if (isRegistering && !data.session) {
        setNotice({ tone: "success", text: "Account created. Check your email to confirm your address." });
        return;
      }
      setPassword("");
      setConfirmPassword("");
    } catch {
      setNotice({ tone: "error", text: "Check your connection and try again." });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePasswordReset() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !emailPattern.test(trimmedEmail)) {
      setFieldErrors((current) => ({ ...current, email: "Enter your account email first." }));
      setNotice(null);
      return;
    }
    setIsRecovering(true);
    setNotice(null);
    try {
      const { error } = await requestPasswordReset(trimmedEmail);
      setNotice(error
        ? { tone: "error", text: friendlyAuthError(error.message, false) }
        : { tone: "success", text: "Password reset email sent. Check your inbox." });
    } catch {
      setNotice({ tone: "error", text: "Check your connection and try again." });
    } finally {
      setIsRecovering(false);
    }
  }

  const title = isRegistering ? "Create your account" : "Welcome back";
  const subtitle = isRegistering ? "Bring your day, routines, and money into one personal workspace." : "Sign in to continue with today’s plan.";

  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.root, { backgroundColor: colors.background }]}>
    <WebAutofillTheme />
    <ScrollView contentContainerStyle={styles.scroll} keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} keyboardShouldPersistTaps="handled">
      <View style={styles.page}>
        <View style={styles.brandRow}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.brandMark, { backgroundColor: colors.primary }]}><Text style={[styles.brandMarkText, { color: colors.textInverse }]}>AI</Text></View>
          <View style={styles.brandCopy}><Text style={[styles.productName, { color: colors.text }]}>AI Agent Personal Management App</Text><Text style={[styles.brandDescription, { color: colors.textMuted }]}>Your personal command centre</Text></View>
        </View>

        <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>{subtitle}</Text>

          <View accessibilityRole="tablist" style={[styles.modeSwitch, { backgroundColor: colors.surfaceMuted }]}>
            <ModeButton active={!isRegistering} disabled={busy} label="Sign in" onPress={() => switchMode("login")} />
            <ModeButton active={isRegistering} disabled={busy} label="Create account" onPress={() => switchMode("register")} />
          </View>

          {isRegistering ? <FloatingLabelInput autoCapitalize="none" autoComplete="username-new" autoCorrect={false} containerStyle={styles.fieldSpacing} editable={!busy} errorText={fieldErrors.username} label="Username" onChangeText={(value) => { setUsername(value); clearFieldError("username"); }} textContentType="username" value={username} /> : null}
          <FloatingLabelInput autoCapitalize="none" autoComplete="email" autoCorrect={false} containerStyle={styles.fieldSpacing} editable={!busy} errorText={fieldErrors.email} keyboardType="email-address" label="Email" onChangeText={(value) => { setEmail(value); clearFieldError("email"); }} textContentType="emailAddress" value={email} />
          <FloatingLabelInput
            autoCapitalize="none"
            autoComplete={isRegistering ? "new-password" : "current-password"}
            containerStyle={styles.fieldSpacing}
            editable={!busy}
            errorText={fieldErrors.password}
            helperText={isRegistering ? "At least 6 characters" : undefined}
            label="Password"
            onChangeText={(value) => { setPassword(value); clearFieldError("password"); }}
            onSubmitEditing={isRegistering ? undefined : () => void handleSubmit()}
            returnKeyType={isRegistering ? "next" : "done"}
            rightAccessory={<PasswordVisibilityButton disabled={busy} visible={showPassword} onPress={() => setShowPassword((current) => !current)} />}
            secureTextEntry={!showPassword}
            textContentType={isRegistering ? "newPassword" : "password"}
            value={password}
          />
          {isRegistering ? <FloatingLabelInput autoCapitalize="none" autoComplete="new-password" containerStyle={styles.fieldSpacing} editable={!busy} errorText={fieldErrors.confirmPassword} label="Confirm password" onChangeText={(value) => { setConfirmPassword(value); clearFieldError("confirmPassword"); }} onSubmitEditing={() => void handleSubmit()} returnKeyType="done" rightAccessory={<PasswordVisibilityButton disabled={busy} visible={showConfirmPassword} onPress={() => setShowConfirmPassword((current) => !current)} />} secureTextEntry={!showConfirmPassword} textContentType="newPassword" value={confirmPassword} /> : null}

          {!isRegistering ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void handlePasswordReset()} style={({ pressed }) => [styles.forgotButton, pressed && { backgroundColor: colors.surfacePressed }, busy && styles.disabled]}><Text style={[styles.forgotText, { color: colors.primary }]}>{isRecovering ? "Sending…" : "Forgot password?"}</Text></Pressable> : null}

          {notice ? <Text accessibilityLiveRegion="polite" accessibilityRole={notice.tone === "error" ? "alert" : "text"} style={[styles.notice, { backgroundColor: notice.tone === "error" ? colors.dangerSoft : colors.successSoft, color: notice.tone === "error" ? colors.danger : colors.success }]}>{notice.text}</Text> : null}

          <Pressable accessibilityLabel={isRegistering ? "Create account" : "Sign in"} accessibilityRole="button" accessibilityState={{ busy: isSubmitting, disabled: busy }} disabled={busy} onPress={() => void handleSubmit()} style={({ pressed }) => [styles.primaryButton, { backgroundColor: pressed ? colors.primaryPressed : colors.primary }, busy && styles.disabled]}>
            {isSubmitting ? <ActivityIndicator color={colors.textInverse} /> : <Text style={[styles.primaryButtonText, { color: colors.textInverse }]}>{isRegistering ? "Create account" : "Sign in"}</Text>}
          </Pressable>
        </View>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

function friendlyAuthError(message: string, registering: boolean) {
  const normalized = message.toLowerCase();
  if (normalized.includes("invalid login credentials")) return "The email or password is incorrect. Check both and try again, or choose Forgot password.";
  if (normalized.includes("email not confirmed")) return "Confirm your email before signing in.";
  if (normalized.includes("already registered") || normalized.includes("already exists")) return "An account already exists for this email. Sign in instead, or choose Forgot password.";
  if (normalized.includes("password") && normalized.includes("character")) return "Use a stronger password with at least 6 characters.";
  if (normalized.includes("rate") || normalized.includes("too many")) return "Too many attempts. Wait a moment and try again.";
  return registering ? "We couldn’t create your account. Check your details and try again." : "We couldn’t sign you in. Check your details and try again.";
}

function ModeButton({ active, disabled, label, onPress }: { active: boolean; disabled: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="tab" accessibilityState={{ disabled, selected: active }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.modeButton, { backgroundColor: active ? colors.surface : "transparent", borderColor: active ? colors.border : "transparent" }, pressed && { backgroundColor: colors.surfacePressed }, disabled && styles.disabled]}><Text style={[styles.modeText, { color: active ? colors.primary : colors.textMuted }]}>{label}</Text></Pressable>;
}

function PasswordVisibilityButton({ disabled, visible, onPress }: { disabled: boolean; visible: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityLabel={visible ? "Hide password" : "Show password"} accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.visibilityButton, pressed && { backgroundColor: colors.surfacePressed }, disabled && styles.disabled]}><Text style={[styles.visibilityText, { color: colors.primary }]}>{visible ? "Hide" : "Show"}</Text></Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing[5] },
  page: { alignSelf: "center", maxWidth: 430, width: "100%" },
  brandRow: { alignItems: "center", flexDirection: "row", gap: spacing[3], marginBottom: spacing[6] },
  brandMark: { alignItems: "center", borderRadius: radius.md, height: 48, justifyContent: "center", width: 48 },
  brandMarkText: { fontSize: 16, fontWeight: "700", letterSpacing: 0.5 },
  brandCopy: { flex: 1, gap: 2 },
  productName: { fontSize: 18, fontWeight: "600" },
  brandDescription: { fontSize: 13, lineHeight: 18 },
  panel: { borderRadius: radius.lg, borderWidth: 1, padding: spacing[5] },
  title: { fontSize: 28, fontWeight: "600", letterSpacing: -0.4 },
  subtitle: { fontSize: 15, lineHeight: 22, marginTop: spacing[2] },
  modeSwitch: { borderRadius: radius.md, flexDirection: "row", gap: spacing[1], marginBottom: spacing[3], marginTop: spacing[5], padding: spacing[1] },
  modeButton: { alignItems: "center", borderRadius: 12, borderWidth: 1, flex: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: spacing[2] },
  modeText: { fontSize: 14, fontWeight: "500" },
  fieldSpacing: { marginTop: spacing[3] },
  visibilityButton: { alignItems: "center", borderRadius: radius.sm, justifyContent: "center", minHeight: 44, minWidth: 58, paddingHorizontal: spacing[2] },
  visibilityText: { fontSize: 13, fontWeight: "600" },
  forgotButton: { alignItems: "center", alignSelf: "flex-end", borderRadius: radius.sm, justifyContent: "center", marginTop: spacing[2], minHeight: 44, paddingHorizontal: spacing[2] },
  forgotText: { fontSize: 13, fontWeight: "600" },
  notice: { borderRadius: radius.sm, fontSize: 14, lineHeight: 20, marginTop: spacing[3], padding: spacing[3] },
  primaryButton: { alignItems: "center", borderRadius: radius.md, justifyContent: "center", marginTop: spacing[4], minHeight: 52, paddingHorizontal: spacing[4] },
  primaryButtonText: { fontSize: 16, fontWeight: "600" },
  disabled: { opacity: 0.55 },
});
