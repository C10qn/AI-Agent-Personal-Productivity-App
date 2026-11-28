import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";

import { darkColors, lightColors, type ThemeColors } from "./tokens";

export type ThemeMode = "light" | "dark";

type ThemeContextValue = {
  colors: ThemeColors;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
};

const storageKey = "appearance-mode";

const ThemeContext = createContext<ThemeContextValue>({
  colors: lightColors,
  mode: "light",
  setMode: () => undefined,
});

/** Stores an explicit appearance choice locally; it never changes profile APIs. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemMode = useColorScheme();
  const [savedMode, setSavedMode] = useState<ThemeMode | null>(null);
  const fallbackMode: ThemeMode = systemMode === "dark" ? "dark" : "light";
  const mode = savedMode ?? fallbackMode;

  useEffect(() => {
    AsyncStorage.getItem(storageKey)
      .then((value) => setSavedMode(value === "dark" || value === "light" ? value : null))
      .catch(() => undefined);
  }, []);

  const setMode = useCallback((nextMode: ThemeMode) => {
    setSavedMode(nextMode);
    void AsyncStorage.setItem(storageKey, nextMode);
  }, []);
  const value = useMemo(() => ({ mode, colors: mode === "dark" ? darkColors : lightColors, setMode }), [mode, setMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
