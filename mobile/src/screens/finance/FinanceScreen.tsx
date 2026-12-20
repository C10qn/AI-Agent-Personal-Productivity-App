import { useEffect, useMemo, useState } from "react";
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { addSavingsGoalContribution, createFinancialTransaction, createSavingsGoal, deleteSavingsGoal, getTransactionCoachAdvice, loadSavingsGoalContributions, loadSavingsGoals, updateFinancialTransaction, updateSavingsGoal, type DashboardReminder, type FinanceSummary, type FinancialTransaction, type SavingsGoal, type SavingsGoalContribution } from "../../lib/agentApi";
import { DateTimeField } from "../../components/inputs/DateTimeField";
import { FloatingLabelInput } from "../../components/inputs/FloatingLabelInput";
import { ModalBackdrop } from "../../components/feedback/ModalBackdrop";
import { EdgeSwipeBack } from "../../components/layout/EdgeSwipeBack";
import { useTheme } from "../../theme/ThemeProvider";
import { radius, spacing } from "../../theme/tokens";
import { userErrorMessage } from "../../utils/errorMessages";
const savingsGoalIcon = require("../../../icons/saving_goals.png");
const addIcon = require("../../../icons/add.png");
type ViewName = "overview" | "transactions" | "goals" | "goal";
type Form = {
    type: "income" | "expense";
    title: string;
    amount: string;
    category: string;
    date: string;
    notes: string;
};
type TransactionFieldErrors = Partial<Record<"title" | "amount" | "date", string>>;
type GoalFieldErrors = Partial<Record<"title" | "target" | "monthly", string>>;
const categories = ["Food", "Transport", "Bills", "Personal", "Other"];
const transactionCategoryIcons = {
    Food: { light: require("../../../icons/food.png"), dark: require("../../../icons/food_darkmode.png") },
    Transport: { light: require("../../../icons/transport.png"), dark: require("../../../icons/transport_darkmode.png") },
    Bills: { light: require("../../../icons/bill.png"), dark: require("../../../icons/bill_darkmode.png") },
    Personal: { light: require("../../../icons/personal.png"), dark: require("../../../icons/personal_darkmode.png") },
    Other: { light: require("../../../icons/others.png"), dark: require("../../../icons/others_darkmode.png") },
    // Existing records retain a meaningful icon after the category simplification.
    Rent: { light: require("../../../icons/bill.png"), dark: require("../../../icons/bill_darkmode.png") },
    Study: { light: require("../../../icons/personal.png"), dark: require("../../../icons/personal_darkmode.png") },
    Shopping: { light: require("../../../icons/personal.png"), dark: require("../../../icons/personal_darkmode.png") },
    Health: { light: require("../../../icons/personal.png"), dark: require("../../../icons/personal_darkmode.png") },
} as const;
const money = (amount: number | string, currency?: string) => `${currency ? `${currency} ` : ""}${Number(amount).toLocaleString("en-MY", { maximumFractionDigits: 2 })}`;
const today = () => new Date().toISOString().slice(0, 10);
/** Accept a currency value only: whole digits plus an optional two-decimal fraction. */
const sanitizeMoneyInput = (value: string) => {
    const cleaned = value.replace(/[^0-9.]/g, "");
    const [whole = "", ...decimalParts] = cleaned.split(".");
    if (!decimalParts.length) return whole;
    return `${whole}.${decimalParts.join("").slice(0, 2)}`;
};
type TransactionPeriod = "month" | "year";
const malaysiaDateFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" });
const malaysiaDateKey = (value: string | Date) => {
    const parts = malaysiaDateFormatter.formatToParts(new Date(value));
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
};
const monthKey = (date = new Date()) => malaysiaDateKey(date).slice(0, 7);
const shiftPeriod = (period: TransactionPeriod, key: string, direction: -1 | 1) => {
    if (period === "year") return String(Number(key) + direction);
    const date = new Date(`${key}-01T12:00:00`);
    date.setMonth(date.getMonth() + direction);
    return monthKey(date);
};
const periodTitle = (period: TransactionPeriod, key: string) => period === "year" ? key : new Date(`${key}-01T12:00:00`).toLocaleDateString("en-MY", { month: "long", year: "numeric" });
const transactionMatchesPeriod = (transaction: FinancialTransaction, period: TransactionPeriod, key: string) => malaysiaDateKey(transaction.occurred_at).slice(0, period === "month" ? 7 : 4) === key;
type Props = {
    accessToken: string;
    finance: FinanceSummary | null;
    transactions: FinancialTransaction[];
    error: string | null;
    onRefresh: () => Promise<void>;
    onCoachAdvice: (advice: string) => void;
    onNotice?: (message: string) => void;
    upcomingPayment?: DashboardReminder | null;
    onOpenCoach?: (prompt?: string) => void;
};
/** Owns the Finance feature flow while App owns authentication and shared data refresh. */
export function FinanceScreen({ accessToken, finance, transactions, error, onRefresh, onCoachAdvice, onNotice, upcomingPayment = null, onOpenCoach }: Props) {
    const { colors } = useTheme();
    const [page, setPage] = useState<ViewName>("overview");
    const [goals, setGoals] = useState<SavingsGoal[]>([]);
    const [selectedGoal, setSelectedGoal] = useState<SavingsGoal | null>(null);
    const [filter, setFilter] = useState("All");
    const [search, setSearch] = useState("");
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [goalVisible, setGoalVisible] = useState(false);
    const [goalTitle, setGoalTitle] = useState("");
    const [goalTarget, setGoalTarget] = useState("");
    const [goalMonthly, setGoalMonthly] = useState("");
    const [goalErrors, setGoalErrors] = useState<GoalFieldErrors>({});
    const [goalSubmitError, setGoalSubmitError] = useState<string | null>(null);
    const [transactionVisible, setTransactionVisible] = useState(false);
    const [editing, setEditing] = useState<FinancialTransaction | null>(null);
    const [form, setForm] = useState<Form>({ type: "expense", title: "", amount: "", category: "", date: today(), notes: "" });
    const [transactionErrors, setTransactionErrors] = useState<TransactionFieldErrors>({});
    const [transactionSubmitError, setTransactionSubmitError] = useState<string | null>(null);
    const [addMoneyVisible, setAddMoneyVisible] = useState(false);
    const [editGoalVisible, setEditGoalVisible] = useState(false);
    const [deleteGoalVisible, setDeleteGoalVisible] = useState(false);
    const [addMoney, setAddMoney] = useState(0);
    const [contributionNote, setContributionNote] = useState("");
    const [goalHistory, setGoalHistory] = useState<SavingsGoalContribution[]>([]);
    const [goalHistoryLoading, setGoalHistoryLoading] = useState(false);
    const refreshGoals = async () => {
        const nextGoals = await loadSavingsGoals(accessToken);
        setGoals(nextGoals);
        return nextGoals;
    };
    useEffect(() => { void refreshGoals().catch(() => setActionError("We couldn’t load your savings goals. Reopen Money to try again.")); }, [accessToken]);
    const preferredCurrency = finance?.preferences.currency ?? "MYR";
    const total = finance?.month.totalsByCurrency.find((item) => item.currency === preferredCurrency)
        ?? finance?.month.totalsByCurrency[0];
        const spendingByCategory = useMemo(() => {
            const startMs = finance?.month.start ? new Date(finance.month.start).getTime() : null;
            const totals = new Map<string, number>();
            transactions.filter((transaction) => transaction.transaction_type === "expense" && (startMs === null || new Date(transaction.occurred_at).getTime() >= startMs)).forEach((transaction) => {
            const category = transaction.category || "Other";
            totals.set(category, (totals.get(category) ?? 0) + Number(transaction.amount));
        });
        return [...totals.entries()].map(([category, amount]) => ({ category, amount })).sort((left, right) => right.amount - left.amount);
    }, [finance?.month.start, transactions]);
    const act = async (action: () => Promise<unknown>, after?: () => void, onError?: (message: string) => void) => { setBusy(true); setActionError(null); try {
        await action();
        await Promise.all([onRefresh(), refreshGoals()]);
        after?.();
    }
    catch (cause) {
        const message = userErrorMessage(cause, "Your change could not be saved.");
        if (onError) onError(message); else setActionError(message);
    }
    finally {
        setBusy(false);
    } };
    const updateTransactionForm = (next: Form) => { setForm(next); setTransactionErrors({}); setTransactionSubmitError(null); };
    const openTransaction = (transaction?: FinancialTransaction) => { setActionError(null); setTransactionErrors({}); setTransactionSubmitError(null); setEditing(transaction ?? null); setForm(transaction ? { type: transaction.transaction_type, title: transaction.title, amount: String(transaction.amount), category: transaction.category ?? "", date: malaysiaDateKey(transaction.occurred_at), notes: transaction.notes ?? "" } : { type: "expense", title: "", amount: "", category: "", date: today(), notes: "" }); setTransactionVisible(true); };
    const saveTransaction = () => {
        const amount = Number(form.amount);
        const errors: TransactionFieldErrors = {};
        if (!form.title.trim()) errors.title = "Enter what this transaction was for.";
        if (!form.amount.trim() || !Number.isFinite(amount) || amount <= 0) errors.amount = "Enter an amount greater than 0.";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) errors.date = "Choose a valid date.";
        if (Object.keys(errors).length > 0) {
            setTransactionErrors(errors);
            setTransactionSubmitError("Please correct the highlighted fields before saving.");
            return;
        }
        setTransactionErrors({});
        setTransactionSubmitError(null);
        const data = { transactionType: form.type, title: form.title.trim(), amount, currency: editing?.currency ?? preferredCurrency, category: form.category || undefined, occurredAt: `${form.date}T12:00:00+08:00`, notes: form.notes || undefined };
        const notice = editing ? "Transaction updated" : "Transaction added";
        void act(async () => { if (editing) return updateFinancialTransaction(accessToken, editing.id, data); await createFinancialTransaction(accessToken, data); const advice = await getTransactionCoachAdvice(accessToken, { transactionType: data.transactionType, title: data.title, amount: data.amount, currency: data.currency }); if (advice) { onCoachAdvice(advice); Alert.alert("AI Agent suggestion", advice); } }, () => { setTransactionVisible(false); onNotice?.(notice); }, setTransactionSubmitError);
    };
    const clearGoalValidation = () => { setGoalErrors({}); setGoalSubmitError(null); };
    const saveGoal = () => {
        const targetAmount = Number(goalTarget);
        const monthlyContribution = goalMonthly ? Number(goalMonthly) : null;
        const errors: GoalFieldErrors = {};
        if (!goalTitle.trim()) errors.title = "Enter a goal name.";
        if (!goalTarget.trim() || !Number.isFinite(targetAmount) || targetAmount <= 0) errors.target = "Enter a target amount greater than 0.";
        if (monthlyContribution !== null && (!Number.isFinite(monthlyContribution) || monthlyContribution <= 0)) errors.monthly = "Enter a monthly amount greater than 0, or leave it blank.";
        if (Object.keys(errors).length > 0) {
            setGoalErrors(errors);
            setGoalSubmitError("Please correct the highlighted fields before saving.");
            return;
        }
        clearGoalValidation();
        void act(
            () => createSavingsGoal(accessToken, { title: goalTitle.trim(), targetAmount, currency: preferredCurrency, monthlyContribution }),
            () => { setGoalVisible(false); setGoalTitle(""); setGoalTarget(""); setGoalMonthly(""); onNotice?.("Savings goal created"); },
            setGoalSubmitError,
        );
    };
    const openNewGoal = () => {
        setActionError(null);
        setGoalTitle("");
        setGoalTarget("");
        setGoalMonthly("");
        clearGoalValidation();
        setGoalVisible(true);
    };
    const availableForGoal = selectedGoal
        ? finance?.allocation?.byCurrency.find((item) => item.currency === selectedGoal.currency)?.freeToUse
          ?? (finance?.profile?.currency === selectedGoal.currency ? finance.profile.availableBalance : 0)
        : 0;
    const selectGoal = (goal: SavingsGoal) => {
        setSelectedGoal(goal);
        setGoalHistory([]);
        setGoalHistoryLoading(true);
        setPage("goal");
        void loadSavingsGoalContributions(accessToken, goal.id)
            .then(setGoalHistory)
            .catch(() => setActionError("We couldn’t load your savings history. Close and reopen this goal to try again."))
            .finally(() => setGoalHistoryLoading(false));
    };
    const contribute = () => { if (!selectedGoal)
        return; const value = addMoney; if (!Number.isFinite(value) || value <= 0)
        return setActionError("Enter an amount greater than 0.");
        if (value > availableForGoal)
            return setActionError(`Only ${money(Math.max(0, availableForGoal), selectedGoal.currency)} is available to allocate.`);
        const goalId = selectedGoal.id;
        void act(() => addSavingsGoalContribution(accessToken, goalId, value, contributionNote.trim() || null), () => {
            setAddMoneyVisible(false); setAddMoney(0); setContributionNote("");
            onNotice?.("Money added to goal");
            void loadSavingsGoalContributions(accessToken, goalId).then(setGoalHistory);
            void refreshGoals().then((nextGoals) => setSelectedGoal(nextGoals.find((goal) => goal.id === goalId) ?? null));
        }); };
    const archiveSelectedGoal = () => {
        if (!selectedGoal || busy) return;
        void act(() => updateSavingsGoal(accessToken, selectedGoal.id, { status: "archived" }), () => {
            setSelectedGoal(null);
            setPage("goals");
            onNotice?.("Savings goal archived");
        });
    };
    const resumeSelectedGoal = () => {
        if (!selectedGoal || busy) return;
        const goalId = selectedGoal.id;
        void act(() => updateSavingsGoal(accessToken, goalId, { status: "active" }), () => {
            void refreshGoals().then((nextGoals) => setSelectedGoal(nextGoals.find((goal) => goal.id === goalId) ?? null));
            onNotice?.("Savings goal resumed");
        });
    };
    const openGoalEditor = () => {
        if (!selectedGoal) return;
        setGoalTitle(selectedGoal.title);
        setGoalTarget(String(selectedGoal.target_amount));
        setGoalMonthly(selectedGoal.monthly_contribution === null ? "" : String(selectedGoal.monthly_contribution));
        clearGoalValidation();
        setEditGoalVisible(true);
    };
    const saveGoalEdit = () => {
        if (!selectedGoal) return;
        const targetAmount = Number(goalTarget);
        const monthlyContribution = goalMonthly ? Number(goalMonthly) : null;
        const errors: GoalFieldErrors = {};
        if (!goalTitle.trim()) errors.title = "Enter a goal name.";
        if (!goalTarget.trim() || !Number.isFinite(targetAmount) || targetAmount < Number(selectedGoal.saved_amount)) errors.target = `Enter a target of at least ${money(selectedGoal.saved_amount, selectedGoal.currency)}.`;
        if (monthlyContribution !== null && (!Number.isFinite(monthlyContribution) || monthlyContribution <= 0)) errors.monthly = "Enter a monthly amount greater than 0, or leave it blank.";
        if (Object.keys(errors).length > 0) {
            setGoalErrors(errors);
            setGoalSubmitError("Please correct the highlighted fields before saving.");
            return;
        }
        clearGoalValidation();
        const goalId = selectedGoal.id;
        void act(
            () => updateSavingsGoal(accessToken, goalId, { title: goalTitle.trim(), targetAmount, monthlyContribution }),
            () => {
                setEditGoalVisible(false);
                onNotice?.("Savings goal updated");
                void refreshGoals().then((nextGoals) => setSelectedGoal(nextGoals.find((goal) => goal.id === goalId) ?? null));
            },
            setGoalSubmitError,
        );
    };
    const confirmGoalDeletion = () => {
        if (!selectedGoal || busy)
            return;
        setDeleteGoalVisible(true);
    };
    const deleteSelectedGoal = () => {
        if (!selectedGoal || busy)
            return;
        void act(
            () => deleteSavingsGoal(accessToken, selectedGoal.id),
            () => {
                setDeleteGoalVisible(false);
                setAddMoneyVisible(false);
                setAddMoney(0);
                setSelectedGoal(null);
                setPage("goals");
                onNotice?.("Savings goal deleted");
            },
        );
    };
    const overview = (
        <>
            <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
                {(error || actionError) && <Text style={[styles.error, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{actionError ?? error}</Text>}
                <View style={styles.header}><View /><Pressable accessibilityLabel="Add transaction" onPress={() => openTransaction()} style={({ pressed }) => [styles.addTransaction, { backgroundColor: pressed ? colors.primaryPressed : colors.primary }]}><Text style={[styles.addTransactionText, { color: colors.textInverse }]}>Add transaction</Text></Pressable></View>
                <View style={styles.grid}>
                    {finance?.profile && <FeaturedSummary label="Available balance" value={money(finance.profile.availableBalance, finance.profile.currency)} />}
                    <View style={styles.grid}>
                        {total?.income ? <Summary label="Income this month" value={money(total.income, total.currency)} positive /> : null}
                        {total ? <Summary label="Spent this month" value={money(total.expenses, total.currency)} /> : null}
                        {finance?.budget ? <Summary label="Budget left" value={`${finance.budget.remaining < 0 ? "−" : ""}${money(Math.abs(finance.budget.remaining), finance.budget.currency)}`} positive={finance.budget.remaining >= 0} negative={finance.budget.remaining < 0} /> : null}
                    </View>
                </View>
                <UpcomingPayment payment={upcomingPayment} />
                {total && (total.income || total.expenses || spendingByCategory.length > 0) ? <CashFlow total={total} spending={spendingByCategory} onMore={() => setPage("transactions")} /> : null}
                {onOpenCoach ? <Pressable accessibilityLabel="Review money with Coach" onPress={() => onOpenCoach("Review my finances this month. Explain what needs attention and suggest practical next steps.")} style={({ pressed }) => [styles.coachAction, { backgroundColor: pressed ? colors.surfacePressed : colors.primarySoft }]}><Text style={[styles.coachActionText, { color: colors.primary }]}>Review with Coach</Text></Pressable> : null}
                <Section title="Savings goals" link="See all →" onLink={() => setPage("goals")} />
                {finance?.savingsGoals.slice(0, 2).map((goal) => <GoalCard key={goal.id} goal={goal} onPress={() => { const actual = goals.find((item) => item.id === goal.id); if (actual) selectGoal(actual); }} />)}
                {finance?.savingsGoals.length === 0 && <Pressable onPress={openNewGoal} style={styles.empty}><Text style={styles.link}>+ Create a savings goal</Text></Pressable>}
                {finance?.savingsGoals.length ? <Pressable accessibilityLabel="Plan savings goals with Coach" onPress={() => onOpenCoach?.("Review my savings goals. Tell me which goal to prioritise, whether my monthly contributions are realistic, and what I should do next.")} style={({ pressed }) => [styles.goalCoachAction, { borderColor: colors.border, backgroundColor: pressed ? colors.surfacePressed : colors.surface }]}><Text style={[styles.goalCoachText, { color: colors.primary }]}>Plan goals with Coach</Text><Text aria-hidden style={[styles.goalCoachArrow, { color: colors.primary }]}>→</Text></Pressable> : null}
                <Section title="Recent transactions" link="View all →" onLink={() => setPage("transactions")} />
                {transactions.slice(0, 3).map((transaction) => <TransactionRow key={transaction.id} transaction={transaction} onPress={() => openTransaction(transaction)} />)}
            </ScrollView>
            <TransactionModal visible={transactionVisible} busy={busy} editing={Boolean(editing)} form={form} errors={transactionErrors} submitError={transactionSubmitError} onChange={updateTransactionForm} onClose={() => setTransactionVisible(false)} onSave={saveTransaction} />
            <GoalFormModal visible={goalVisible} title="New savings goal" busy={busy} goalTitle={goalTitle} target={goalTarget} monthly={goalMonthly} errors={goalErrors} submitError={goalSubmitError} onTitleChange={(value) => { setGoalTitle(value); clearGoalValidation(); }} onTargetChange={(value) => { setGoalTarget(value); clearGoalValidation(); }} onMonthlyChange={(value) => { setGoalMonthly(value); clearGoalValidation(); }} onClose={() => { clearGoalValidation(); setGoalVisible(false); }} onSave={saveGoal}/>
        </>
    );
    if (page === "overview")
        return overview;
    if (page === "transactions")
        return <EdgeSwipeBack onBack={() => setPage("overview")}><TransactionsPage transactions={transactions} filter={filter} search={search} onBack={() => setPage("overview")} onFilter={setFilter} onSearch={setSearch} onAdd={() => openTransaction()} onSelect={openTransaction} onCoach={(prompt) => onOpenCoach?.(prompt)}/><TransactionModal visible={transactionVisible} busy={busy} editing={Boolean(editing)} form={form} errors={transactionErrors} submitError={transactionSubmitError} onChange={updateTransactionForm} onClose={() => setTransactionVisible(false)} onSave={saveTransaction}/></EdgeSwipeBack>;
    if (page === "goals")
        return <EdgeSwipeBack onBack={() => setPage("overview")}><GoalsPage goals={goals} onBack={() => setPage("overview")} onAdd={openNewGoal} onSelect={selectGoal}/><GoalFormModal visible={goalVisible} title="New savings goal" busy={busy} goalTitle={goalTitle} target={goalTarget} monthly={goalMonthly} errors={goalErrors} submitError={goalSubmitError} onTitleChange={(value) => { setGoalTitle(value); clearGoalValidation(); }} onTargetChange={(value) => { setGoalTarget(value); clearGoalValidation(); }} onMonthlyChange={(value) => { setGoalMonthly(value); clearGoalValidation(); }} onClose={() => { clearGoalValidation(); setGoalVisible(false); }} onSave={saveGoal}/></EdgeSwipeBack>;
    if (page === "goal" && selectedGoal)
        return <EdgeSwipeBack onBack={() => setPage("goals")}><GoalDetail goal={selectedGoal} history={goalHistory} historyLoading={goalHistoryLoading} error={actionError} onBack={() => setPage("goals")} onAdd={() => { setAddMoney(0); setContributionNote(""); setAddMoneyVisible(true); }} onCoach={() => onOpenCoach?.(`Review my savings goal “${selectedGoal.title}”. Tell me whether I am on track, what monthly contribution is realistic, and what I should do next.`)} onEdit={openGoalEditor} onArchive={archiveSelectedGoal} onResume={resumeSelectedGoal} onDelete={confirmGoalDeletion}/><ModalBox visible={addMoneyVisible} title="Add money" busy={busy} onClose={() => setAddMoneyVisible(false)} onSave={contribute}><Text style={styles.muted}>{money(Math.max(0, availableForGoal), selectedGoal.currency)} available to allocate</Text><MoneyPicker value={addMoney} maximum={Math.max(0, Math.min(availableForGoal, Number(selectedGoal.target_amount) - Number(selectedGoal.saved_amount)))} currency={selectedGoal.currency} disabled={busy} onChange={setAddMoney}/><FloatingLabelInput editable={!busy} label="Note" optional onChangeText={setContributionNote} value={contributionNote}/></ModalBox><GoalFormModal visible={editGoalVisible} title="Edit goal" busy={busy} goalTitle={goalTitle} target={goalTarget} monthly={goalMonthly} errors={goalErrors} submitError={goalSubmitError} onTitleChange={(value) => { setGoalTitle(value); clearGoalValidation(); }} onTargetChange={(value) => { setGoalTarget(value); clearGoalValidation(); }} onMonthlyChange={(value) => { setGoalMonthly(value); clearGoalValidation(); }} onClose={() => { clearGoalValidation(); setEditGoalVisible(false); }} onSave={saveGoalEdit}/><ConfirmationModal visible={deleteGoalVisible} title="Delete savings goal?" message={`Remove “${selectedGoal.title}”? Its allocated money will return to your available balance.`} busy={busy} onClose={() => setDeleteGoalVisible(false)} onConfirm={deleteSelectedGoal}/></EdgeSwipeBack>;
    return overview;
}
function Summary({ label, value, positive, negative }: {
    label: string;
    value: string;
    positive?: boolean;
    negative?: boolean;
}) { const { colors } = useTheme(); return <View style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.muted, { color: colors.textMuted }]}>{label}</Text><Text style={[styles.value, { color: positive ? colors.success : negative ? colors.danger : colors.text }]}>{value}</Text></View>; }
function FeaturedSummary({ label, value }: { label: string; value: string }) { const { colors } = useTheme(); return <View style={[styles.cash, { backgroundColor: colors.primary, borderColor: colors.primaryPressed, width: "100%" }]}><Text style={[styles.muted, { color: colors.primarySoft }]}>{label}</Text><Text style={[styles.monthlyPercent, { color: colors.textInverse }]}>{value}</Text></View>; }
function CashFlow({ total, spending, onMore }: {
    total: {
        currency: string;
        income: number;
        expenses: number;
        net: number;
    };
    spending: Array<{ category: string; amount: number }>;
    onMore: () => void;
}) { const { colors } = useTheme(); const remaining = total.income ? Math.max(0, Math.min(1, total.net / total.income)) : 0; const gaugeColor = total.net < 0 ? colors.danger : remaining < .25 ? colors.warning : colors.primary; return <View style={[styles.cash, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={styles.cashHeader}><Text style={[styles.sectionTitle, { color: colors.text }]}>This month</Text><Pressable accessibilityLabel="View transactions" onPress={onMore}><Text style={[styles.link, { color: colors.primary }]}>Transactions</Text></Pressable></View>{total.income ? <View style={styles.monthlyMeter}><View><Text style={[styles.muted, { color: colors.textMuted }]}>Remaining</Text><Text style={[styles.monthlyPercent, { color: gaugeColor }]}>{Math.round(remaining * 100)}%</Text></View><SegmentMeter ratio={remaining} color={gaugeColor} /></View> : null}{spending.length > 0 ? <SpendingSplit items={spending.slice(0, 3)} /> : null}</View>; }
function UpcomingPayment({ payment }: { payment: DashboardReminder | null }) { const { colors } = useTheme(); if (!payment) return null; const value = payment.amount === null ? null : money(payment.amount, payment.currency ?? "MYR"); return <View style={[styles.upcomingPayment, { backgroundColor: colors.surface, borderColor: colors.border }]}><View><Text style={[styles.paymentLabel, { color: colors.textMuted }]}>Upcoming payment</Text><Text numberOfLines={1} style={[styles.paymentTitle, { color: colors.text }]}>{payment.title}</Text></View><View style={styles.paymentMeta}><Text style={[styles.paymentAmount, { color: colors.text }]}>{value ?? "Payment"}</Text><Text style={[styles.paymentDate, { color: colors.primary }]}>{new Date(payment.effectiveFor).toLocaleDateString("en-MY", { day: "numeric", month: "short" })}</Text></View></View>; }
function Section({ title, link, onLink }: {
    title: string;
    link: string;
    onLink: () => void;
}) { const { colors } = useTheme(); return <View style={styles.section}><Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text><Pressable onPress={onLink}><Text style={[styles.link, { color: colors.primary }]}>{link}</Text></Pressable></View>; }
function SegmentMeter({ ratio, color }: { ratio: number; color: string }) {
    const { colors } = useTheme();
    const filled = Math.round(ratio * 10);
    return <View accessibilityLabel={`${Math.round(ratio * 100)} percent remaining`} style={styles.segmentMeter}>{Array.from({ length: 10 }, (_, index) => {
        const isFilled = index < filled;
        const opacity = filled <= 1 ? 1 : 1 - (index / (filled - 1)) * 0.52;
        return <View key={index} style={[styles.segment, { backgroundColor: isFilled ? color : colors.surfaceMuted, opacity: isFilled ? opacity : 1 }]} />;
    })}</View>;
}
function SpendingSplit({ items }: { items: Array<{ category: string; amount: number }> }) { const { colors } = useTheme(); const total = items.reduce((sum, item) => sum + item.amount, 0); const palette = [colors.primary, colors.warning, colors.success]; return <View style={styles.spendingSplit}><Text style={[styles.muted, { color: colors.textMuted }]}>Top spending</Text><View accessibilityLabel={`Top spending: ${items.map((item) => `${item.category} ${money(item.amount)}`).join(", ")}`} style={styles.splitTrack}>{items.map((item, index) => <View key={item.category} style={[styles.splitPart, { backgroundColor: palette[index] ?? colors.textMuted, flex: item.amount / total }]} />)}</View><View style={styles.splitLegend}>{items.map((item, index) => <View key={item.category} style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: palette[index] ?? colors.textMuted }]} /><Text style={[styles.muted, { color: colors.textMuted }]}>{item.category} · {money(item.amount)}</Text></View>)}</View></View>; }
function GoalCard({ goal, onPress }: {
    goal: {
        title: string;
        savedAmount: number;
        targetAmount: number;
        currency: string;
        progressPercent: number;
        status?: "active" | "completed" | "archived";
        remainingAmount?: number;
        monthlyContribution?: number | null;
        estimatedCompletionDate?: string | null;
    };
    onPress: () => void;
}) {
    const { colors } = useTheme();
    const remaining = goal.remainingAmount ?? Math.max(0, goal.targetAmount - goal.savedAmount);
    const completion = goal.estimatedCompletionDate ? new Date(`${goal.estimatedCompletionDate}T00:00:00`).toLocaleDateString("en-MY", { month: "short", year: "numeric" }) : null;
    const insight = completion ? `Est. ${completion}` : goal.monthlyContribution ? `${money(goal.monthlyContribution, goal.currency)} / month` : `${money(remaining, goal.currency)} remaining`;
    const trajectoryColor = goal.status === "completed" ? colors.success : goal.status === "archived" ? colors.textMuted : goal.monthlyContribution ? colors.primary : colors.warning;
    return <Pressable accessibilityLabel={`${goal.title}, ${goal.progressPercent}% saved. ${insight}`} onPress={onPress} style={({ pressed }) => [styles.goal, { backgroundColor: pressed ? colors.surfacePressed : colors.surface, borderColor: colors.border }]}>
        <View style={styles.goalInfo}><View style={styles.goalTitleRow}><Text numberOfLines={1} style={[styles.cardTitle, { color: colors.text }]}>{goal.title}</Text><Text style={[styles.goalPercentText, { color: trajectoryColor }]}>{Math.round(goal.progressPercent)}%</Text></View><Text style={[styles.muted, { color: colors.textMuted }]}>{money(goal.savedAmount, goal.currency)} saved · {money(remaining, goal.currency)} to go</Text><GoalMilestones percent={goal.progressPercent} color={trajectoryColor} mutedColor={colors.surfaceMuted} /><Text style={[styles.goalInsight, { color: colors.textMuted }]}>{insight}</Text></View>
        <Text aria-hidden style={[styles.chevron, { color: colors.textMuted }]}>›</Text>
    </Pressable>;
}
function GoalMilestones({ percent, color, mutedColor }: { percent: number; color: string; mutedColor: string }) {
    const filled = Math.max(0, Math.min(12, Math.round(percent / 100 * 12)));
    return <View accessibilityLabel={`${Math.round(percent)} percent of goal saved`} style={styles.goalMilestones}>{Array.from({ length: 12 }, (_, index) => {
        const isFilled = index < filled;
        const opacity = filled <= 1 ? 1 : 0.48 + (index / (filled - 1)) * 0.52;
        return <View key={index} style={[styles.goalMilestone, { backgroundColor: isFilled ? color : mutedColor, opacity: isFilled ? opacity : 1 }]} />;
    })}</View>;
}
function TransactionRow({ transaction, onPress }: {
    transaction: FinancialTransaction;
    onPress: () => void;
}) {
    const { colors, mode } = useTheme();
    const income = transaction.transaction_type === "income";
    const category = transaction.category as keyof typeof transactionCategoryIcons | null;
    const categoryIcon = category ? transactionCategoryIcons[category]?.[mode] : undefined;
    return <Pressable onPress={onPress} style={[styles.transaction, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={[styles.txIcon, { backgroundColor: income ? colors.successSoft : colors.surfaceMuted }]}>{categoryIcon ? <Image source={categoryIcon} style={{ height: 20, width: 20 }}/> : <Text style={{ color: income ? colors.success : colors.textMuted }}>{income ? "↗" : "↘"}</Text>}</View><View style={{ flex: 1 }}><Text style={[styles.cardTitle, { color: colors.text }]}>{transaction.title}</Text><Text style={[styles.muted, { color: colors.textMuted }]}>{transaction.category ?? new Date(transaction.occurred_at).toLocaleDateString("en-MY")}</Text></View><Text style={[income ? styles.positive : styles.negative, { color: income ? colors.success : colors.text }]}>{income ? "+" : "−"}{money(transaction.amount, transaction.currency)}</Text></Pressable>;
}
function TransactionsPage({ transactions, filter, search, onBack, onFilter, onSearch, onAdd, onSelect, onCoach }: {
    transactions: FinancialTransaction[];
    filter: string;
    search: string;
    onBack: () => void;
    onFilter: (v: string) => void;
    onSearch: (v: string) => void;
    onAdd: () => void;
    onSelect: (t: FinancialTransaction) => void;
    onCoach: (prompt: string) => void;
}) {
    const { colors } = useTheme();
    const [period, setPeriod] = useState<TransactionPeriod>("month");
    const [cursor, setCursor] = useState(() => monthKey());
    const periodTransactions = useMemo(() => transactions.filter((transaction) => transactionMatchesPeriod(transaction, period, cursor)), [cursor, period, transactions]);
    const previousTransactions = useMemo(() => transactions.filter((transaction) => transactionMatchesPeriod(transaction, period, shiftPeriod(period, cursor, -1))), [cursor, period, transactions]);
    const visibleTransactions = useMemo(() => periodTransactions.filter((transaction) => (`${transaction.title} ${transaction.category ?? ""}`).toLowerCase().includes(search.toLowerCase()) && (filter === "All" || (filter === "Income" ? transaction.transaction_type === "income" : filter === "Expenses" ? transaction.transaction_type === "expense" : transaction.category === filter))), [filter, periodTransactions, search]);
    const totals = summariseTransactions(periodTransactions);
    const previousTotals = summariseTransactions(previousTransactions);
    const groups = useMemo(() => groupTransactions(visibleTransactions, period), [period, visibleTransactions]);
    const title = periodTitle(period, cursor);
    const setMode = (nextPeriod: TransactionPeriod) => { setPeriod(nextPeriod); setCursor(nextPeriod === "month" ? monthKey() : String(new Date().getFullYear())); };
    const askCoach = () => onCoach(`Compare my ${period}ly spending for ${title}. I earned ${money(totals.income)}, spent ${money(totals.expenses)}, and my net is ${totals.net >= 0 ? "+" : "−"}${money(Math.abs(totals.net))}. Compare this with the previous ${period}, identify changes worth attention, and give me practical advice.`);
    return <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
        <View style={styles.detailHeader}><Pressable accessibilityLabel="Back to Money" onPress={onBack}><Text style={[styles.link, { color: colors.primary }]}>‹ Back</Text></Pressable><Text style={[styles.detailTitle, { color: colors.text }]}>Transactions</Text><Pressable accessibilityLabel="Add transaction" onPress={onAdd} style={[styles.icon, { backgroundColor: colors.primary, borderColor: colors.primary }]}><Image source={addIcon} style={{ height: 22, tintColor: colors.textInverse, width: 22 }}/></Pressable></View>
        <View style={[transactionStyles.periodSwitch, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>{(["month", "year"] as TransactionPeriod[]).map((option) => <Pressable key={option} accessibilityRole="button" onPress={() => setMode(option)} style={[transactionStyles.periodOption, period === option && { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[transactionStyles.periodOptionText, { color: period === option ? colors.text : colors.textMuted }]}>{option === "month" ? "Month" : "Year"}</Text></Pressable>)}</View>
        <View style={[transactionStyles.periodNavigator, { backgroundColor: colors.surface, borderColor: colors.border }]}><Pressable accessibilityLabel={`Previous ${period}`} onPress={() => setCursor((current) => shiftPeriod(period, current, -1))} style={({ pressed }) => [transactionStyles.periodArrow, { backgroundColor: pressed ? colors.surfacePressed : colors.surfaceMuted }]}><Text style={[transactionStyles.periodArrowText, { color: colors.primary }]}>‹</Text></Pressable><Text accessibilityRole="header" style={[transactionStyles.periodTitle, { color: colors.text }]}>{title}</Text><Pressable accessibilityLabel={`Next ${period}`} onPress={() => setCursor((current) => shiftPeriod(period, current, 1))} style={({ pressed }) => [transactionStyles.periodArrow, { backgroundColor: pressed ? colors.surfacePressed : colors.surfaceMuted }]}><Text style={[transactionStyles.periodArrowText, { color: colors.primary }]}>›</Text></Pressable></View>
        <View style={transactionStyles.periodSummary}><PeriodMetric label="Income" value={totals.income} previous={previousTotals.income} tone="income"/><PeriodMetric label="Spent" value={totals.expenses} previous={previousTotals.expenses} tone="expense"/><PeriodMetric label="Net" value={totals.net} previous={previousTotals.net} tone="net"/></View>
        <TrendChart period={period} cursor={cursor} transactions={periodTransactions}/>
        <Pressable accessibilityLabel={`Ask Coach to review ${title} transactions`} onPress={askCoach} style={({ pressed }) => [transactionStyles.transactionsCoachAction, { backgroundColor: pressed ? colors.surfacePressed : colors.primarySoft }]}><Text style={[styles.coachActionText, { color: colors.primary }]}>Review this period with Coach</Text></Pressable>
        <TextInput onChangeText={onSearch} placeholder="Search transactions" placeholderTextColor={colors.textMuted} style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]} value={search}/>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{["All", "Income", "Expenses", ...categories].map((value) => <Pressable key={value} onPress={() => onFilter(value)} style={[styles.chip, { backgroundColor: filter === value ? colors.primary : colors.surfaceMuted, borderColor: filter === value ? colors.primary : colors.border }]}><Text style={[filter === value ? styles.chipTextActive : styles.chipText, { color: filter === value ? colors.textInverse : colors.text }]}>{value}</Text></Pressable>)}</ScrollView>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{period === "month" ? "Activity by day" : "Activity by month"}</Text>
        {groups.map((group) => <View key={group.label} style={transactionStyles.transactionGroup}><Text style={[transactionStyles.transactionGroupLabel, { color: colors.textMuted }]}>{group.label}</Text>{group.transactions.map((transaction) => <TransactionRow key={transaction.id} transaction={transaction} onPress={() => onSelect(transaction)}/>)}</View>)}
        {groups.length === 0 && <Text style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.textMuted }]}>No transactions match this filter.</Text>}
    </ScrollView>;
}

function summariseTransactions(transactions: FinancialTransaction[]) { return transactions.reduce((total, transaction) => { const amount = Number(transaction.amount); if (transaction.transaction_type === "income") total.income += amount; else total.expenses += amount; total.net = total.income - total.expenses; return total; }, { income: 0, expenses: 0, net: 0 }); }
function groupTransactions(transactions: FinancialTransaction[], period: TransactionPeriod) { const groups = new Map<string, FinancialTransaction[]>(); transactions.forEach((transaction) => { const label = new Date(transaction.occurred_at).toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", ...(period === "month" ? { weekday: "short", day: "numeric", month: "short" } : { month: "long", year: "numeric" }) }); groups.set(label, [...(groups.get(label) ?? []), transaction]); }); return [...groups.entries()].map(([label, groupedTransactions]) => ({ label, transactions: groupedTransactions })); }
function PeriodMetric({ label, value, previous, tone }: { label: string; value: number; previous: number; tone: "income" | "expense" | "net" }) { const { colors } = useTheme(); const change = previous === 0 ? null : Math.round((value - previous) / Math.abs(previous) * 100); const color = tone === "income" ? colors.success : tone === "expense" ? colors.danger : value < 0 ? colors.danger : colors.primary; const changeColor = change === null || change === 0 ? colors.textMuted : tone === "expense" ? change > 0 ? colors.danger : colors.success : change > 0 ? colors.success : colors.danger; return <View style={[transactionStyles.periodMetric, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.muted, { color: colors.textMuted }]}>{label}</Text><Text style={[transactionStyles.periodMetricValue, { color }]}>{tone === "net" && value < 0 ? "−" : ""}{money(Math.abs(value))}</Text>{change !== null ? <Text style={[transactionStyles.periodMetricChange, { color: changeColor }]}>{change > 0 ? "+" : ""}{change}%</Text> : <Text style={[transactionStyles.periodMetricChange, { color: colors.textMuted }]}>No comparison</Text>}</View>; }
function TrendChart({ period, cursor, transactions }: { period: TransactionPeriod; cursor: string; transactions: FinancialTransaction[] }) {
    const { colors } = useTheme();
    const [width, setWidth] = useState(0);
    const data = useMemo(() => buildTrendData(period, cursor, transactions), [cursor, period, transactions]);
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    useEffect(() => { setSelectedKey(null); }, [cursor, period]);
    const selected = data.find((point) => point.key === selectedKey) ?? data.find((point) => point.income > 0 || point.expenses > 0) ?? data[data.length - 1];
    const maximum = Math.max(1, ...data.flatMap((point) => [point.income, point.expenses]));
    const hasActivity = data.some((point) => point.income > 0 || point.expenses > 0);
    const labelIndexes = chartLabelIndexes(data.length, period);
    const plotWidth = Math.max(1, width - 8);
    const linePoints = (key: "income" | "expenses") => data.map((point, index) => ({ x: data.length === 1 ? plotWidth / 2 : 4 + index / (data.length - 1) * (plotWidth - 8), y: 122 - point[key] / maximum * 108 }));
    const incomePoints = linePoints("income"), expensePoints = linePoints("expenses");
    const selectedIndex = Math.max(0, data.findIndex((point) => point.key === selected?.key));
    const guideTop = Math.min(incomePoints[selectedIndex]?.y ?? 122, expensePoints[selectedIndex]?.y ?? 122);
    return <View style={[transactionStyles.trendCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={transactionStyles.trendHeader}><View><Text style={[styles.sectionTitle, { color: colors.text }]}>Cash flow</Text><Text style={[styles.muted, { color: colors.textMuted }]}>Income and spending by {period === "month" ? "day" : "month"}</Text></View><View style={transactionStyles.chartLegend}><Legend color={colors.success} label="Income"/><Legend color={colors.danger} label="Spent"/></View></View>
        {!data.length ? <View style={[transactionStyles.chartEmpty, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}><Text style={[transactionStyles.chartEmptyTitle, { color: colors.text }]}>No activity yet</Text><Text style={[styles.muted, { color: colors.textMuted }]}>This period has not started.</Text></View> : <>
            {selected ? <View style={[transactionStyles.chartTooltip, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}><Text style={[transactionStyles.chartTooltipDate, { color: colors.text }]}>{selected.label}</Text><View style={transactionStyles.chartTooltipMetrics}><ChartMetric label="Income" value={selected.income} color={colors.success}/><ChartMetric label="Spent" value={selected.expenses} color={colors.danger}/><ChartMetric label="Net" value={selected.income - selected.expenses} color={selected.income - selected.expenses < 0 ? colors.danger : colors.primary}/></View></View> : null}
            <View accessible accessibilityLabel={`Income and spending chart for ${periodTitle(period, cursor)}. Tap a point to inspect that ${period === "month" ? "day" : "month"}.`} onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={transactionStyles.chartPlot}>
                <View style={[transactionStyles.chartGrid, { borderColor: colors.border, top: 4 }]}/><View style={[transactionStyles.chartGrid, { borderColor: colors.border, top: 58 }]}/><View style={[transactionStyles.chartGrid, { borderColor: colors.border, bottom: 4 }]}/>
                <View pointerEvents="none" style={[transactionStyles.chartGuide, { backgroundColor: colors.primary, height: Math.max(14, 122 - guideTop), left: incomePoints[selectedIndex]?.x ?? 0, top: guideTop }]}/>
                <ChartLine points={incomePoints} color={colors.success} selectedIndex={selectedIndex}/><ChartLine points={expensePoints} color={colors.danger} selectedIndex={selectedIndex}/>
                <View style={transactionStyles.chartHitAreas}>{data.map((point) => <Pressable key={point.key} accessibilityLabel={`${point.label}: income ${money(point.income)}, spent ${money(point.expenses)}, net ${money(point.income - point.expenses)}`} accessibilityRole="button" accessibilityState={{ selected: point.key === selected?.key }} hitSlop={5} onHoverIn={() => setSelectedKey(point.key)} onPress={() => setSelectedKey(point.key)} style={({ pressed }) => [transactionStyles.chartHitArea, pressed && { opacity: .72 }]}/>)}</View>
            </View>
            <View style={transactionStyles.chartLabels}>{data.map((point, index) => <Text key={point.key} numberOfLines={1} style={[transactionStyles.chartLabel, { color: colors.textMuted }, !labelIndexes.includes(index) && transactionStyles.chartLabelHidden]}>{labelIndexes.includes(index) ? point.axisLabel : ""}</Text>)}</View>
            {!hasActivity ? <Text style={[transactionStyles.chartNoActivity, { color: colors.textMuted }]}>No transactions recorded in this period.</Text> : null}
        </>}
    </View>;
}
function Legend({ color, label }: { color: string; label: string }) { const { colors } = useTheme(); return <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: color }]}/><Text style={[transactionStyles.chartLegendText, { color: colors.textMuted }]}>{label}</Text></View>; }
function ChartMetric({ label, value, color }: { label: string; value: number; color: string }) { return <View style={transactionStyles.chartMetric}><Text style={[transactionStyles.chartMetricLabel, { color }]}>{label}</Text><Text style={[transactionStyles.chartMetricValue, { color }]}>{value < 0 ? "−" : ""}{money(Math.abs(value))}</Text></View>; }
function ChartLine({ points, color, selectedIndex }: { points: Array<{ x: number; y: number }>; color: string; selectedIndex: number }) { const selected = points[selectedIndex]; return <>{points.slice(1).map((point, index) => { const previous = points[index]; const horizontal = point.x - previous.x; const vertical = point.y - previous.y; const length = Math.sqrt(horizontal ** 2 + vertical ** 2); return <View key={`segment-${index}`} style={[transactionStyles.chartSegment, { backgroundColor: color, left: previous.x + horizontal / 2 - length / 2, top: previous.y + vertical / 2 - 1, transform: [{ rotate: `${Math.atan2(vertical, horizontal) * 180 / Math.PI}deg` }], width: length }]}/>; })}{points.map((point, index) => <View key={`point-${index}`} pointerEvents="none" style={[transactionStyles.chartPoint, { backgroundColor: color, left: point.x - 4, top: point.y - 4 }]}/>) }{selected ? <View pointerEvents="none" style={[transactionStyles.chartSelectedPoint, { borderColor: color, left: selected.x - 8, top: selected.y - 8 }]}><View style={[transactionStyles.chartSelectedCore, { backgroundColor: color }]}/></View> : null}</>; }
function buildTrendData(period: TransactionPeriod, cursor: string, transactions: FinancialTransaction[]) {
    const todayKey = malaysiaDateKey(new Date());
    const selectedStart = period === "month" ? `${cursor}-01` : `${cursor}-01-01`;
    const selectedEnd = period === "month" ? `${cursor}-${String(new Date(Number(cursor.slice(0, 4)), Number(cursor.slice(5, 7)), 0).getDate()).padStart(2, "0")}` : `${cursor}-12-31`;
    if (selectedStart > todayKey) return [];
    const end = selectedEnd > todayKey ? todayKey : selectedEnd;
    const count = period === "month" ? Number(end.slice(8, 10)) : Number(end.slice(5, 7));
    return Array.from({ length: count }, (_, index) => {
        const marker = `${cursor}-${String(index + 1).padStart(2, "0")}`;
        const matching = transactions.filter((transaction) => malaysiaDateKey(transaction.occurred_at).slice(0, period === "month" ? 10 : 7) === marker);
        const totals = summariseTransactions(matching);
        const date = period === "month" ? new Date(`${marker}T12:00:00`) : new Date(`${marker}-01T12:00:00`);
        return { key: marker, axisLabel: period === "month" ? String(index + 1) : date.toLocaleDateString("en-MY", { month: "short" }), label: date.toLocaleDateString("en-MY", period === "month" ? { day: "numeric", month: "short", year: "numeric" } : { month: "long", year: "numeric" }), ...totals };
    });
}
function chartLabelIndexes(count: number, period: TransactionPeriod) { if (!count) return []; const desired = period === "month" ? 4 : 5; return [...new Set(Array.from({ length: Math.min(desired, count) }, (_, index) => Math.round(index * (count - 1) / Math.max(1, Math.min(desired, count) - 1))))]; }
const transactionStyles = StyleSheet.create({
  periodSwitch: { alignSelf: "center", borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 3, padding: 3 },
  periodOption: { borderRadius: 11, borderWidth: 1, minHeight: 38, justifyContent: "center", paddingHorizontal: 18 },
  periodOptionText: { fontSize: 13, fontWeight: "600", textAlign: "center" },
  periodNavigator: { alignItems: "center", borderRadius: 18, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", padding: 8 },
  periodArrow: { alignItems: "center", borderRadius: 12, height: 44, justifyContent: "center", width: 44 }, periodArrowText: { fontSize: 28, fontWeight: "500", lineHeight: 30 }, periodTitle: { fontSize: 17, fontWeight: "600" },
  periodSummary: { flexDirection: "row", gap: 8 }, periodMetric: { borderRadius: 16, borderWidth: 1, flex: 1, gap: 4, padding: 12 }, periodMetricValue: { fontSize: 18, fontWeight: "600" }, periodMetricChange: { fontSize: 11, fontWeight: "600" },
  trendCard: { borderRadius: 20, borderWidth: 1, gap: 12, padding: 16 }, trendHeader: { alignItems: "flex-start", flexDirection: "row", gap: 12, justifyContent: "space-between" }, chartLegend: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }, chartLegendText: { fontSize: 11, fontWeight: "500" },
  chartTooltip: { borderRadius: 12, borderWidth: 1, gap: 9, padding: 11 }, chartTooltipDate: { fontSize: 13, fontWeight: "600" }, chartTooltipMetrics: { flexDirection: "row", gap: 10 }, chartMetric: { flex: 1, gap: 2 }, chartMetricLabel: { fontSize: 11, fontWeight: "500" }, chartMetricValue: { fontSize: 14, fontWeight: "600" },
  chartPlot: { height: 126, position: "relative" }, chartGrid: { borderTopWidth: StyleSheet.hairlineWidth, left: 0, position: "absolute", right: 0 }, chartGuide: { opacity: .52, position: "absolute", width: 1 }, chartSegment: { borderRadius: 2, height: 2, position: "absolute" }, chartPoint: { borderColor: "#FFFFFF", borderRadius: 5, borderWidth: 1.5, height: 10, position: "absolute", width: 10 }, chartSelectedPoint: { alignItems: "center", backgroundColor: "rgba(255,255,255,.94)", borderRadius: 9, borderWidth: 2, height: 18, justifyContent: "center", position: "absolute", width: 18 }, chartSelectedCore: { borderRadius: 4, height: 8, width: 8 }, chartHitAreas: { bottom: 0, flexDirection: "row", left: 0, position: "absolute", right: 0, top: 0 }, chartHitArea: { flex: 1 },
  chartLabels: { flexDirection: "row", gap: 1 }, chartLabel: { flex: 1, fontSize: 10, fontWeight: "500", textAlign: "center" }, chartLabelHidden: { opacity: 0 }, chartNoActivity: { fontSize: 12, textAlign: "center" }, chartEmpty: { alignItems: "center", borderRadius: 14, borderStyle: "dashed", borderWidth: 1, gap: 3, justifyContent: "center", minHeight: 158, padding: 18 }, chartEmptyTitle: { fontSize: 15, fontWeight: "600" }, transactionsCoachAction: { alignItems: "center", borderRadius: 16, justifyContent: "center", minHeight: 48, paddingHorizontal: 16 },
  transactionGroup: { gap: 8 }, transactionGroupLabel: { fontSize: 12, fontWeight: "600", letterSpacing: .3, marginTop: 4 },
});

function GoalsPage({ goals, onBack, onAdd, onSelect }: {
    goals: SavingsGoal[];
    onBack: () => void;
    onAdd: () => void;
    onSelect: (goal: SavingsGoal) => void;
}) {
    const { colors } = useTheme();
    const active = goals.filter((goal) => goal.status === "active");
    const completed = goals.filter((goal) => goal.status === "completed");
    const archived = goals.filter((goal) => goal.status === "archived");
    const card = (goal: SavingsGoal) => <GoalCard key={goal.id} goal={{ title: goal.title, savedAmount: Number(goal.saved_amount), targetAmount: Number(goal.target_amount), currency: goal.currency, progressPercent: Math.min(100, Math.round(Number(goal.saved_amount) / Number(goal.target_amount) * 100)), status: goal.status, monthlyContribution: goal.monthly_contribution === null ? null : Number(goal.monthly_contribution) }} onPress={() => onSelect(goal)}/>;
    return <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
        <View style={styles.detailHeader}><Pressable accessibilityLabel="Back to Money" onPress={onBack}><Text style={[styles.link, { color: colors.primary }]}>‹ Back</Text></Pressable><Text style={[styles.sectionTitle, { color: colors.text }]}>Savings goals</Text><Pressable accessibilityLabel="Create savings goal" onPress={onAdd} style={[styles.icon, { backgroundColor: colors.primary, borderColor: colors.primary }]}><Text style={[styles.plus, { color: colors.textInverse }]}>+</Text></Pressable></View>
        {active.length ? <><Text style={[styles.goalGroupTitle, { color: colors.textMuted }]}>ACTIVE</Text>{active.map(card)}</> : <Pressable onPress={onAdd} style={[styles.goalEmpty, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.cardTitle, { color: colors.text }]}>Start a savings goal</Text></Pressable>}
        {completed.length ? <><Text style={[styles.goalGroupTitle, { color: colors.textMuted }]}>COMPLETED</Text>{completed.map(card)}</> : null}
        {archived.length ? <><Text style={[styles.goalGroupTitle, { color: colors.textMuted }]}>ARCHIVED</Text>{archived.map(card)}</> : null}
    </ScrollView>;
}
function GoalDetail({ goal, history, historyLoading, error, onBack, onAdd, onCoach, onEdit, onArchive, onResume, onDelete }: {
    goal: SavingsGoal;
    history: SavingsGoalContribution[];
    historyLoading: boolean;
    error: string | null;
    onBack: () => void;
    onAdd: () => void;
    onCoach: () => void;
    onEdit: () => void;
    onArchive: () => void;
    onResume: () => void;
    onDelete: () => void;
}) {
    const { colors } = useTheme();
    const saved = Number(goal.saved_amount), target = Number(goal.target_amount);
    const percent = Math.min(100, Math.round(saved / target * 100));
    const remaining = Math.max(0, target - saved);
    const months = goal.monthly_contribution ? Math.ceil(remaining / Number(goal.monthly_contribution)) : null;
    const completed = goal.status === "completed";
    const archived = goal.status === "archived";
    const active = goal.status === "active";
    const trajectoryColor = completed ? colors.success : archived ? colors.textMuted : goal.monthly_contribution ? colors.primary : colors.warning;
    return <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.page}>
        <View style={styles.detailHeader}><Pressable accessibilityLabel="Back to savings goals" onPress={onBack}><Text style={[styles.link, { color: colors.primary }]}>‹ Goals</Text></Pressable><Text style={[styles.goalStatus, { backgroundColor: completed ? colors.successSoft : archived ? colors.surfaceMuted : colors.primarySoft, color: completed ? colors.success : archived ? colors.textMuted : colors.primary }]}>{completed ? "Completed" : archived ? "Archived" : "Active"}</Text></View>
        {error ? <Text style={[styles.error, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{error}</Text> : null}
        <View style={[styles.goalDetailHero, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={[styles.bigGoalIcon, { backgroundColor: colors.primarySoft }]}><Image source={savingsGoalIcon} style={styles.bigGoalImage}/></View><Text accessibilityRole="header" style={[styles.heroTitle, { color: colors.text }]}>{goal.title}</Text><Text style={[styles.goalAmount, { color: colors.text }]}>{money(saved, goal.currency)} <Text style={[styles.goalOf, { color: colors.textMuted }]}>of {money(target, goal.currency)}</Text></Text><GoalMilestones percent={percent} color={trajectoryColor} mutedColor={colors.surfaceMuted} /></View>
        {active ? <Pressable accessibilityLabel={`Add money to ${goal.title}`} onPress={onAdd} style={({ pressed }) => [styles.goalPrimaryAction, { backgroundColor: pressed ? colors.primaryPressed : colors.primary }]}><Text style={[styles.primaryText, { color: colors.textInverse }]}>Add money</Text></Pressable> : null}
        <View style={[styles.goalPlan, { backgroundColor: colors.surface, borderColor: colors.border }]}><View><Text style={[styles.goalGroupTitle, { color: colors.textMuted }]}>PLAN</Text><Text style={[styles.estimate, { color: colors.text }]}>{completed ? "Goal reached" : archived ? "Goal paused" : months === null ? "No monthly plan" : `${months} month${months === 1 ? "" : "s"} remaining`}</Text></View><View style={styles.goalPlanRight}>{active ? <Text style={[styles.goalPlanValue, { color: colors.primary }]}>{money(remaining, goal.currency)} to go</Text> : null}{goal.monthly_contribution ? <Text style={[styles.muted, { color: colors.textMuted }]}>{money(goal.monthly_contribution, goal.currency)} / month</Text> : null}</View></View>
        <View style={styles.goalSectionHeader}><Text style={[styles.sectionTitle, { color: colors.text }]}>Activity</Text><Text style={[styles.muted, { color: colors.textMuted }]}>{history.length ? `${history.length} entries` : ""}</Text></View>
        {historyLoading ? <Text style={[styles.historyEmpty, { color: colors.textMuted, borderColor: colors.border }]}>Loading activity…</Text> : history.length ? <View style={[styles.historyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>{history.slice(0, 5).map((entry) => <View key={entry.id} style={[styles.historyRow, { borderBottomColor: colors.border }]}><View><Text style={[styles.cardTitle, { color: colors.text }]}>+ {money(entry.amount, entry.currency)}</Text><Text style={[styles.muted, { color: colors.textMuted }]}>{entry.note || new Date(entry.contributed_at).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" })}</Text></View><Text style={[styles.muted, { color: colors.textMuted }]}>{entry.note ? new Date(entry.contributed_at).toLocaleDateString("en-MY", { day: "numeric", month: "short" }) : ""}</Text></View>)}</View> : <Text style={[styles.historyEmpty, { color: colors.textMuted, borderColor: colors.border }]}>No contributions yet</Text>}
        <Pressable onPress={onCoach} style={({ pressed }) => [styles.goalCoachAction, { borderColor: colors.border, backgroundColor: pressed ? colors.surfacePressed : colors.surface }]}><Text style={[styles.goalCoachText, { color: colors.primary }]}>Ask Coach about this goal</Text><Text aria-hidden style={[styles.goalCoachArrow, { color: colors.primary }]}>→</Text></Pressable>
        <View style={styles.goalManage}><Text style={[styles.goalGroupTitle, { color: colors.textMuted }]}>Manage</Text>{active ? <Pressable onPress={onEdit} style={({ pressed }) => [styles.goalManageAction, { backgroundColor: pressed ? colors.surfacePressed : colors.surface, borderColor: colors.border }]}><Text style={[styles.cardTitle, { color: colors.text }]}>Edit goal</Text></Pressable> : null}{active ? <Pressable onPress={onArchive} style={({ pressed }) => [styles.goalManageAction, { backgroundColor: pressed ? colors.surfacePressed : colors.surface, borderColor: colors.border }]}><Text style={[styles.cardTitle, { color: colors.text }]}>Archive goal</Text></Pressable> : null}{archived ? <Pressable onPress={onResume} style={({ pressed }) => [styles.goalManageAction, { backgroundColor: pressed ? colors.primaryPressed : colors.primary }]}><Text style={[styles.primaryText, { color: colors.textInverse }]}>Resume goal</Text></Pressable> : null}<Pressable onPress={onDelete} style={({ pressed }) => [styles.goalManageAction, { backgroundColor: pressed ? colors.dangerSoft : colors.surface, borderColor: colors.border }]}><Text style={[styles.delete, { color: colors.danger }]}>Delete goal</Text></Pressable></View>
    </ScrollView>;
}
function GoalFormModal({ visible, title, busy, goalTitle, target, monthly, errors, submitError, onTitleChange, onTargetChange, onMonthlyChange, onClose, onSave }: {
    visible: boolean;
    title: string;
    busy: boolean;
    goalTitle: string;
    target: string;
    monthly: string;
    errors: GoalFieldErrors;
    submitError: string | null;
    onTitleChange: (value: string) => void;
    onTargetChange: (value: string) => void;
    onMonthlyChange: (value: string) => void;
    onClose: () => void;
    onSave: () => void;
}) {
    const { colors } = useTheme();
    return <ModalBox visible={visible} title={title} busy={busy} onClose={onClose} onSave={onSave}>
        {submitError ? <Text accessibilityRole="alert" style={[styles.error, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{submitError}</Text> : null}
        <FloatingLabelInput editable={!busy} errorText={errors.title} label="Goal name" onChangeText={onTitleChange} value={goalTitle}/>
        <FloatingLabelInput editable={!busy} errorText={errors.target} inputMode="decimal" keyboardType="decimal-pad" label="Target amount" onChangeText={(value) => onTargetChange(sanitizeMoneyInput(value))} value={target}/>
        <FloatingLabelInput editable={!busy} errorText={errors.monthly} inputMode="decimal" keyboardType="decimal-pad" label="Monthly contribution" onChangeText={(value) => onMonthlyChange(sanitizeMoneyInput(value))} value={monthly}/>
    </ModalBox>;
}
function MoneyPicker({ value, maximum, currency: _currency, disabled, onChange }: {
    value: number;
    maximum: number;
    currency: string;
    disabled: boolean;
    onChange: (value: number) => void;
}) {
    const { colors } = useTheme();
    const changeBy = (amount: number) => onChange(Math.max(0, Math.min(maximum, value + amount)));
    return <View style={pickerStyles.container} accessibilityLabel="Contribution amount picker">
        <Pressable accessibilityLabel="Decrease amount" disabled={disabled || value === 0} onPress={() => changeBy(-1)} style={[pickerStyles.button, { backgroundColor: colors.primarySoft, borderColor: colors.border }, (disabled || value === 0) && pickerStyles.buttonDisabled]}><Text style={[pickerStyles.buttonText, { color: colors.primary }]}>−</Text></Pressable>
        <View style={[pickerStyles.value, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}><TextInput editable={!disabled} keyboardType="decimal-pad" onChangeText={(text) => { const amount = Number(text); if (text === "") onChange(0); else if (Number.isFinite(amount)) onChange(Math.max(0, Math.min(maximum, amount))); }} selectTextOnFocus style={[pickerStyles.amount, { color: colors.text }]} value={String(value)}/></View>
        <Pressable accessibilityLabel="Increase amount" disabled={disabled || value >= maximum} onPress={() => changeBy(1)} style={[pickerStyles.button, { backgroundColor: colors.primarySoft, borderColor: colors.border }, (disabled || value >= maximum) && pickerStyles.buttonDisabled]}><Text style={[pickerStyles.buttonText, { color: colors.primary }]}>+</Text></Pressable>
    </View>;
}
const pickerStyles = StyleSheet.create({
    container: { alignItems: "center", flexDirection: "row", gap: 16, justifyContent: "center", paddingVertical: 4 },
    button: { alignItems: "center", borderRadius: radius.sm, borderWidth: 1, height: 48, justifyContent: "center", width: 48 },
    buttonDisabled: { opacity: 0.4 },
    buttonText: { fontSize: 24, fontWeight: "500" },
    value: { alignItems: "center", borderRadius: radius.sm, borderWidth: 1, flex: 1, flexDirection: "row", gap: spacing[2], justifyContent: "center", minHeight: 48, paddingHorizontal: spacing[3] },
    currency: { fontSize: 13, fontWeight: "500" },
    amount: { fontSize: 20, fontWeight: "600", minWidth: 60, paddingHorizontal: 0, textAlign: "center" },
});
function ModalBox({ visible, title, children, busy, onClose, onSave }: {
    visible: boolean;
    title: string;
    children: React.ReactNode;
    busy: boolean;
    onClose: () => void;
    onSave: () => void;
}) { const { colors } = useTheme(); return <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}><ModalBackdrop disabled={busy} onDismiss={onClose} style={styles.backdrop}><View accessibilityViewIsModal style={[styles.modal, { backgroundColor: colors.surface, borderRadius: radius.md }]}><Text style={[styles.modalTitle, { color: colors.text }]}>{title}</Text>{children}<View style={styles.actions}><Pressable disabled={busy} onPress={onClose} style={styles.cancel}><Text style={{ color: colors.text }}>Cancel</Text></Pressable><Pressable disabled={busy} onPress={onSave} style={[styles.primary, { backgroundColor: colors.primary, borderRadius: radius.sm }]}><Text style={[styles.primaryText, { color: colors.textInverse }]}>{busy ? "Saving…" : "Save"}</Text></Pressable></View></View></ModalBackdrop></Modal>; }
function ConfirmationModal({ visible, title, message, busy, onClose, onConfirm }: {
    visible: boolean;
    title: string;
    message: string;
    busy: boolean;
    onClose: () => void;
    onConfirm: () => void;
}) { const { colors } = useTheme(); return <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}><ModalBackdrop disabled={busy} onDismiss={onClose} style={styles.backdrop}><View accessibilityViewIsModal style={[styles.modal, { backgroundColor: colors.surface, borderRadius: radius.md }]}><Text style={[styles.modalTitle, { color: colors.text }]}>{title}</Text><Text style={[styles.muted, { color: colors.textMuted }]}>{message}</Text><View style={styles.actions}><Pressable disabled={busy} onPress={onClose} style={styles.cancel}><Text style={{ color: colors.text }}>Keep goal</Text></Pressable><Pressable disabled={busy} onPress={onConfirm} style={[styles.primary, { backgroundColor: colors.danger, borderRadius: radius.sm }]}><Text style={[styles.primaryText, { color: colors.textInverse }]}>{busy ? "Deleting…" : "Delete goal"}</Text></Pressable></View></View></ModalBackdrop></Modal>; }
function TransactionModal({ visible, editing, form, errors, submitError, busy, onChange, onClose, onSave }: {
    visible: boolean;
    editing: boolean;
    form: Form;
    errors: TransactionFieldErrors;
    submitError: string | null;
    busy: boolean;
    onChange: (v: Form) => void;
    onClose: () => void;
    onSave: () => void;
}) {
    const { colors } = useTheme();
    const edit = (patch: Partial<Form>) => onChange({ ...form, ...patch });
    return <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}><ModalBackdrop disabled={busy} onDismiss={onClose} style={styles.backdrop}><View accessibilityViewIsModal style={[styles.modal, { backgroundColor: colors.surface, borderRadius: radius.md, gap: 0, maxHeight: "92%", overflow: "hidden", padding: 0 }]}>
    <Text style={[styles.modalTitle, { color: colors.text, paddingHorizontal: spacing[5], paddingTop: spacing[5] }]}>{editing ? "Edit transaction" : "Add transaction"}</Text>
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }} contentContainerStyle={{ gap: spacing[3], padding: spacing[5] }}>
    {submitError ? <Text accessibilityLiveRegion="assertive" accessibilityRole="alert" style={[{ borderRadius: 10, fontSize: 13, fontWeight: "600", lineHeight: 19, padding: 12 }, { backgroundColor: colors.dangerSoft, color: colors.danger }]}>{submitError}</Text> : null}
    <View style={styles.typeRow}>{(["expense", "income"] as const).map((type) => <Pressable key={type} onPress={() => edit({ type })} style={[styles.type, { backgroundColor: form.type === type ? colors.primarySoft : colors.surfaceMuted, borderRadius: radius.sm }]}><Text style={{ color: form.type === type ? colors.primary : colors.text }}>{type === "expense" ? "Expense" : "Income"}</Text></Pressable>)}</View>
    <FloatingLabelInput editable={!busy} errorText={errors.title} label="What was it?" onChangeText={(title) => edit({ title })} value={form.title}/>
    <FloatingLabelInput editable={!busy} errorText={errors.amount} inputMode="decimal" keyboardType="decimal-pad" label="Amount" onChangeText={(amount) => edit({ amount: sanitizeMoneyInput(amount) })} value={form.amount}/>
    <DateTimeField label="Date" mode="date" value={form.date} disabled={busy} onChange={(date) => edit({ date })}/>
    {errors.date ? <Text accessibilityLiveRegion="polite" style={[{ fontSize: 12, lineHeight: 17, marginTop: -6, paddingHorizontal: 2 }, { color: colors.danger }]}>{errors.date}</Text> : null}
    <View style={[styles.chips, { flexDirection: "row", flexWrap: "wrap", marginTop: 0 }]}>{categories.map((category) => <Pressable key={category} disabled={busy} onPress={() => edit({ category })} style={[styles.chip, { backgroundColor: form.category === category ? colors.primarySoft : colors.surfaceMuted, borderColor: form.category === category ? colors.primary : colors.border }]}><Text style={[styles.chipText, { color: form.category === category ? colors.primary : colors.text }]}>{category}</Text></Pressable>)}</View>
    <FloatingLabelInput editable={!busy} label="Notes" multiline optional onChangeText={(notes) => edit({ notes })} value={form.notes}/>
    </ScrollView>
    <View style={[styles.actions, { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing[5], paddingVertical: spacing[3] }]}><Pressable disabled={busy} onPress={onClose} style={styles.cancel}><Text style={{ color: colors.text, fontWeight: "500" }}>Cancel</Text></Pressable><Pressable disabled={busy} onPress={onSave} style={[styles.primary, { backgroundColor: colors.primary, borderRadius: radius.sm }]}><Text style={[styles.primaryText, { color: colors.textInverse }]}>{busy ? "Saving…" : "Save"}</Text></Pressable></View>
  </View></ModalBackdrop></Modal>;
}
const styles = StyleSheet.create({ page: { alignSelf: "center", gap: 14, maxWidth: 760, padding: 18, width: "100%" }, header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, title: { fontSize: 28, fontWeight: "600" }, addTransaction: { alignItems: "center", borderRadius: 16, justifyContent: "center", minHeight: 48, paddingHorizontal: 18 }, addTransactionText: { fontSize: 14, fontWeight: "600" }, section: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginTop: 5 }, sectionTitle: { color: "#0F172A", fontSize: 19, fontWeight: "600" }, link: { color: "#2563EB", fontWeight: "600" }, icon: { alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "#E2E8F0", borderRadius: 18, borderWidth: 1, height: 44, justifyContent: "center", width: 44 }, plus: { color: "#2563EB", fontSize: 24, fontWeight: "500" }, grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 }, summary: { borderRadius: 18, borderWidth: 1, flexGrow: 1, gap: 7, minWidth: 155, padding: 15 }, value: { fontSize: 20, fontWeight: "600" }, muted: { color: "#64748B", fontSize: 13 }, positive: { color: "#15803D", fontWeight: "500" }, negative: { color: "#DC2626", fontWeight: "500" }, cash: { borderRadius: 20, borderWidth: 1, gap: 16, padding: 16 }, cashHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, monthlyMeter: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, monthlyPercent: { fontSize: 28, fontWeight: "600", marginTop: 2 }, segmentMeter: { flexDirection: "row", gap: 4 }, segment: { borderRadius: 4, height: 30, width: 9 }, spendingSplit: { gap: 10 }, splitTrack: { borderRadius: 7, flexDirection: "row", height: 14, overflow: "hidden" }, splitPart: { height: "100%" }, splitLegend: { flexDirection: "row", flexWrap: "wrap", gap: 10 }, legendItem: { alignItems: "center", flexDirection: "row", gap: 5 }, legendDot: { borderRadius: 4, height: 8, width: 8 }, goal: { alignItems: "center", borderRadius: 20, borderWidth: 1, flexDirection: "row", gap: 12, minHeight: 100, padding: 14 }, goalIcon: { alignItems: "center", borderRadius: 26, height: 52, justifyContent: "center", width: 52 }, goalImage: { height: 26, width: 26 }, goalInfo: { flex: 1, gap: 5, minWidth: 0 }, goalTitleRow: { alignItems: "baseline", flexDirection: "row", gap: 7, justifyContent: "space-between" }, goalInsight: { flexShrink: 1, fontSize: 11, fontWeight: "500", textAlign: "right" }, goalMilestones: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 2 }, goalMilestone: { borderRadius: 3, height: 8, width: 8 }, goalPercentBadge: { alignItems: "center", borderRadius: 18, justifyContent: "center", minHeight: 36, minWidth: 50, paddingHorizontal: 8 }, goalPercentText: { fontSize: 13, fontWeight: "600" }, cardTitle: { color: "#0F172A", flexShrink: 1, fontSize: 16, fontWeight: "600" }, track: { backgroundColor: "#E2E8F0", borderRadius: 5, height: 9, overflow: "hidden", width: "100%" }, fill: { backgroundColor: "#06B6D4", borderRadius: 5, height: "100%" }, chevron: { fontSize: 30 }, transaction: { alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "#E2E8F0", borderRadius: 16, borderWidth: 1, flexDirection: "row", gap: 12, padding: 14 }, txIcon: { alignItems: "center", borderRadius: 18, height: 36, justifyContent: "center", width: 36 }, primary: { alignItems: "center", backgroundColor: "#2563EB", borderRadius: 18, padding: 14 }, destructive: { backgroundColor: "#DC2626" }, primaryText: { color: "#FFFFFF", fontWeight: "600" }, empty: { alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "#BFDBFE", borderRadius: 16, borderStyle: "dashed", borderWidth: 1, padding: 16 }, error: { backgroundColor: "#FFF1F2", borderRadius: 12, color: "#B91C1C", padding: 13 }, detailHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, detailTitle: { color: "#0F172A", fontSize: 18, fontWeight: "600" }, chips: { gap: 8, paddingVertical: 4 }, chip: { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0", borderRadius: 18, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 8 }, chipText: { color: "#475569", fontWeight: "500" }, chipTextActive: { color: "#FFFFFF", fontWeight: "500" }, totalSaved: { color: "#0F172A", fontSize: 17, fontWeight: "600" }, goalGroupTitle: { fontSize: 11, fontWeight: "600", letterSpacing: .8, marginTop: 8 }, goalEmpty: { borderRadius: 18, borderWidth: 1, padding: 18 }, goalDetailHero: { alignItems: "center", borderRadius: 24, borderWidth: 1, gap: 10, padding: 22 }, goalStatus: { borderRadius: 12, fontSize: 12, fontWeight: "600", overflow: "hidden", paddingHorizontal: 10, paddingVertical: 6 }, bigGoalIcon: { alignItems: "center", borderRadius: 34, height: 68, justifyContent: "center", width: 68 }, bigGoalImage: { height: 34, width: 34 }, heroTitle: { fontSize: 25, fontWeight: "600", textAlign: "center" }, goalAmount: { fontSize: 24, fontWeight: "600" }, goalOf: { fontSize: 14, fontWeight: "600" }, goalPrimaryAction: { alignItems: "center", borderRadius: 18, justifyContent: "center", minHeight: 52 }, goalPlan: { alignItems: "center", borderRadius: 18, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", padding: 16 }, goalPlanRight: { alignItems: "flex-end", gap: 4 }, goalPlanValue: { fontSize: 14, fontWeight: "600" }, goalSectionHeader: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between", marginTop: 8 }, historyCard: { borderRadius: 18, borderWidth: 1, overflow: "hidden" }, historyRow: { alignItems: "center", borderBottomWidth: 1, flexDirection: "row", justifyContent: "space-between", minHeight: 64, paddingHorizontal: 16, paddingVertical: 10 }, historyEmpty: { borderRadius: 16, borderStyle: "dashed", borderWidth: 1, fontSize: 14, padding: 16, textAlign: "center" }, goalManage: { gap: 8, marginTop: 8 }, goalManageAction: { borderRadius: 16, borderWidth: 1, minHeight: 48, justifyContent: "center", paddingHorizontal: 16 }, estimate: { color: "#0F172A", fontSize: 20, fontWeight: "600" }, delete: { color: "#DC2626", fontWeight: "600" }, backdrop: { backgroundColor: "rgba(3, 10, 16, .60)", flex: 1, justifyContent: "center", padding: 20 }, modal: { alignSelf: "center", backgroundColor: "#FFFFFF", borderRadius: 24, gap: 12, maxHeight: "88%", maxWidth: 520, padding: 20, width: "100%" }, modalTitle: { color: "#0F172A", fontSize: 21, fontWeight: "600" }, input: { backgroundColor: "#F8FAFC", borderColor: "#CBD5E1", borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 }, moneyPicker: { alignItems: "center", flexDirection: "row", gap: 8, justifyContent: "center" }, pickerButton: { alignItems: "center", backgroundColor: "#EFF6FF", borderColor: "#BFDBFE", borderRadius: 12, borderWidth: 1, justifyContent: "center", minWidth: 42, paddingHorizontal: 8, paddingVertical: 13 }, pickerButtonDisabled: { opacity: 0.4 }, pickerButtonText: { color: "#1D4ED8", fontWeight: "600" }, pickerValue: { alignItems: "center", backgroundColor: "#F8FAFC", borderColor: "#CBD5E1", borderRadius: 12, borderWidth: 1, flex: 1, flexDirection: "row", gap: 5, justifyContent: "center", minHeight: 48, paddingHorizontal: 10 }, pickerCurrency: { color: "#64748B", fontSize: 13, fontWeight: "500" }, pickerAmount: { color: "#0F172A", fontSize: 20, fontWeight: "600" }, actions: { flexDirection: "row", gap: 10, justifyContent: "flex-end" }, cancel: { justifyContent: "center", paddingHorizontal: 12 }, typeRow: { flexDirection: "row", gap: 8 }, type: { backgroundColor: "#F1F5F9", borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }, coachAction: { alignItems: "center", borderRadius: 16, justifyContent: "center", minHeight: 48 }, coachActionText: { fontSize: 14, fontWeight: "600" }, goalCoachAction: { alignItems: "center", borderRadius: 16, borderWidth: 1, flexDirection: "row", justifyContent: "center", minHeight: 48, paddingHorizontal: 16 }, goalCoachText: { fontSize: 14, fontWeight: "600" }, goalCoachArrow: { fontSize: 18, fontWeight: "600", marginLeft: 7 }, upcomingPayment: { alignItems: "center", borderRadius: 20, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", padding: 16 }, paymentLabel: { fontSize: 11, fontWeight: "600", letterSpacing: .7 }, paymentTitle: { fontSize: 16, fontWeight: "600", marginTop: 4, maxWidth: 210 }, paymentMeta: { alignItems: "flex-end", gap: 3 }, paymentAmount: { fontSize: 15, fontWeight: "600" }, paymentDate: { fontSize: 13, fontWeight: "500" } });
