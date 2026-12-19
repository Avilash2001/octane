/**
 * A small linear-programme solver for one shape of problem: unknowns x[0..n),
 * each limit reading
 *
 *     x[to] − x[from] ≤ constant + slope · p
 *
 * for one shared, non-negative parameter p. The fuel estimate is exactly this
 * shape: tank levels are the unknowns, and the typical fuel burned per unit of
 * distance is the parameter (ADR 0004). The values of p for which every limit
 * can hold at once form an interval, which `parameterRange` finds exactly.
 *
 * For a fixed p this is a system of difference constraints, which holds iff its
 * graph (an edge from → to weighing constant + slope · p per limit) has no
 * negative cycle. A negative cycle's weight is linear in p, so it also says
 * which side of it every workable p lies on, and where: the parameter search
 * jumps straight to that cycle's root instead of bisecting. Everything is
 * deterministic: same limits in the same order, same answer.
 */

export interface ParametricLimit {
  from: number;
  to: number;
  constant: number;
  slope: number;
}

/** A cycle of limits that can't all hold: its weight is constant + slope · p < 0. */
interface CycleWeight {
  constant: number;
  slope: number;
}

/** Strict improvement needed to relax an edge, so rounding can't fake a cycle. */
const RELAX_EPSILON = 1e-10;
/** Below this, a cycle's slope counts as zero: no p fixes it. */
const SLOPE_EPSILON = 1e-12;
/** A parameter this many times the starting guess counts as unbounded. */
const UNBOUNDED_FACTOR = 1e7;
/** Cuts allowed per search; each is a distinct cycle, so few are ever needed. */
const MAX_CUTS = 500;

/** The cycle that makes the limits fail at `p`, or null when they all hold. */
function violatedCycle(
  nodeCount: number,
  limits: readonly ParametricLimit[],
  p: number
): CycleWeight | null {
  const dist = new Float64Array(nodeCount);
  const parentLimit = new Int32Array(nodeCount).fill(-1);
  const weights = limits.map((l) => l.constant + l.slope * p);
  const stamp = new Int32Array(nodeCount);

  const relax = (i: number): boolean => {
    const l = limits[i]!;
    const candidate = dist[l.from]! + weights[i]!;
    if (candidate < dist[l.to]! - RELAX_EPSILON) {
      dist[l.to] = candidate;
      parentLimit[l.to] = i;
      return true;
    }
    return false;
  };

  // A cycle in the parent links is a negative cycle; find one if it formed.
  const parentCycle = (round: number): CycleWeight | null => {
    for (let start = 0; start < nodeCount; start++) {
      const mark = round * nodeCount + start + 1;
      let node = start;
      while (node >= 0 && stamp[node] !== mark) {
        if (stamp[node]! > round * nodeCount) break; // walked by an earlier start this round
        stamp[node] = mark;
        const via = parentLimit[node]!;
        node = via >= 0 ? limits[via]!.from : -1;
      }
      if (node >= 0 && stamp[node] === mark) {
        let constant = 0;
        let slope = 0;
        let at = node;
        do {
          const l = limits[parentLimit[at]!]!;
          constant += l.constant;
          slope += l.slope;
          at = l.from;
        } while (at !== node);
        return { constant, slope };
      }
    }
    return null;
  };

  // Bellman-Ford from a virtual source tied to every node, alternating the
  // sweep direction so chains settle in a pass or two whichever way they run.
  for (let round = 0; round <= nodeCount; round++) {
    let changed = false;
    if (round % 2 === 0) {
      for (let i = 0; i < limits.length; i++) changed = relax(i) || changed;
    } else {
      for (let i = limits.length - 1; i >= 0; i--) changed = relax(i) || changed;
    }
    if (!changed) return null;
    const cycle = parentCycle(round);
    if (cycle) return cycle;
  }
  // More rounds than nodes still relaxing means a negative cycle exists; the
  // parent links hold one by now.
  return parentCycle(nodeCount + 1) ?? { constant: -1, slope: 0 };
}

