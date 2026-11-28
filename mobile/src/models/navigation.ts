/** App destinations are intentionally kept independent from UI labels/icons. */
export type AppScreen = "dashboard" | "recurring" | "agent" | "schedule" | "finance" | "profile";

export type NavigationDestination = {
  screen: AppScreen;
  label: string;
};

export const navigationDestinations: readonly NavigationDestination[] = [
  { screen: "dashboard", label: "Today" },
  { screen: "agent", label: "Coach" },
  { screen: "schedule", label: "Plan" },
  { screen: "finance", label: "Money" },
  { screen: "profile", label: "Profile" },
] as const;

export const screenTitles: Record<AppScreen, string> = {
  dashboard: "Today",
  recurring: "Manage routines",
  agent: "Coach",
  schedule: "Plan",
  finance: "Money",
  profile: "Profile",
};
