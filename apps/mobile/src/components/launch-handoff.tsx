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

/**
 * Failsafe: if the store never hydrates (a storage load throws), stop holding
 * the native splash after this long rather than leaving the app looking frozen.
 * Never reached on a healthy launch, so it adds no wait.
 */
export const SPLASH_MAX_HOLD_MS = 10_000;

/** Must match `imageWidth` of the `expo-splash-screen` plugin in app.json. */
const SPLASH_IMAGE_WIDTH = 200;

const HANDOFF_EASING = Easing.bezier(0.23, 1, 0.32, 1);

const splashImage = require("../../assets/splash-icon.png");

/**
 * Set once the cold launch has handed off. Module state lives as long as the
 * JS runtime, so a remount without a cold start (Android recreating the
 * activity while the process lives on) gets no second handoff.
 */
let coldLaunchHandedOff = false;

/** Test-only: start the next render as a fresh cold launch. */
export function resetLaunchHandoffForTesting() {
  coldLaunchHandedOff = false;
}

/**
 * Cold-launch handoff from the native splash into the first screen.
 *
 * The native splash is held (root layout calls `preventAutoHideAsync`) until
 * the local store has hydrated; fonts are already loaded because the root
 * layout renders nothing before then. Underneath it this draws a copy of the
 * native splash, so hiding the native one reveals no blank frame; the copy
 * then fades and scales away. Reduce Motion and web get a hard cut instead.
 */
export function LaunchHandoff() {
  const { isHydrated } = useOctaneStore();
  const reducedMotion = useReducedMotion();
  const [animate] = React.useState(
    () =>
      !coldLaunchHandedOff &&
      !reducedMotion &&
      process.env.EXPO_OS !== "web"
  );
  const [covering, setCovering] = React.useState(animate);
  // With a cover, hiding the native splash before the copy has drawn would
  // flash an empty canvas.
  const [markDrawn, setMarkDrawn] = React.useState(!animate);
  const [heldTooLong, setHeldTooLong] = React.useState(false);
  const progress = useSharedValue(0);

  const ready = heldTooLong || (isHydrated && markDrawn);

  React.useEffect(() => {
    if (ready) return;
    const failsafe = setTimeout(() => setHeldTooLong(true), SPLASH_MAX_HOLD_MS);
    return () => clearTimeout(failsafe);
  }, [ready]);

  React.useEffect(() => {
    if (!ready) return;
    coldLaunchHandedOff = true;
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
  }, [ready, animate, progress]);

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
          testID="launch-handoff-image"
          source={splashImage}
          resizeMode="contain"
          // Android fades images in by default; the copy must appear at once.
          fadeDuration={0}
          onLoad={() => setMarkDrawn(true)}
          onError={() => setMarkDrawn(true)}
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
