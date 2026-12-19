// PROTOTYPE (spec #63). Shared motion layer: one reduced-motion flag, Lenis
// smooth scroll wired to ScrollTrigger, the intro, and the Vehicle Pass light.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger, SplitText);

export { gsap, ScrollTrigger, SplitText };

/** The single reduced-motion flag: the OS setting, or ?motion=reduced for review. */
export const reduced = () => document.documentElement.classList.contains("rm");
export const activeVariant = () => document.documentElement.dataset.variant ?? "A";
export const isDesktop = () => window.matchMedia("(min-width: 900px)").matches;

let lenis: Lenis | null = null;
let booted = false;

export function boot() {
  if (booted) return lenis;
  booted = true;
  if (!reduced()) {
    lenis = new Lenis({ lerp: 0.11, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis?.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  initPasses();
  // PROTOTYPE review aid: ?shot=<px or CSS selector>&shotoff=<px> scrolls there after load.
  const q = new URLSearchParams(location.search);
  const shot = q.get("shot");
  if (shot) {
    document.fonts.ready.then(() =>
      window.setTimeout(() => {
        const off = Number(q.get("shotoff") ?? 0);
        const el = /^[0-9]+$/.test(shot) ? null : document.querySelector<HTMLElement>(shot);
        const y = (el ? el.getBoundingClientRect().top + window.scrollY : Number(shot)) + off;
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
        else window.scrollTo(0, y);
        ScrollTrigger.update();
      }, 600),
    );
  }
  return lenis;
}

export function scrollTo(target: string | HTMLElement) {
  if (lenis) lenis.scrollTo(target as HTMLElement, { duration: 1.4, offset: -72 });
  else (typeof target === "string" ? document.querySelector(target) : target)?.scrollIntoView();
}

/** Resolves when the intro has handed over (immediately if skipped). */
export function introDone(): Promise<void> {
  return new Promise((resolve) => {
    if (document.documentElement.dataset.intro !== "playing") return resolve();
    window.addEventListener("octane:intro-done", () => resolve(), { once: true });
  });
}

/* ---------------- Vehicle Pass: light that follows pointer or tilt; finishes cycle ---------------- */

function initPasses() {
  const passes = [...document.querySelectorAll<HTMLElement>(`.v-${activeVariant().toLowerCase()} [data-vpass]`)];
  passes.forEach((pass) => {
    const finishes = [...pass.querySelectorAll<HTMLElement>(".vpass__finish")];
    let index = Number(pass.dataset.index ?? 0);
    const show = (i: number) => {
      index = (i + finishes.length) % finishes.length;
      finishes.forEach((f, n) => f.classList.toggle("is-on", n === index));
      pass.dataset.index = String(index);
      pass.dispatchEvent(new CustomEvent("vpass:change", { detail: index }));
    };
    (pass as any).__show = show;
    if (pass.dataset.cycle === "1") {
      const period = reduced() ? 7000 : 4200;
      let timer = window.setInterval(() => show(index + 1), period);
      pass.addEventListener("pointerenter", () => window.clearInterval(timer));
      pass.addEventListener("pointerleave", () => {
        window.clearInterval(timer);
        timer = window.setInterval(() => show(index + 1), period);
      });
    }
    if (reduced()) return;
    const set = (x: number, y: number) => {
      // x, y in 0..1
      pass.style.setProperty("--mx", `${x * 100}%`);
      pass.style.setProperty("--my", `${y * 100}%`);
      pass.style.setProperty("--ry", `${(x - 0.5) * 14}deg`);
      pass.style.setProperty("--rx", `${(0.5 - y) * 10}deg`);
    };
    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType !== "mouse") return;
        const r = pass.getBoundingClientRect();
        const x = Math.min(1.2, Math.max(-0.2, (e.clientX - r.left) / r.width));
        const y = Math.min(1.2, Math.max(-0.2, (e.clientY - r.top) / r.height));
        set(x, y);
      },
      { passive: true },
    );
    window.addEventListener(
      "deviceorientation",
      (e) => {
        if (e.gamma == null || e.beta == null) return;
        const x = 0.5 + Math.max(-0.5, Math.min(0.5, e.gamma / 50));
        const y = 0.5 + Math.max(-0.5, Math.min(0.5, (e.beta - 45) / 60));
        set(x, y);
      },
      { passive: true },
    );
  });
}

/* ---------------- Magnetic primary buttons (desktop, story 76) ---------------- */

export function magnetize(root: ParentNode) {
  if (reduced() || !window.matchMedia("(pointer: fine)").matches) return;
  root.querySelectorAll<HTMLElement>(".neo, [data-magnetic]").forEach((el) => {
    const qx = gsap.quickTo(el, "x", { duration: 0.5, ease: "power3.out" });
    const qy = gsap.quickTo(el, "y", { duration: 0.5, ease: "power3.out" });
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      qx((e.clientX - (r.left + r.width / 2)) * 0.18);
      qy((e.clientY - (r.top + r.height / 2)) * 0.28);
    });
    el.addEventListener("pointerleave", () => {
      qx(0);
      qy(0);
    });
  });
}

/* ---------------- Odometer-style number roll ---------------- */

export function rollNumber(el: HTMLElement, to: number, opts: { decimals?: number; prefix?: string; suffix?: string; duration?: number } = {}) {
  const { decimals = 0, prefix = "", suffix = "", duration = 1.2 } = opts;
  const fmt = (v: number) =>
    prefix + v.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
  if (reduced()) {
    el.textContent = fmt(to);
    return;
  }
  const o = { v: 0 };
  gsap.to(o, { v: to, duration, ease: "expo.out", onUpdate: () => (el.textContent = fmt(o.v)) });
}

/* ---------------- Signature draw ---------------- */

export function drawSignature(svg: SVGElement, trigger: Element) {
  const paths = svg.querySelectorAll("path");
  if (reduced()) return;
  gsap.set(paths, { strokeDashoffset: 1 });
  gsap.to(paths, {
    strokeDashoffset: 0,
    duration: 1.6,
    ease: "power2.inOut",
    stagger: 0.35,
    scrollTrigger: { trigger, start: "top 80%" },
  });
}

/* ---------- Hover tilt with a sheen that follows the cursor (fine pointers) ---------- */

export function tiltOnHover(el: HTMLElement, max = 5) {
  if (reduced() || !window.matchMedia("(pointer: fine)").matches) return;
  el.classList.add("tilt");
  gsap.set(el, { transformPerspective: 1100 });
  const rx = gsap.quickTo(el, "rotationX", { duration: 0.7, ease: "power3.out" });
  const ry = gsap.quickTo(el, "rotationY", { duration: 0.7, ease: "power3.out" });
  el.addEventListener("pointermove", (e) => {
    if (el.matches(":focus-within")) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    ry((x - 0.5) * max * 2);
    rx((0.5 - y) * max * 1.4);
    el.style.setProperty("--mx", `${x * 100}%`);
    el.style.setProperty("--my", `${y * 100}%`);
    el.style.setProperty("--sheen", "1");
  });
  el.addEventListener("pointerleave", () => {
    rx(0);
    ry(0);
    el.style.setProperty("--sheen", "0");
  });
}
