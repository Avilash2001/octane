export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  full: 9999,
} as const;

export const shadows = {
  card: "0 2px 10px rgba(0, 0, 0, 0.18)",
  raised: "0 8px 24px rgba(0, 0, 0, 0.28)",
  glowAmber: "0 6px 20px rgba(245, 158, 11, 0.28)",
} as const;

export const motion = {
  fast: 120,
  base: 220,
  slow: 340,
} as const;
