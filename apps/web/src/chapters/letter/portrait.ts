/**
 * The portrait setting (spec #63, "Portrait setting"): the owner's photo beside
 * their signature, once there is one (#83). Until then the letter is signed
 * with the name and city only, and no placeholder stands in.
 */
import type { ImageMetadata } from "astro";
import { letter } from "../../content/letter.ts";

/** The photo, and what it shows, for a reader who cannot see it. */
export type Portrait =
  /** Imported, so the build crops and compresses it. */
  | { src: ImageMetadata; alt: string }
  /** The address of a file in public/, served as it is. */
  | { src: string; alt: string };

/**
 * THE portrait setting. To switch it on, put the photo in this folder and name
 * it here:
 *
 *   import photo from "./portrait.jpg";
 *   export const PORTRAIT: Portrait | null = { src: photo, alt: "Avilash Ghosh with the car" };
 *
 * Any large, plain photo will do. It is cropped to an upright 4:5 around its
 * middle.
 */
export const PORTRAIT: Portrait | null = null;

/**
 * The portrait this build uses: PORTRAIT, unless the OCTANE_PORTRAIT environment
 * variable gives the address of a photo in public/. The built-site tests use the
 * variable; a preview deployment can too. Build time only.
 */
export function portrait(override = process.env.OCTANE_PORTRAIT): Portrait | null {
  return override ? { src: override, alt: letter.name } : PORTRAIT;
}
