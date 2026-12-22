// The motion layer comes after the hero (spec #63, story 73): what the page
// loads up front holds no animation library, only the few lines that fetch the
// motion layer once the hero is on screen.
import assert from "node:assert/strict";
import { test } from "node:test";
import { builtFiles, builtPage, type BuiltFile } from "./built-site.ts";

const STAGE = "before-production";

/** Names the libraries leave in their built code: globals, option names, and Lenis's class on <html>. */
const LIBRARIES = {
  GSAP: /_gsap|gsapVersions/,
  ScrollTrigger: /ScrollTrigger/,
  SplitText: /wordDelimiter/,
  Lenis: /lenisVersion|lenis-smooth/,
};

/** The modules a module fetches before it runs: its static imports, not its import() calls. */
const staticImports = (js: string) =>
  [...js.matchAll(/(?:\bfrom\s*|\bimport\s*)["']([^"']+\.js)["']/g)].map((m) => m[1]!.split("/").pop()!);

/** Every script the page runs up front: written into it, linked, preloaded, or imported by one of those. */
function upFront(): string[] {
  const { doc } = builtPage(STAGE, "/");
  const files = new Map(builtFiles(STAGE, ".js", ".mjs").map((f: BuiltFile) => [f.path.split("/").pop()!, f.text]));
  const inline = doc.querySelectorAll("script:not([src])").map((s) => s.textContent);
  const linked = [
    ...doc.querySelectorAll("script[src]").map((s) => s.getAttribute("src")!),
    ...doc.querySelectorAll('link[rel="modulepreload"], link[as="script"]').map((l) => l.getAttribute("href")!),
  ].map((url) => url.split("/").pop()!);

  const scripts = [...inline];
  const queue = [...linked, ...inline.flatMap(staticImports)];
  const met = new Set<string>();
  for (let name = queue.shift(); name; name = queue.shift()) {
    if (met.has(name)) continue;
    met.add(name);
    const js = files.get(name);
    assert.ok(js !== undefined, `the page loads ${name}, which the build does not have`);
    scripts.push(js);
    queue.push(...staticImports(js));
  }
  return scripts;
}

test("the page ships the motion stack, but loads none of it up front", () => {
  const all = builtFiles(STAGE, ".js", ".mjs").map((f) => f.text);
  const first = upFront();
  for (const [name, trace] of Object.entries(LIBRARIES)) {
    assert.ok(all.some((js) => trace.test(js)), `${name} is in the build`);
    assert.ok(!first.some((js) => trace.test(js)), `${name} is not loaded up front`);
  }
});
