import * as SplashScreen from "expo-splash-screen";
import React from "react";
import { Image, StyleSheet } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian } from "@/theme";

/** The whole handoff, fade and scale together. Spec #7 caps it at 400 ms. */
export const LAUNCH_HANDOFF_MS = 400;

/** Must match `imageWidth` of the `expo-splash-screen` plugin in app.json. */
const SPLASH_IMAGE_WIDTH = 200;

const HANDOFF_EASING = Easing.bezier(0.23, 1, 0.32, 1);

const splashImage = require("../../assets/splash-icon.png");

/**
 * Cold-launch handoff from the native splash into the first screen.
 *
 * The native splash is held (root layout calls `preventAutoHideAsync`) until
 * the local store has hydrated; fonts are already loaded because the root
 * layout renders nothing before then. On mount this draws a pixel-identical
 * copy of the native splash over the app, so hiding the native one reveals no
 * blank frame; the copy then fades and scales away. Reduce Motion and web get
 * a hard cut instead. It mounts once per JS runtime, so warm resumes skip it.
 */
export function LaunchHandoff() {
  const { isHydrated } = useOctaneStore();
  const reducedMotion = useReducedMotion();
  const [animate] = React.useState(
    () => !reducedMotion && process.env.EXPO_OS !== "web"
  );
  const [covering, setCovering] = React.useState(animate);
  const progress = useSharedValue(0);

  React.useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;
    let doneTimer: ReturnType<typeof setTimeout> | undefined;

    void SplashScreen.hideAsync()
      .catch(() => {})
      .then(() => {
        if (cancelled || !animate) return;
        progress.set(
          withTiming(1, {
            duration: LAUNCH_HANDOFF_MS,
            easing: HANDOFF_EASING,
            // Reduce Motion is already honoured by never animating at all.
            reduceMotion: ReduceMotion.Never,
          })
        );
        doneTimer = setTimeout(() => setCovering(false), LAUNCH_HANDOFF_MS);
      });

    return () => {
      cancelled = true;
      if (doneTimer) clearTimeout(doneTimer);
    };
  }, [isHydrated, animate, progress]);

  const markStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: 1 - p,
      transform: [{ scale: 1 + 0.12 * p }],
    };
  });

  const canvasStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.get(),
  }));

  if (!covering) return null;

  return (
    <Animated.View
      testID="launch-handoff"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.cover, canvasStyle]}
    >
      <Animated.View testID="launch-handoff-mark" style={markStyle}>
        <Image
          source={splashImage}
          resizeMode="contain"
          style={{ width: SPLASH_IMAGE_WIDTH, height: SPLASH_IMAGE_WIDTH }}
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    pointerEvents: "none",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: obsidian.canvas,
  },
});
