import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** Tracks the platform reduced-motion setting and updates while the app is open. */
export function useReduceMotion() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setEnabled(value);
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setEnabled);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return enabled;
}
