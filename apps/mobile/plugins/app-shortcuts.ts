import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withInfoPlist,
  withStringsXml,
  type ConfigPlugin,
  type InfoPlist,
} from "expo/config-plugins";

/**
 * The app's long-press shortcuts: an Android launcher shortcut and an iOS
 * Home Screen quick action, each a deep link into the app (spec #47).
 *
 * Android launches a static shortcut's VIEW intent as an ordinary deep link.
 * iOS hands a quick action to the app delegate, not to Linking; the
 * `app-shortcuts` local module turns the item's `url` into a deep link.
 */
interface AppShortcut {
  /** Stable id: the Android shortcutId and the iOS item type's suffix. */
  id: string;
  label: string;
  /** The deep link's path and query, after `<scheme>://`. */
  path: string;
  /** SF Symbol for the iOS quick action. */
  iosSymbol: string;
}

const SHORTCUTS: readonly AppShortcut[] = [
  {
    id: "scan-fill-up",
    label: "Scan Fill-Up",
    path: "add-fillup?scan=camera",
    iosSymbol: "camera.viewfinder",
  },
];

type PlistValue = NonNullable<InfoPlist[string]>;
type PlistItem = { [key: string]: PlistValue };
type ManifestActivity = AndroidConfig.Manifest.ManifestActivity & {
  "meta-data"?: AndroidConfig.Manifest.ManifestMetaData[];
};

/** Resource names allow only [a-z0-9_]. */
function resourceName(shortcut: AppShortcut): string {
  return shortcut.id.replace(/-/g, "_");
}

const SHORTCUTS_META_DATA = "android.app.shortcuts";

// Lucide's "camera" (the Scan slots' icon) in champagne on the canvas, sized
// as a 48dp shortcut icon: a 44dp circle around a 24dp glyph.
const SCAN_ICON = `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="48dp"
    android:height="48dp"
    android:viewportWidth="48"
    android:viewportHeight="48">
  <path
      android:fillColor="#070709"
      android:pathData="M24,2a22,22 0 1,0 0,44a22,22 0 1,0 0,-44z" />
  <group android:translateX="12" android:translateY="12">
    <path
        android:strokeColor="#DFC07C"
        android:strokeWidth="2"
        android:strokeLineCap="round"
        android:strokeLineJoin="round"
        android:pathData="M14.5,4h-5L7,7H4a2,2 0 0,0 -2,2v9a2,2 0 0,0 2,2h16a2,2 0 0,0 2,-2V9a2,2 0 0,0 -2,-2h-3l-2.5,-3z" />
    <path
        android:strokeColor="#DFC07C"
        android:strokeWidth="2"
        android:pathData="M9,13a3,3 0 1,0 6,0a3,3 0 1,0 -6,0z" />
  </group>
</vector>
`;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function shortcutsXml(scheme: string, packageName: string): string {
  const items = SHORTCUTS.map((shortcut) => {
    const name = resourceName(shortcut);
    return `  <shortcut
      android:shortcutId="${shortcut.id}"
      android:enabled="true"
      android:icon="@drawable/ic_shortcut_${name}"
      android:shortcutShortLabel="@string/shortcut_${name}">
    <intent
        android:action="android.intent.action.VIEW"
        android:data="${escapeXml(shortcutUrl(scheme, shortcut))}"
        android:targetPackage="${packageName}"
        android:targetClass="${packageName}.MainActivity" />
  </shortcut>`;
  });
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${items.join("\n")}
</shortcuts>
`;
}

const withAndroidLauncherShortcuts: ConfigPlugin = (config) => {
  config = withAndroidManifest(config, (config) => {
    const activity: ManifestActivity = AndroidConfig.Manifest.getMainActivityOrThrow(
      config.modResults
    );
    const metaData = (activity["meta-data"] ?? []).filter(
      (item) => item.$["android:name"] !== SHORTCUTS_META_DATA
    );
    metaData.push({
      $: { "android:name": SHORTCUTS_META_DATA, "android:resource": "@xml/shortcuts" },
    });
    activity["meta-data"] = metaData;
    return config;
  });

  config = withStringsXml(config, (config) => {
    config.modResults = AndroidConfig.Strings.setStringItem(
      SHORTCUTS.map((shortcut) => ({
        $: { name: `shortcut_${resourceName(shortcut)}` },
        _: shortcut.label,
      })),
      config.modResults
    );
    return config;
  });

  return withDangerousMod(config, [
    "android",
    async (config) => {
      const packageName = config.android?.package;
      if (!packageName) throw new Error("app-shortcuts: the app config needs `android.package`.");
      const res = join(config.modRequest.platformProjectRoot, "app", "src", "main", "res");
      await mkdir(join(res, "xml"), { recursive: true });
      await mkdir(join(res, "drawable"), { recursive: true });
      await writeFile(join(res, "xml", "shortcuts.xml"), shortcutsXml(schemeOf(config), packageName));
      for (const shortcut of SHORTCUTS) {
        await writeFile(join(res, "drawable", `ic_shortcut_${resourceName(shortcut)}.xml`), SCAN_ICON);
      }
      return config;
    },
  ]);
};

function shortcutUrl(scheme: string, shortcut: AppShortcut): string {
  return `${scheme}://${shortcut.path}`;
}

function schemeOf(config: { scheme?: string | string[] }): string {
  const scheme = Array.isArray(config.scheme) ? config.scheme[0] : config.scheme;
  if (!scheme) throw new Error("app-shortcuts: the app config needs a `scheme` for its deep links.");
  return scheme;
}

const withIosQuickActions: ConfigPlugin = (config) =>
  withInfoPlist(config, (config) => {
    const scheme = schemeOf(config);
    const bundleId = config.ios?.bundleIdentifier ?? config.slug;
    const ours = SHORTCUTS.map((shortcut): PlistItem => ({
      UIApplicationShortcutItemType: `${bundleId}.${shortcut.id}`,
      UIApplicationShortcutItemTitle: shortcut.label,
      UIApplicationShortcutItemIconSymbolName: shortcut.iosSymbol,
      UIApplicationShortcutItemUserInfo: { url: shortcutUrl(scheme, shortcut) },
    }));
    const ourTypes = new Set(ours.map((item) => item.UIApplicationShortcutItemType));
    const existing = (config.modResults.UIApplicationShortcutItems ?? []) as PlistItem[];
    config.modResults.UIApplicationShortcutItems = [
      ...existing.filter((item) => !ourTypes.has(item.UIApplicationShortcutItemType as string)),
      ...ours,
    ];
    return config;
  });

const withAppShortcuts: ConfigPlugin = (config) =>
  withAndroidLauncherShortcuts(withIosQuickActions(config));

export default withAppShortcuts;
