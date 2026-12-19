import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { ExpoConfig } from "expo/config";
import type { ExportedConfig } from "expo/config-plugins";
import withAppShortcuts from "../../plugins/app-shortcuts.ts";

// The "Scan Fill-Up" app shortcut is native config, written at prebuild by
// the app's own config plugin. These run its mods the way prebuild does.

const APP: ExpoConfig = {
  name: "Octane",
  slug: "octane",
  scheme: "octane",
  ios: { bundleIdentifier: "com.octane.fueltracker" },
  android: { package: "com.octane.fueltracker" },
};

type ModRun = (config: unknown) => Promise<{ modResults: unknown }>;

/** Runs one of the plugin's mods on `modResults`, as `expo prebuild` would. */
async function runMod<T>(
  platform: "ios" | "android",
  mod: string,
  modResults: T,
  platformProjectRoot = "/tmp/octane"
): Promise<T> {
  const config: ExportedConfig = withAppShortcuts({ ...APP });
  const mods = config.mods as Record<string, Record<string, ModRun>> | undefined;
  const run = mods?.[platform]?.[mod];
  assert.ok(run, `the plugin has no ${platform} ${mod} mod`);
  const result = await run({
    ...config,
    modResults,
    modRequest: {
      platform,
      modName: mod,
      projectRoot: "/tmp",
      platformProjectRoot,
      introspect: false,
    },
  });
  return result.modResults as T;
}

const SCAN_ITEM = {
  UIApplicationShortcutItemType: "com.octane.fueltracker.scan-fill-up",
  UIApplicationShortcutItemTitle: "Scan Fill-Up",
  UIApplicationShortcutItemIconSymbolName: "camera.viewfinder",
  UIApplicationShortcutItemUserInfo: { url: "octane://add-fillup?scan=camera" },
};

describe("app shortcuts config plugin: iOS Home Screen quick action", () => {
  it("adds a Scan Fill-Up quick action that deep-links to the camera", async () => {
    const plist = await runMod("ios", "infoPlist", {
      CFBundleDisplayName: "Octane",
    } as Record<string, unknown>);

    assert.deepEqual(plist.UIApplicationShortcutItems, [SCAN_ITEM]);
    assert.equal(plist.CFBundleDisplayName, "Octane");
  });

  it("replaces its own quick action on a second prebuild and keeps any other", async () => {
    const other = {
      UIApplicationShortcutItemType: "com.example.other",
      UIApplicationShortcutItemTitle: "Other",
    };
    const plist = await runMod("ios", "infoPlist", {
      UIApplicationShortcutItems: [other, { ...SCAN_ITEM, UIApplicationShortcutItemTitle: "Old" }],
    } as Record<string, unknown>);

    assert.deepEqual(plist.UIApplicationShortcutItems, [other, SCAN_ITEM]);
  });
});

describe("app shortcuts config plugin: Android launcher shortcut", () => {
  const manifest = (): {
    manifest: {
      $: Record<string, string>;
      application: { $: Record<string, string>; activity: Record<string, unknown>[] }[];
    };
  } => ({
    manifest: {
      $: { "xmlns:android": "http://schemas.android.com/apk/res/android" },
      application: [
        {
          $: { "android:name": ".MainApplication" },
          activity: [{ $: { "android:name": ".MainActivity" } }],
        },
      ],
    },
  });

  it("points the launcher activity at the shortcuts resource", async () => {
    const result = await runMod("android", "manifest", manifest());

    assert.deepEqual(result.manifest.application[0]?.activity[0], {
      $: { "android:name": ".MainActivity" },
      "meta-data": [
        { $: { "android:name": "android.app.shortcuts", "android:resource": "@xml/shortcuts" } },
      ],
    });
    // A second prebuild doesn't add it twice.
    const again = await runMod("android", "manifest", result);
    assert.equal((again.manifest.application[0]?.activity[0]?.["meta-data"] as unknown[]).length, 1);
  });

  it("labels the shortcut with a string resource", async () => {
    const strings = await runMod("android", "strings", { resources: { string: [] } });

    assert.deepEqual(strings.resources.string, [
      { $: { name: "shortcut_scan_fill_up" }, _: "Scan Fill-Up" },
    ]);
  });

  it("writes a static Scan Fill-Up shortcut that deep-links to the camera, with its icon", async () => {
    const androidRoot = await mkdtemp(join(tmpdir(), "octane-shortcuts-"));
    try {
      await runMod("android", "dangerous", {}, androidRoot);
      const res = join(androidRoot, "app", "src", "main", "res");
      const xml = await readFile(join(res, "xml", "shortcuts.xml"), "utf8");

      assert.match(xml, /<shortcuts xmlns:android="http:\/\/schemas.android.com\/apk\/res\/android">/);
      assert.match(xml, /android:shortcutId="scan-fill-up"/);
      assert.match(xml, /android:shortcutShortLabel="@string\/shortcut_scan_fill_up"/);
      assert.match(xml, /android:icon="@drawable\/ic_shortcut_scan_fill_up"/);
      assert.match(xml, /android:action="android.intent.action.VIEW"/);
      assert.match(xml, /android:data="octane:\/\/add-fillup\?scan=camera"/);
      assert.match(xml, /android:targetPackage="com.octane.fueltracker"/);
      assert.match(xml, /android:targetClass="com.octane.fueltracker.MainActivity"/);

      const icon = await readFile(join(res, "drawable", "ic_shortcut_scan_fill_up.xml"), "utf8");
      assert.match(icon, /^<vector /);
    } finally {
      await rm(androidRoot, { recursive: true, force: true });
    }
  });
});
