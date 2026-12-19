import { LayoutAnimation } from "react-native";

/** Shared motion values keep interaction feedback consistent and restrained. */
export const motion = {
  quick: 120,
  standard: 180,
  relaxed: 280,
  screenOffset: 6,
} as const;

/** Animates expansion and collapse without making application state depend on animation completion. */
export function animateLayoutChange(reduceMotion: boolean, duration: number = motion.standard) {
  if (reduceMotion) return;
  LayoutAnimation.configureNext({
    duration,
    create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    update: { type: LayoutAnimation.Types.easeInEaseOut },
    delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  });
}
