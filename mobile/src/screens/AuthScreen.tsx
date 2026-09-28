import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { loginUser, registerUser } from '../services/authService';
import { colors } from '../theme/colors';

type AuthMode = 'login' | 'register';

export function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const isRegistering = mode === 'register';

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setMessage(null);
  }

  async function handleSubmit() {
    const trimmedEmail = email.trim();
    const trimmedUsername = username.trim();

    if (!trimmedEmail || !password || (isRegistering && !trimmedUsername)) {
      setMessage('Please fill in all required fields.');
      return;
    }

    if (isRegistering && password !== confirmPassword) {
      setMessage('Password and confirmation password do not match.');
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
      setMessage('Account created. Please check your email to confirm your account.');
      return;
    }

    setPassword('');
    setConfirmPassword('');
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.root}
    >
      <View style={styles.panel}>
        <View style={styles.brandIcon}>
          <Ionicons name="sparkles-outline" size={26} color={colors.primary} />
        </View>
        <Text style={styles.title}>AI Personal Management</Text>
        <Text style={styles.subtitle}>Sign in to manage your finance, schedule, and goals.</Text>

        <View style={styles.modeSwitch}>
          <Pressable
            accessibilityRole="button"
            onPress={() => switchMode('login')}
            style={[styles.modeButton, !isRegistering && styles.modeButtonActive]}
          >
            <Text style={[styles.modeText, !isRegistering && styles.modeTextActive]}>Login</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => switchMode('register')}
            style={[styles.modeButton, isRegistering && styles.modeButtonActive]}
          >
            <Text style={[styles.modeText, isRegistering && styles.modeTextActive]}>
              Register
            </Text>
          </Pressable>
        </View>

        {isRegistering ? (
          <TextInput
            autoCapitalize="words"
            onChangeText={setUsername}
            placeholder="Username"
            placeholderTextColor={colors.mutedText}
            style={styles.input}
            value={username}
          />
        ) : null}

        <TextInput
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          onChangeText={setEmail}
          placeholder="Email"
          placeholderTextColor={colors.mutedText}
          style={styles.input}
          value={email}
        />

        <TextInput
          autoCapitalize="none"
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor={colors.mutedText}
          secureTextEntry
          style={styles.input}
          value={password}
        />

        {isRegistering ? (
          <TextInput
            autoCapitalize="none"
            onChangeText={setConfirmPassword}
            placeholder="Confirm password"
            placeholderTextColor={colors.mutedText}
            secureTextEntry
            style={styles.input}
            value={confirmPassword}
          />
        ) : null}

        {message ? <Text style={styles.message}>{message}</Text> : null}

        <Pressable
          accessibilityRole="button"
          disabled={isSubmitting}
          onPress={handleSubmit}
          style={({ pressed }) => [
            styles.primaryButton,
            (pressed || isSubmitting) && styles.primaryButtonPressed,
          ]}
        >
          {isSubmitting ? (
            <ActivityIndicator color={colors.surface} />
          ) : (
            <Text style={styles.primaryButtonText}>{isRegistering ? 'Create account' : 'Login'}</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: colors.background,
  },
  panel: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    padding: 22,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  brandIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderRadius: 8,
    backgroundColor: colors.primarySoft,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 8,
    color: colors.mutedText,
    fontSize: 15,
    lineHeight: 22,
  },
  modeSwitch: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 24,
    marginBottom: 16,
    padding: 4,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  modeButton: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  modeButtonActive: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeText: {
    color: colors.mutedText,
    fontSize: 15,
    fontWeight: '600',
  },
  modeTextActive: {
    color: colors.primary,
  },
  input: {
    minHeight: 48,
    marginTop: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    color: colors.text,
    backgroundColor: colors.surface,
    fontSize: 16,
  },
  message: {
    marginTop: 14,
    color: colors.accent,
    fontSize: 14,
    lineHeight: 20,
  },
  primaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  primaryButtonPressed: {
    opacity: 0.78,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: '700',
  },
});
