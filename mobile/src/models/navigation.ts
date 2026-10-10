/** App destinations are intentionally kept independent from UI labels/icons. */
export type AppScreen = "dashboard" | "recurring" | "agent" | "schedule" | "finance";

export type NavigationDestination = {
  screen: AppScreen;
  label: string;
  icon: string;
};

export const navigationDestinations: readonly NavigationDestination[] = [
  { screen: "dashboard", label: "Dashboard", icon: "⌂" },
  { screen: "recurring", label: "Recurring", icon: "☑" },
  { screen: "agent", label: "Agent", icon: "⌕" },
  { screen: "schedule", label: "Schedule", icon: "▣" },
  { screen: "finance", label: "Finance", icon: "$" },
] as const;

export const screenTitles: Record<AppScreen, string> = {
  dashboard: "Dashboard",
  recurring: "Recurring",
  agent: "Agent",
  schedule: "Schedule",
  finance: "Finance",
};
