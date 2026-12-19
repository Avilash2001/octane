import { defineConfig } from "astro/config";

// The Octane landing site (spec #63): fully static, served by Vercel at the
// site address below. The tests build it into their own folder with --outDir.
export default defineConfig({
  site: "https://octane.avilash.org",
  output: "static",
  build: { format: "directory" },
  // A class passed to a child component carries the parent's scope, so a
  // chapter can place a shared component (`<PlayCta class="hero__cta" />`).
  scopedStyleStrategy: "class",
  server: { port: 4321 },
});
