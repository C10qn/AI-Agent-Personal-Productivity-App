import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";

import { FloatingLabelInput } from "../../components/inputs/FloatingLabelInput";
import type { UserProfile } from "../../lib/agentApi";
import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/tokens";

type Props = {
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  calendarSyncError: string | null;
  calendarSyncing: boolean;
  saving: boolean;
  onSave: (input: Partial<Omit<UserProfile, "email">>) => void;
  onSyncCalendar: () => void;
  onLogout: () => void;
};

type Form = Omit<UserProfile, "email">;

function makeForm(profile: UserProfile): Form {
  const { email: _email, ...form } = profile;
  return form;
}

function toSaveInput(form: Form): Partial<Omit<UserProfile, "email">> {
  return {
    ...form,
    displayName: form.displayName.trim(),
    universityName: form.universityName?.trim() || null,
    programme: form.programme?.trim() || null,
    country: form.country?.trim() || null,
    stateRegion: form.stateRegion?.trim() || null,
    city: form.city?.trim() || null,
    occupation: form.occupation?.trim() || null,
  };
}

/** A shared, centred settings page for both desktop web and mobile. */
export function ProfileScreen({ profile, loading, error, calendarSyncError, calendarSyncing, saving, onSave, onSyncCalendar, onLogout }: Props) {
  const [form, setForm] = useState<Form | null>(profile ? makeForm(profile) : null);
  const lastAttemptedSignature = useRef<string | null>(null);
  const { colors } = useTheme();

  useEffect(() => {
    if (profile) setForm(makeForm(profile));
  }, [profile]);

  const saveInput = useMemo(() => form ? toSaveInput(form) : null, [form]);
  const saveSignature = saveInput ? JSON.stringify(saveInput) : null;
  const persistedSignature = profile ? JSON.stringify(toSaveInput(makeForm(profile))) : null;
  const hasUnsavedChanges = saveSignature !== persistedSignature;

  useEffect(() => {
    if (!saveInput || !saveSignature) return;

    if (!hasUnsavedChanges) {
      lastAttemptedSignature.current = saveSignature;
      return;
    }

    if (saving || (error && lastAttemptedSignature.current === saveSignature)) return;

    const timer = setTimeout(() => {
      lastAttemptedSignature.current = saveSignature;
      onSave(saveInput);
    }, 650);

    return () => clearTimeout(timer);
  }, [error, hasUnsavedChanges, onSave, saveInput, saveSignature, saving]);

  if (loading || !form || !profile) {
    return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /><Text style={[styles.helper, { color: colors.textMuted }]}>Loading your profile…</Text></View>;
  }

  const update = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => current ? { ...current, [key]: value } : current);
  const updatePositiveAmount = (key: "monthlySalary" | "monthlySpendingTarget", value: string) => {
    const normalized = value.replace(/[^0-9.]/g, "");
    const amount = Number(normalized);
    update(key, normalized !== "" && Number.isFinite(amount) && amount > 0 ? amount : null);
  };
  const updatePayday = (value: string) => {
    const normalized = value.replace(/\D/g, "").slice(0, 2);
    update("incomePayday", Math.min(31, Math.max(1, Number(normalized) || 1)));
  };
  const saveStatus = error ? "Not saved" : saving || hasUnsavedChanges ? "Saving…" : "Saved";
  const saveStatusColor = error ? colors.danger : saving || hasUnsavedChanges ? colors.textMuted : colors.success;

  return <ScrollView contentContainerStyle={[styles.scroll, { backgroundColor: colors.background }]} keyboardShouldPersistTaps="handled">
    <View style={styles.page}>
      <View style={styles.identity}>
        <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}><Text style={[styles.avatarText, { color: colors.primary }]}>{form.displayName.slice(0, 1).toUpperCase()}</Text></View>
        <View style={styles.identityText}><Text style={[styles.name, { color: colors.text }]}>{form.displayName}</Text><Text style={[styles.email, { color: colors.textMuted }]}>{profile.email}</Text></View>
        <Text accessibilityLiveRegion="polite" style={[styles.saveStatus, { color: saveStatusColor }]}>{saveStatus}</Text>
      </View>

      {error ? <Text style={[styles.error, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{error}</Text> : null}
      <Section title="Personal context">
        <ProfileGroup title="About you">
          <Field label="Display name" value={form.displayName} onChangeText={(value) => update("displayName", value)} />
          <Field label="Occupation" value={form.occupation ?? ""} onChangeText={(value) => update("occupation", value || null)} />
          <Field label="Age" keyboardType="decimal-pad" value={form.age === null ? "" : String(form.age)} onChangeText={(value) => update("age", value === "" ? null : Number(value.replace(/\D/g, "")) || null)} />
        </ProfileGroup>
        <ProfileGroup title="Study">
          <Field label="University" value={form.universityName ?? ""} onChangeText={(value) => update("universityName", value || null)} />
          <Field label="Programme or course" value={form.programme ?? ""} onChangeText={(value) => update("programme", value || null)} />
        </ProfileGroup>
        <ProfileGroup title="Location" last>
          <Field label="Country" value={form.country ?? ""} onChangeText={(value) => update("country", value || null)} />
          <Field label="State or region" value={form.stateRegion ?? ""} onChangeText={(value) => update("stateRegion", value || null)} />
          <Field label="City" value={form.city ?? ""} onChangeText={(value) => update("city", value || null)} />
        </ProfileGroup>
      </Section>

      <Section title="Finance">
        <Field
          autoCapitalize="characters"
          label="Currency code"
          maxLength={3}
          value={form.preferredCurrency}
          onChangeText={(value) => update("preferredCurrency", value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3))}
        />
        <Field
          label={`Monthly salary (${form.preferredCurrency})`}
          keyboardType="decimal-pad"
          value={form.monthlySalary === null ? "" : String(form.monthlySalary)}
          onChangeText={(value) => updatePositiveAmount("monthlySalary", value)}
        />
        <Field
          label="Payday (day of month)"
          keyboardType="decimal-pad"
          maxLength={2}
          value={String(form.incomePayday)}
          onChangeText={updatePayday}
        />
        <Field
          label={`Monthly spending target (${form.preferredCurrency})`}
          keyboardType="decimal-pad"
          value={form.monthlySpendingTarget === null ? "" : String(form.monthlySpendingTarget)}
          onChangeText={(value) => updatePositiveAmount("monthlySpendingTarget", value)}
        />
      </Section>

      <Section title="Planning defaults">
        <ChoiceRow label="Default task duration" value={`${form.defaultTaskDurationMinutes} minutes`} values={[30, 60, 90, 120]} selected={form.defaultTaskDurationMinutes} onSelect={(value) => update("defaultTaskDurationMinutes", value)} />
        <ChoiceRow label="Default reminder" value={form.defaultReminderMinutes === 0 ? "At the time" : `${form.defaultReminderMinutes} minutes before`} values={[0, 15, 30, 60]} selected={form.defaultReminderMinutes} onSelect={(value) => update("defaultReminderMinutes", value)} />
      </Section>

      <Section title="Calendar">
        {Platform.OS === "web"
          ? <InfoRow label="Calendar sync" description="Device calendar sync is available in the mobile app." />
          : <>
            <ToggleRow label="Sync upcoming events" description="Syncs when the app opens or returns to the foreground." value={form.calendarSyncEnabled} onChange={(value) => update("calendarSyncEnabled", value)} />
            {form.calendarSyncEnabled ? <Pressable accessibilityLabel="Sync calendar now" disabled={calendarSyncing || saving} onPress={onSyncCalendar} style={({ pressed }) => [styles.calendarSyncButton, { backgroundColor: colors.primarySoft, borderColor: colors.primary }, pressed && styles.logoutPressed, (calendarSyncing || saving) && styles.disabled]}><Text style={[styles.calendarSyncButtonText, { color: colors.primary }]}>{calendarSyncing ? "Syncing…" : "Sync now"}</Text></Pressable> : null}
          </>}
        {calendarSyncError ? <Text accessibilityLiveRegion="polite" style={[styles.calendarError, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{calendarSyncError}</Text> : null}
      </Section>

      <Pressable accessibilityLabel="Log out" disabled={saving} onPress={onLogout} style={({ pressed }) => [styles.logoutButton, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }, pressed && styles.logoutPressed, saving && styles.disabled]}><Text style={[styles.logoutText, { color: colors.danger }]}>Log out</Text></Pressable>
    </View>
  </ScrollView>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return <View style={styles.section}><Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{title}</Text><View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>{children}</View></View>;
}

function ProfileGroup({ title, last = false, children }: { title: string; last?: boolean; children: React.ReactNode }) {
  const { colors } = useTheme();
  return <View style={[styles.profileGroup, !last && { borderBottomColor: colors.border, borderBottomWidth: 1 }]}><Text style={[styles.profileGroupTitle, { color: colors.textMuted }]}>{title}</Text>{children}</View>;
}

function Field({ label, keyboardType = "default", autoCapitalize = "words", maxLength, value, onChangeText }: { label: string; keyboardType?: "default" | "decimal-pad"; autoCapitalize?: "none" | "sentences" | "words" | "characters"; maxLength?: number; value: string; onChangeText: (value: string) => void }) {
  const numeric = keyboardType === "decimal-pad";
  return <View style={styles.field}><FloatingLabelInput autoCapitalize={autoCapitalize} inputMode={numeric ? "decimal" : "text"} keyboardType={keyboardType} label={label} maxLength={maxLength} onChangeText={onChangeText} value={value} /></View>;
}

function ChoiceRow<T extends string | number>({ label, value, values, selected, onSelect, labelForValue = String }: { label: string; value: string; values: T[]; selected: T; onSelect: (value: T) => void; labelForValue?: (value: T) => string }) {
  const { colors } = useTheme();
  return <View style={[styles.choiceRow, { borderBottomColor: colors.border }]}><View style={styles.choiceHeader}><Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text><Text style={[styles.value, { color: colors.textMuted }]}>{value}</Text></View><View style={styles.choices}>{values.map((option) => <Pressable key={String(option)} onPress={() => onSelect(option)} style={[styles.choice, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }, selected === option && { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}><Text style={[styles.choiceText, { color: colors.textMuted }, selected === option && { color: colors.primary }]}>{labelForValue(option)}</Text></Pressable>)}</View></View>;
}

function ToggleRow({ label, description, value, onChange }: { label: string; description: string; value: boolean; onChange: (value: boolean) => void }) {
  const { colors } = useTheme();
  return <View style={[styles.toggleRow, { borderBottomColor: colors.border }]}><View style={styles.toggleCopy}><Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text><Text style={[styles.description, { color: colors.textMuted }]}>{description}</Text></View><Switch accessibilityLabel={label} onValueChange={onChange} thumbColor={colors.surface} trackColor={{ false: colors.border, true: colors.primary }} value={value} /></View>;
}

function InfoRow({ label, description }: { label: string; description: string }) {
  const { colors } = useTheme();
  return <View style={[styles.infoRow, { borderBottomColor: colors.border }]}><Text style={[styles.rowLabel, { color: colors.text }]}>{label}</Text><Text style={[styles.description, { color: colors.textMuted }]}>{description}</Text></View>;
}

const styles = StyleSheet.create({
  center: { alignItems: "center", flex: 1, gap: 10, justifyContent: "center" },
  helper: { color: "#64748b", fontSize: 14 },
  scroll: { flexGrow: 1, padding: spacing[4] },
  page: { alignSelf: "center", maxWidth: 680, paddingBottom: spacing[10], width: "100%" },
  identity: { alignItems: "center", flexDirection: "row", gap: spacing[3], marginBottom: spacing[6], paddingHorizontal: spacing[1] },
  avatar: { alignItems: "center", borderRadius: radius.lg, height: 48, justifyContent: "center", width: 48 },
  avatarText: { fontSize: 20, fontWeight: "600" },
  identityText: { flex: 1 }, name: { fontSize: 20, fontWeight: "600" }, email: { fontSize: 14, marginTop: 2 }, saveStatus: { fontSize: 13, fontWeight: "500" },
  error: { borderRadius: radius.sm, marginBottom: spacing[4], padding: spacing[3] },
  section: { marginBottom: spacing[6] }, sectionTitle: { fontSize: 15, fontWeight: "600", marginBottom: spacing[2] },
  sectionCard: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  profileGroup: { paddingTop: spacing[3] }, profileGroupTitle: { fontSize: 13, fontWeight: "500", paddingBottom: spacing[1], paddingHorizontal: spacing[4] },
  field: { paddingBottom: spacing[2], paddingHorizontal: spacing[4], paddingTop: spacing[2] }, rowLabel: { fontSize: 15, fontWeight: "500" }, description: { fontSize: 13, lineHeight: 18, marginTop: 3 },
  input: { backgroundColor: "#f8fafc", borderColor: "#dbe4f0", borderRadius: 10, borderWidth: 1, color: "#0f172a", fontSize: 16, minHeight: 44, paddingHorizontal: 12 },
  choiceRow: { borderBottomWidth: StyleSheet.hairlineWidth, gap: spacing[3], padding: spacing[4] }, choiceHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, value: { fontSize: 13 }, choices: { flexDirection: "row", flexWrap: "wrap", gap: spacing[2] }, choice: { alignItems: "center", borderRadius: radius.sm, borderWidth: 1, justifyContent: "center", minHeight: 40, paddingHorizontal: spacing[3] }, choiceText: { fontSize: 13, fontWeight: "500" },
  toggleRow: { alignItems: "center", borderBottomColor: "#e2e8f0", borderBottomWidth: 1, flexDirection: "row", gap: 14, justifyContent: "space-between", padding: 16 }, toggleCopy: { flex: 1 },
  infoRow: { borderBottomColor: "#e2e8f0", borderBottomWidth: 1, gap: 3, padding: 16 },
  calendarError: { borderRadius: 10, margin: 12, padding: 12 },
  calendarSyncButton: { alignItems: "center", borderRadius: 10, borderWidth: 1, margin: 12, minHeight: 42, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 10 },
  calendarSyncButtonText: { fontSize: 14, fontWeight: "600" },
  disabled: { opacity: 0.6 },
  logoutButton: { alignItems: "center", borderRadius: radius.sm, borderWidth: 1, marginTop: spacing[4], minHeight: 48, justifyContent: "center", paddingVertical: spacing[3] }, logoutPressed: { opacity: 0.74 }, logoutText: { fontSize: 15, fontWeight: "600" },
});
