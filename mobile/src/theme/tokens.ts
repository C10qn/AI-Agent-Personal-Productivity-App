/**
 * Product-wide visual tokens. Components consume semantic names rather than
 * raw colour values so the UI can evolve without changing feature logic.
 */
export const spacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 20,
  pill: 999,
} as const;

export const typeScale = {
  eyebrow: 12,
  body: 16,
  bodySmall: 14,
  label: 14,
  title: 22,
  display: 30,
} as const;

export type ThemeColors = {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfacePressed: string;
  text: string;
  textMuted: string;
  /** @deprecated Use textMuted in new UI. */
  mutedText: string;
  textInverse: string;
  border: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  focus: string;
  /** @deprecated Use warning in new UI. */
  accent: string;
};

export const lightColors: ThemeColors = {
  background: "#F7F8FA",
  surface: "#FFFFFF",
  surfaceMuted: "#EFF2F5",
  surfacePressed: "#E8EDF2",
  text: "#17202A",
  textMuted: "#68727D",
  mutedText: "#68727D",
  textInverse: "#FFFFFF",
  border: "#DDE3E8",
  primary: "#1F526B",
  primaryPressed: "#173E52",
  primarySoft: "#E1EFF5",
  success: "#21734D",
  successSoft: "#E4F4EB",
  warning: "#A85722",
  warningSoft: "#FDEDDD",
  danger: "#B43B47",
  dangerSoft: "#FCEBED",
  focus: "#2D7699",
  accent: "#A85722",
};

export const darkColors: ThemeColors = {
  background: "#0B121A",
  surface: "#172530",
  surfaceMuted: "#263946",
  surfacePressed: "#324A59",
  text: "#F7FAFC",
  textMuted: "#C4D0D8",
  mutedText: "#C4D0D8",
  textInverse: "#0B121A",
  border: "#496371",
  primary: "#9BD8F1",
  primaryPressed: "#C2EBFA",
  primarySoft: "#214E63",
  success: "#78C69C",
  successSoft: "#193C2B",
  warning: "#F0B17D",
  warningSoft: "#4A301F",
  danger: "#F29AA3",
  dangerSoft: "#49252C",
  focus: "#A7DDF0",
  accent: "#F0B17D",
};

export const elevation = {
  card: {
    elevation: 1,
    shadowColor: "#0E1A22",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
} as const;
