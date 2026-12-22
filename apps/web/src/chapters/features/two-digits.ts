/** 3 → "03", as the explorer writes a group's place and its number of features. */
export const twoDigits = (n: number): string => String(n).padStart(2, "0");
