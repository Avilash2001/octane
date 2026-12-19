import type { Gauge } from "./types.ts";

export type ModelProfileKind = "scooter" | "motorcycle" | "car";

/**
 * Model Profile: bundled reference figures for a popular make and model, used
 * to prefill a new Vehicle's Tank Capacity and gauge. The claimed Fuel Economy
 * is reference data only: it may be shown until Octane has inferred its own,
 * and never feeds the inference (ADR 0004).
 *
 * Figures are metric whatever the Vehicle's units; convert on use.
 */
export interface ModelProfile {
  /** Stable slug, e.g. "tvs-jupiter-125". */
  id: string;
  make: string;
  model: string;
  kind: ModelProfileKind;
  tankCapacityLitres: number;
  gauge: Gauge;
  /** The manufacturer's (or ARAI-certified) claimed Fuel Economy, in km/L. */
  claimedEconomyKmPerLitre: number;
}

function profile(
  make: string,
  model: string,
  kind: ModelProfileKind,
  tankCapacityLitres: number,
  gauge: Gauge,
  claimedEconomyKmPerLitre: number
): ModelProfile {
  return {
    id: normalize(`${make} ${model}`).replace(/ /g, "-"),
    make,
    model,
    kind,
    tankCapacityLitres,
    gauge,
    claimedEconomyKmPerLitre,
  };
}

const NEEDLE: Gauge = { type: "needle" };
const bars = (barCount: number): Gauge => ({ type: "bars", barCount });

/**
 * Hand-curated from manufacturer spec sheets, most popular first within each
 * kind (the autocomplete keeps this order among equal matches). Bar counts are
 * the fuel gauge's segments on a full tank; the rider can always change them.
 */
export const MODEL_PROFILES: readonly ModelProfile[] = [
  // Scooters
  profile("Honda", "Activa 6G", "scooter", 5.3, NEEDLE, 50),
  profile("TVS", "Jupiter 125", "scooter", 5.1, bars(5), 50),
  profile("Suzuki", "Access 125", "scooter", 5.3, bars(6), 45),
  profile("Honda", "Activa 125", "scooter", 5.3, bars(6), 47),
  profile("TVS", "Jupiter", "scooter", 5.1, bars(5), 50),
  profile("TVS", "Ntorq 125", "scooter", 5.8, bars(6), 45),
  profile("Honda", "Dio", "scooter", 5.3, NEEDLE, 48),
  profile("Suzuki", "Burgman Street 125", "scooter", 5.5, bars(6), 48),
  profile("Yamaha", "Fascino 125", "scooter", 5.2, bars(5), 68),
  profile("Yamaha", "RayZR 125", "scooter", 5.2, bars(5), 68),
  profile("Hero", "Pleasure Plus", "scooter", 4.8, bars(5), 50),
  profile("Hero", "Destini 125", "scooter", 5, bars(5), 59),
  // Motorcycles
  profile("Hero", "Splendor Plus", "motorcycle", 9.8, NEEDLE, 70),
  profile("Hero", "HF Deluxe", "motorcycle", 9.6, NEEDLE, 70),
  profile("Honda", "Shine 125", "motorcycle", 10.5, NEEDLE, 55),
  profile("Bajaj", "Platina 100", "motorcycle", 11, NEEDLE, 72),
  profile("Honda", "SP 125", "motorcycle", 11.2, bars(6), 60),
  profile("Bajaj", "Pulsar 150", "motorcycle", 15, bars(5), 47),
  profile("TVS", "Raider 125", "motorcycle", 10, bars(6), 56),
  profile("TVS", "Apache RTR 160 4V", "motorcycle", 12, bars(6), 47),
  profile("Royal Enfield", "Classic 350", "motorcycle", 13, bars(5), 35),
  profile("Royal Enfield", "Hunter 350", "motorcycle", 13, bars(5), 36),
  profile("Yamaha", "FZ-S", "motorcycle", 13, bars(6), 49),
  profile("Yamaha", "R15 V4", "motorcycle", 11, bars(6), 45),
  // Hatchbacks
  profile("Maruti Suzuki", "Swift", "car", 37, NEEDLE, 24.8),
  profile("Maruti Suzuki", "WagonR", "car", 32, NEEDLE, 24.35),
  profile("Maruti Suzuki", "Baleno", "car", 37, NEEDLE, 22.35),
  profile("Maruti Suzuki", "Alto K10", "car", 27, NEEDLE, 24.39),
  profile("Maruti Suzuki", "Celerio", "car", 32, NEEDLE, 25.24),
  profile("Hyundai", "Grand i10 Nios", "car", 37, NEEDLE, 18.9),
  profile("Hyundai", "i20", "car", 37, NEEDLE, 20.35),
  profile("Tata", "Tiago", "car", 35, NEEDLE, 20.09),
  profile("Tata", "Altroz", "car", 37, NEEDLE, 19.33),
];

/** The make and model as one name, as typed into a Vehicle's make and model. */
export function modelProfileLabel(profile: ModelProfile): string {
  return `${profile.make} ${profile.model}`;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const BY_LABEL = new Map(
  MODEL_PROFILES.map((p) => [normalize(modelProfileLabel(p)), p] as const)
);

/**
 * The Model Profile whose make and model is exactly this text (ignoring case,
 * spacing and punctuation), or null for free text.
 */
export function findModelProfile(makeModel: string | null | undefined): ModelProfile | null {
  if (!makeModel) return null;
  return BY_LABEL.get(normalize(makeModel)) ?? null;
}

/**
 * Autocomplete: profiles where every typed word starts some word of the make
 * and model. Matches starting at the make come first; otherwise table order.
 */
export function searchModelProfiles(query: string, limit = 5): ModelProfile[] {
  const typed = normalize(query);
  if (!typed) return [];
  const queryWords = typed.split(" ");
  const matches: { profile: ModelProfile; leading: boolean }[] = [];
  for (const p of MODEL_PROFILES) {
    const label = normalize(modelProfileLabel(p));
    const words = label.split(" ");
    if (!queryWords.every((q) => words.some((w) => w.startsWith(q)))) continue;
    matches.push({ profile: p, leading: label.startsWith(typed) });
  }
  matches.sort((a, b) => Number(b.leading) - Number(a.leading));
  return matches.slice(0, limit).map((m) => m.profile);
}
