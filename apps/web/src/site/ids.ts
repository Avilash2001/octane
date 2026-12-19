let next = 0;

/** A document-unique id, for SVG gradients that several copies of a component define. */
export function uniqueId(prefix: string): string {
  next += 1;
  return `${prefix}-${next}`;
}
