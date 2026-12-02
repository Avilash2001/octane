import React from "react";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Polygon,
  Stop,
} from "react-native-svg";

export function OctaneLogo({ size = 34 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="octAmber" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FBBF24" />
          <Stop offset="1" stopColor="#F97316" />
        </LinearGradient>
        <LinearGradient id="octEmerald" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#34D399" />
          <Stop offset="1" stopColor="#10B981" />
        </LinearGradient>
      </Defs>
      <Polygon
        points="21,4 43,4 60,21 60,43 43,60 21,60 4,43 4,21"
        fill="#0F172A"
        stroke="url(#octAmber)"
        strokeWidth="3"
      />
      <Path
        d="M 16 42 A 19 19 0 1 1 46 18"
        fill="none"
        stroke="url(#octAmber)"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.7"
      />
      <Path
        d="M 48 21 A 19 19 0 0 1 48 43"
        fill="none"
        stroke="url(#octEmerald)"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <Path
        d="M 32 18 C 32 18 42 29 42 36 A 10 10 0 1 1 22 36 C 22 29 32 18 32 18 Z"
        fill="url(#octAmber)"
      />
      <Path
        d="M 27 41 L 46 21"
        stroke="#0B0F17"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <Path
        d="M 28 40 L 46 21"
        stroke="#F8FAFC"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <Circle cx="32" cy="36" r="2.2" fill="#0B0F17" />
    </Svg>
  );
}
