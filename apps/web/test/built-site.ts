// Seam 1 of spec #63: the built site.
//
// The global setup (test/global-setup.ts) builds the site once for each value
// of the launch setting. Tests then read the generated files, as a browser or a
// crawler would see them, and never look inside components.
//
// Run one file on its own with:
//   node --test --test-global-setup=test/global-setup.ts test/<name>.test.ts
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse, type HTMLElement } from "node-html-parser";

/** The launch setting's two values (spec #63, "Launch setting"). */
export type LaunchStage = "before-production" | "in-production";
export const LAUNCH_STAGES: readonly LaunchStage[] = ["before-production", "in-production"];

/** A build the tests can read: one per launch setting, or one a test makes for itself with buildSite. */
export type BuildName = LaunchStage | "with-portrait";

/** Where the site is served (spec #63, "Where it lives"). */
export const SITE_ORIGIN = "https://octane.avilash.org";

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const outRoot = path.join(webRoot, ".built-site");

const outDir = (build: BuildName) => path.join(outRoot, build);

/**
 * Builds the site with the given launch setting into its own folder. A test
 * that needs another setting too gives its build a name and that setting's
 * environment variable.
 */
export function buildSite(stage: LaunchStage, name: BuildName = stage, env: Record<string, string> = {}): void {
  const dir = outDir(name);
  rmSync(dir, { recursive: true, force: true });
  const astroPkg = createRequire(import.meta.url).resolve("astro/package.json");
  const astroBin = path.join(path.dirname(astroPkg), "bin", "astro.mjs");
  const run = spawnSync(process.execPath, [astroBin, "build", "--outDir", dir], {
    cwd: webRoot,
    encoding: "utf8",
    env: { ...process.env, OCTANE_LAUNCH_STAGE: stage, ...env, ASTRO_TELEMETRY_DISABLED: "1" },
  });
  if (run.status !== 0) {
    throw new Error(`The site failed to build (${name}):\n${run.stdout}\n${run.stderr}`);
  }
}

export interface BuiltFile {
  /** Path inside the build, with forward slashes, e.g. "_astro/index.abc.css". */
  readonly path: string;
  readonly text: string;
}

export interface BuiltPage extends BuiltFile {
  /** The address the page is served at, e.g. "/" or "/privacy/". */
  readonly url: string;
  readonly doc: HTMLElement;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) {
    throw new Error(`No build at ${dir}. Run the tests with --test-global-setup=test/global-setup.ts.`);
  }
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

/** Every file in the build whose name ends with one of the extensions. */
export function builtFiles(build: BuildName, ...extensions: string[]): BuiltFile[] {
  const dir = outDir(build);
  return walk(dir)
    .filter((file) => extensions.some((ext) => file.endsWith(ext)))
    .map((file) => ({
      path: path.relative(dir, file).split(path.sep).join("/"),
      text: readFileSync(file, "utf8"),
    }));
}

/** Where a file of the build sits on disk ("social-preview.png", "_astro/x.woff2"). */
export function outPath(build: BuildName, file: string): string {
  return path.join(outDir(build), ...file.split("/"));
}

/** True when the build has a file at this path ("social-preview.png", "_astro/x.woff2"). */
export function hasBuiltFile(build: BuildName, file: string): boolean {
  return existsSync(outPath(build, file));
}

const toPage = (file: BuiltFile): BuiltPage => ({
  ...file,
  url: "/" + file.path.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, ""),
  doc: parse(file.text, { comment: false }),
});

/** Every HTML page in the build. */
export function builtPages(build: BuildName): BuiltPage[] {
  return builtFiles(build, ".html").map(toPage);
}

/** One page by its address ("/", "/privacy/"); fails if the build has none. */
export function builtPage(build: BuildName, url: string): BuiltPage {
  const page = builtPages(build).find((p) => p.url === url);
  if (!page) throw new Error(`The ${build} build has no page at ${url}`);
  return page;
}

/** The text a reader sees: entities decoded, whitespace collapsed, curly apostrophes straightened. */
export function textOf(el: HTMLElement): string {
  return el.text.replace(/\s+/g, " ").replace(/[\u2018\u2019]/g, "'").trim();
}

/** Pages a search engine may index (no robots noindex). */
export function isIndexable(page: BuiltPage): boolean {
  const robots = page.doc.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "";
  return !/noindex/i.test(robots);
}