/**
 * The interval of p ≥ 0 for which every limit can hold, or null when none can.
 * `high` is Infinity when p has no upper limit. `guess` is a starting value,
 * ideally inside the interval; it only affects how fast the answer is found.
 */
export function parameterRange(
  nodeCount: number,
  limits: readonly ParametricLimit[],
  guess: number
): { low: number; high: number } | null {
  const start = guess > 0 && Number.isFinite(guess) ? guess : 1;
  const ceiling = start * UNBOUNDED_FACTOR;

  // Find any workable p by cutting at violated cycles' roots.
  let lower = 0;
  let upper = Infinity;
  let p = start;
  let workable: number | null = null;
  for (let cut = 0; cut < MAX_CUTS; cut++) {
    const cycle = violatedCycle(nodeCount, limits, p);
    if (!cycle) {
      workable = p;
      break;
    }
    if (Math.abs(cycle.slope) < SLOPE_EPSILON) return null;
    const root = -cycle.constant / cycle.slope;
    if (cycle.slope > 0) lower = Math.max(lower, root);
    else upper = Math.min(upper, root);
    if (lower > upper) return null;
    p = cycle.slope > 0 ? lower : upper;
  }
  if (workable === null) return null;

  // Walk down from below: each cut lifts p to a root no workable p lies under.
  let low = lower;
  for (let cut = 0; cut < MAX_CUTS; cut++) {
    const cycle = violatedCycle(nodeCount, limits, low);
    if (!cycle) break;
    if (cycle.slope <= SLOPE_EPSILON) {
      low = workable; // rounding at the boundary: settle on the known point
      break;
    }
    low = Math.min(workable, -cycle.constant / cycle.slope);
  }

  // And down from above, starting past where p counts as unbounded.
  if (Math.max(workable, upper === Infinity ? 0 : upper) >= ceiling) {
    return { low, high: Infinity };
  }
  let high = upper === Infinity ? ceiling : upper;
  for (let cut = 0; cut < MAX_CUTS; cut++) {
    const cycle = violatedCycle(nodeCount, limits, high);
    if (!cycle) break;
    if (cycle.slope >= -SLOPE_EPSILON) {
      high = workable;
      break;
    }
    high = Math.max(workable, -cycle.constant / cycle.slope);
  }
  if (high >= ceiling) return { low, high: Infinity };
  return { low, high };
}

/**
 * The most each x[node] − x[anchor] can be (`direction` "from", walking
 * limits forwards from the anchor) or the most x[anchor] − x[node] can be
 * ("to", walking them backwards), for a fixed p at which every limit holds.
 * Infinity where nothing bounds it. The least x[node] − x[anchor] can be is
 * minus the "to" bound. Shortest paths by Bellman-Ford, deterministic.
 */
export function limitBounds(
  nodeCount: number,
  limits: readonly ParametricLimit[],
  p: number,
  anchor: number,
  direction: "from" | "to"
): Float64Array {
  const dist = new Float64Array(nodeCount).fill(Infinity);
  dist[anchor] = 0;
  const weights = limits.map((l) => l.constant + l.slope * p);
  const tail = (l: ParametricLimit) => (direction === "from" ? l.from : l.to);
  const head = (l: ParametricLimit) => (direction === "from" ? l.to : l.from);
  for (let round = 0; round <= nodeCount; round++) {
    let changed = false;
    const relax = (i: number) => {
      const l = limits[i]!;
      const candidate = dist[tail(l)]! + weights[i]!;
      if (candidate < dist[head(l)]! - RELAX_EPSILON) {
        dist[head(l)] = candidate;
        changed = true;
      }
    };
    if (round % 2 === 0) for (let i = 0; i < limits.length; i++) relax(i);
    else for (let i = limits.length - 1; i >= 0; i--) relax(i);
    if (!changed) break;
  }
  return dist;
}
