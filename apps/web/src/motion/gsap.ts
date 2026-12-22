/**
 * GSAP with the plugins the site uses, registered once. Motion files import it
 * from here. To use another plugin, register and export it here too.
 *
 * Import this only from the motion layer (motion.ts and the effects it lists):
 * a component's own <script> would pull GSAP into the page's first load.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };
