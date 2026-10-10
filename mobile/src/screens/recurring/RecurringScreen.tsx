import { Pressable, StyleSheet, Text, View } from "react-native";

import type { RecurringPlan } from "../../lib/agentApi";
import { formatDate, repeatLabel } from "../../utils/date";

type RecurringScreenProps = { plans: RecurringPlan[]; error: string | null; onCreate: () => void };

export function RecurringScreen({ plans, error, onCreate }: RecurringScreenProps) {
  const active = plans.filter((plan) => plan.status === "active");
  const paused = plans.filter((plan) => plan.status === "paused");
  return <View style={styles.content}><View style={styles.header}><Text style={styles.title}>Recurring plans</Text><Pressable onPress={onCreate} style={styles.add}><Text style={styles.addText}>+ Add</Text></Pressable></View>{error && <Text style={styles.error}>{error}</Text>}{active.length === 0 && paused.length === 0 && !error ? <Text style={styles.empty}>No recurring activities yet.</Text> : <><Text style={styles.section}>Active</Text>{active.map((plan) => <PlanCard key={plan.id} plan={plan} />)}{paused.length > 0 && <><Text style={styles.section}>Paused</Text>{paused.map((plan) => <PlanCard key={plan.id} plan={plan} />)}</>}</>}</View>;
}

function PlanCard({ plan }: { plan: RecurringPlan }) { const paused = plan.status === "paused"; return <Pressable style={[styles.card, paused && styles.paused]}><View style={styles.cardHeader}><View><Text style={styles.cardTitle}>{plan.title}</Text><Text style={styles.muted}>{repeatLabel(plan.frequency)} · Starts {formatDate(plan.starts_at)}</Text></View><Pressable accessibilityLabel={`Manage ${plan.title}`} hitSlop={8}><Text style={styles.more}>•••</Text></Pressable></View><Text style={styles.status}>{paused ? "Paused" : "Active"}</Text></Pressable>; }

const styles = StyleSheet.create({ content: { gap: 12, padding: 18 }, header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, title: { color: "#0f172a", fontSize: 19, fontWeight: "800" }, add: { backgroundColor: "#2563eb", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 }, addText: { color: "#fff", fontWeight: "800" }, section: { color: "#0f172a", fontSize: 19, fontWeight: "800", marginTop: 4 }, error: { backgroundColor: "#fff0f0", borderRadius: 12, color: "#a12929", padding: 13 }, empty: { backgroundColor: "#fff", borderRadius: 16, color: "#64748b", padding: 16 }, card: { backgroundColor: "#fff", borderColor: "#e2e8f0", borderRadius: 20, borderWidth: 1, gap: 12, padding: 16 }, paused: { opacity: .68 }, cardHeader: { flexDirection: "row", justifyContent: "space-between" }, cardTitle: { color: "#0f172a", fontSize: 17, fontWeight: "700" }, muted: { color: "#64748b", fontSize: 14, marginTop: 3 }, more: { color: "#64748b", fontSize: 16, fontWeight: "800" }, status: { color: "#0891b2", fontWeight: "800" }, });
