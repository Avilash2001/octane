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
  card: "0 2px 10px rgba(0, 0, 0, 0.32)",
  raised: "0 10px 28px rgba(0, 0, 0, 0.48)",
  floatingDock: "0 14px 34px rgba(0, 0, 0, 0.65)",
  glowChampagne: "0 6px 20px rgba(223, 192, 124, 0.24)",
  glowAmber: "0 6px 20px rgba(223, 192, 124, 0.24)",
} as const;

export const motion = {
  fast: 120,
  press: 130,
  base: 220,
  slow: 340,
} as const;
