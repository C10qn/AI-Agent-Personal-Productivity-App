/** App destinations are intentionally kept independent from UI labels/icons. */
export type AppScreen = "dashboard" | "recurring" | "agent" | "schedule" | "finance" | "profile";

type NavigationDestination = {
  screen: AppScreen;
  label: string;
};

export const navigationDestinations: readonly NavigationDestination[] = [
  { screen: "dashboard", label: "Today" },
  // This is the action-capable assistant. The separate Coach modal is
  // deliberately advisory-only, so its navigation label must not imply that
  // both surfaces have the same permissions.
  { screen: "agent", label: "Agent" },
  { screen: "schedule", label: "Plan" },
  { screen: "finance", label: "Money" },
  { screen: "profile", label: "Profile" },
] as const;

export const screenTitles: Record<AppScreen, string> = {
  dashboard: "Today",
  recurring: "Manage routines",
  agent: "Agent",
  schedule: "Plan",
  finance: "Money",
  profile: "Profile",
};
