import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ScreenContainer } from '../components/ScreenContainer';
import { useAuth } from '../context/AuthContext';
import { logoutUser } from '../services/authService';
import { colors } from '../theme/colors';

export function SettingsScreen() {
  const { user, username } = useAuth();

  return (
    <ScreenContainer>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <Text style={styles.label}>Username</Text>
        <Text style={styles.value}>{username ?? 'Not set'}</Text>
        <Text style={styles.label}>Email</Text>
        <Text style={styles.value}>{user?.email ?? 'Not available'}</Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={logoutUser}
        style={({ pressed }) => [styles.logoutButton, pressed && styles.logoutButtonPressed]}
      >
        <Text style={styles.logoutText}>Logout</Text>
      </Pressable>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  section: {
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    marginBottom: 16,
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  label: {
    marginTop: 10,
    color: colors.mutedText,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  value: {
    marginTop: 4,
    color: colors.text,
    fontSize: 16,
  },
  logoutButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  logoutButtonPressed: {
    opacity: 0.75,
  },
  logoutText: {
    color: colors.accent,
    fontSize: 16,
    fontWeight: '700',
  },
});
