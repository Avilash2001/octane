import { defineConfig } from "astro/config";

// PROTOTYPE (spec #63): minimal static Astro app hosting /prototype/landing.
export default defineConfig({
  output: "static",
  server: { port: 4321 },
});
