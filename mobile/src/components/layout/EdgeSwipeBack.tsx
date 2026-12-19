import { useEffect, useRef, type PropsWithChildren } from "react";
import { PanResponder, StyleSheet, View } from "react-native";

type Props = PropsWithChildren<{
  enabled?: boolean;
  onBack: () => void;
}>;

const EDGE_WIDTH = 28;
const MIN_CAPTURE_DISTANCE = 10;
const BACK_DISTANCE = 72;
const QUICK_SWIPE_DISTANCE = 36;
const QUICK_SWIPE_VELOCITY = 0.55;

/** Adds the familiar mobile edge-swipe gesture without replacing the visible Back control. */
export function EdgeSwipeBack({ children, enabled = true, onBack }: Props) {
  const onBackRef = useRef(onBack);
  const enabledRef = useRef(enabled);

  useEffect(() => { onBackRef.current = onBack; }, [onBack]);
  useEffect(() => { enabledRef.current = enabled; }, [enabled]);

  const panResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_event, gesture) => (
      enabledRef.current
      && gesture.x0 <= EDGE_WIDTH
      && gesture.dx > MIN_CAPTURE_DISTANCE
      && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.25
    ),
    onPanResponderRelease: (_event, gesture) => {
      const travelledFarEnough = gesture.dx >= BACK_DISTANCE;
      const wasQuickSwipe = gesture.dx >= QUICK_SWIPE_DISTANCE && gesture.vx >= QUICK_SWIPE_VELOCITY;
      if (travelledFarEnough || wasQuickSwipe) onBackRef.current();
    },
    onPanResponderTerminationRequest: () => true,
  })).current;

  return <View {...panResponder.panHandlers} style={styles.root}>{children}</View>;
}

const styles = StyleSheet.create({ root: { flex: 1 } });
