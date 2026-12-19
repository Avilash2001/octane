// Renders the social preview image and the home-screen icon into public/ with
// headless Chrome. Run it again after the store screenshots or the hero copy
// change:
//
//   node scripts/social-preview/make.ts
//
// Set CHROME_PATH if Chrome is not in a usual place.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, "../../public");

const candidates = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];
const chrome = candidates.find((c): c is string => Boolean(c && existsSync(c)));
if (!chrome) throw new Error("Chrome not found; set CHROME_PATH.");

function render(template: string, out: string, width: number, height: number): void {
  // A throwaway profile, so the run never touches anyone's own browser profile.
  const profile = path.join(os.tmpdir(), `octane-social-preview-${process.pid}`);
  mkdirSync(profile, { recursive: true });
  try {
    const run = spawnSync(
      chrome!,
      [
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--allow-file-access-from-files",
        "--force-device-scale-factor=1",
        "--virtual-time-budget=4000",
        `--user-data-dir=${profile}`,
        `--window-size=${width},${height}`,
        `--screenshot=${out}`,
        pathToFileURL(path.join(here, template)).href,
      ],
      { encoding: "utf8" },
    );
    if (run.status !== 0 || !existsSync(out)) {
      throw new Error(`Chrome failed to render ${template}:\n${run.stdout}\n${run.stderr}`);
    }
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
}

mkdirSync(publicDir, { recursive: true });
render("social-preview.html", path.join(publicDir, "social-preview.png"), 1200, 630);
render("touch-icon.html", path.join(publicDir, "apple-touch-icon.png"), 180, 180);
console.log(`Wrote social-preview.png and apple-touch-icon.png to ${publicDir}`);
