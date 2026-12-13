import React from "react";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Polygon,
  Stop,
} from "react-native-svg";
import { obsidian } from "@/theme";

/**
 * Octane mark: champagne-gilded octagon, gauge sweep and fuel drop on obsidian.
 * Gradient ids are size-scoped so several marks can share a screen.
 */
export function OctaneLogo({ size = 34 }: { size?: number }) {
  const gild = `octGild-${size}`;
  const drop = `octDrop-${size}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id={gild} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={obsidian.champagneBright} />
          <Stop offset="0.55" stopColor={obsidian.champagne} />
          <Stop offset="1" stopColor={obsidian.champagneShadow} />
        </LinearGradient>
        <LinearGradient id={drop} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={obsidian.champagneBright} />
          <Stop offset="1" stopColor={obsidian.champagne} />
        </LinearGradient>
      </Defs>
      <Polygon
        points="21,4 43,4 60,21 60,43 43,60 21,60 4,43 4,21"
        fill={obsidian.surface}
        stroke={`url(#${gild})`}
        strokeWidth="2.5"
      />
      <Path
        d="M 16 42 A 19 19 0 1 1 46 18"
        fill="none"
        stroke={obsidian.hairlineBright}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <Path
        d="M 48 21 A 19 19 0 0 1 48 43"
        fill="none"
        stroke={obsidian.champagne}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <Path
        d="M 32 18 C 32 18 42 29 42 36 A 10 10 0 1 1 22 36 C 22 29 32 18 32 18 Z"
        fill={`url(#${drop})`}
      />
      <Path
        d="M 27 41 L 46 21"
        stroke={obsidian.surface}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <Path
        d="M 28 40 L 46 21"
        stroke={obsidian.ivory}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <Circle cx="32" cy="36" r="2.2" fill={obsidian.surface} />
    </Svg>
  );
}
