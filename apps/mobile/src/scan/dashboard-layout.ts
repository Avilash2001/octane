/**
 * The Dashboard Layout (GLOSSARY.md): where a Vehicle's odometer and fuel
 * gauge sit in this phone's Dashboard Photos, and how its lit and unlit gauge
 * marks look. The Scan Reader looks there first, and hands back an updated
 * candidate that is saved only when the rider seals a Scan with the odometer
 * and Gauge Reading unchanged. Kept on this phone only: it never syncs.
 * Pure TypeScript, like the rest of the Scan Reader.
 */
import type { GaugeReading } from "@octane/core";
import type { ScanBox } from "./scan-reader.ts";

export interface GaugeLayout {
  /**
   * Where the gauge sat, as fractions (0..1) of the frame's width and
   * height, so a frame or photo of another size still finds it.
   */
  box: ScanBox;
  /**
   * How bright its lit and unlit marks were, as a fraction of the way from
   * the panel to the cluster's brightest; absent until a Scan has seen one.
   */
  lit?: number;
  unlit?: number;
}

/**
 * Both boxes are fractions (0..1) of the upright frame, so a live camera
 * frame and a full-size gallery photo share one layout.
 */
export interface DashboardLayout {
  /** Where the odometer sat, as fractions of the frame. */
  odometer?: ScanBox;
  gauge?: GaugeLayout;
}

/** A box in frame pixels as fractions (0..1) of the frame's size. */
export function fractionOfFrame(box: ScanBox, size: { width: number; height: number }): ScanBox {
  return {
    x: box.x / size.width,
    y: box.y / size.height,
    width: box.width / size.width,
    height: box.height / size.height,
  };
}

/**
 * Whether a box sits where a layout says something is (both in the same
 * units): its centre inside the
 * layout's box, give or take one text height in every direction.
 */
export function sitsAt(box: ScanBox, at: ScanBox): boolean {
  const slack = Math.max(box.height, at.height);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  return (
    cx >= at.x - slack &&
    cx <= at.x + at.width + slack &&
    cy >= at.y - slack &&
    cy <= at.y + at.height + slack
  );
}

/** Whether two boxes overlap. */
export function overlaps(a: ScanBox, b: ScanBox): boolean {
  return (
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  );
}

/** The layout with what a new Scan learned laid over what was known before. */
export function mergeDashboardLayout(
  known: DashboardLayout | null | undefined,
  learned: DashboardLayout
): DashboardLayout {
  const gauge = learned.gauge
    ? {
        ...learned.gauge,
        lit: learned.gauge.lit ?? known?.gauge?.lit,
        unlit: learned.gauge.unlit ?? known?.gauge?.unlit,
      }
    : known?.gauge;
  const odometer = learned.odometer ?? known?.odometer;
  return {
    ...(odometer ? { odometer } : {}),
    ...(gauge ? { gauge: withoutUndefined(gauge) } : {}),
  };
}

function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

/**
 * A Dashboard Photo's layout candidate, with the values it was read with: it
 * teaches the Vehicle's layout only if the rider seals those values unchanged.
 */
export interface DashboardLayoutCandidate {
  /** The Vehicle the photo was read for. */
  vehicleId: string;
  layout: DashboardLayout;
  /** The odometer as scanned; null when it wasn't read. */
  odometer: string | null;
  /** The Gauge Reading as scanned; null when it wasn't read. */
  gaugeReading: GaugeReading | null;
}

/**
 * The layout a sealed Fill-Up teaches its Vehicle: the candidate's, when the
 * rider sealed the scanned odometer and Gauge Reading as they were read. A
 * correction never teaches it.
 */
export function layoutToLearn(
  candidate: DashboardLayoutCandidate | null | undefined,
  sealed: { vehicleId: string; odometer: string; gaugeReading: GaugeReading | null }
): DashboardLayout | null {
  if (!candidate || candidate.vehicleId !== sealed.vehicleId) return null;
  if (candidate.odometer !== null && candidate.odometer !== sealed.odometer.trim()) return null;
  if (candidate.gaugeReading !== null && candidate.gaugeReading !== sealed.gaugeReading) {
    return null;
  }
  if (!candidate.layout.odometer && !candidate.layout.gauge) return null;
  return candidate.layout;
}

export function serializeDashboardLayout(layout: DashboardLayout): string {
  return JSON.stringify(layout);
}

const isBox = (value: unknown): value is ScanBox =>
  typeof value === "object" &&
  value !== null &&
  ["x", "y", "width", "height"].every(
    (k) => typeof (value as Record<string, unknown>)[k] === "number"
  );

/** A stored layout, or null for none (empty) or one that can't be read. */
export function parseDashboardLayout(raw: string | null): DashboardLayout | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== "object") return null;
    const layout: DashboardLayout = {};
    if (isBox(parsed.odometer)) layout.odometer = parsed.odometer;
    const gauge = parsed.gauge as Record<string, unknown> | undefined;
    if (gauge && isBox(gauge.box)) {
      layout.gauge = { box: gauge.box };
      if (typeof gauge.lit === "number") layout.gauge.lit = gauge.lit;
      if (typeof gauge.unlit === "number") layout.gauge.unlit = gauge.unlit;
    }
    return layout.odometer || layout.gauge ? layout : null;
  } catch {
    return null;
  }
}
