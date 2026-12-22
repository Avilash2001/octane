/**
 * The portrait setting (spec #63, "Portrait setting"): the owner's photo beside
 * their signature (#83). With none, the letter is signed with the name and city
 * only, and no placeholder stands in.
 */
import type { ImageMetadata } from "astro";
import { letter } from "../../content/letter.ts";
import photo from "./portrait.jpg";

/** The photo, and what it shows, for a reader who cannot see it. */
export type Portrait =
  /** Imported, so the build crops and compresses it. */
  | { src: ImageMetadata; alt: string }
  /** The address of a file in public/, served as it is. */
  | { src: string; alt: string };

/**
 * THE portrait setting. To change the photo, replace portrait.jpg and say what
 * the new one shows; null takes it off the page.
 *
 * Any large, plain photo will do. It is cropped to an upright 4:5 around its
 * middle. This repository is public: remove the photo's metadata first, since a
 * phone writes the place and time into it.
 */
export const PORTRAIT: Portrait | null = {
  src: photo,
  alt: "Avilash Ghosh, in a dark polo shirt, looking at the camera",
};

/**
 * The portrait this build uses: PORTRAIT, unless the OCTANE_PORTRAIT environment
 * variable gives the address of a photo in public/. The built-site tests use the
 * variable; a preview deployment can too. Build time only.
 */
export function portrait(override = process.env.OCTANE_PORTRAIT): Portrait | null {
  return override ? { src: override, alt: letter.name } : PORTRAIT;
}
