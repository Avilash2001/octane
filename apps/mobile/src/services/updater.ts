import * as Updates from "expo-updates";
import { getAppVersion } from "@/services/app-version";
import type { UpdaterPort } from "@/services/updater-port";

/**
 * Over-the-air updates can only run in a release build with expo-updates on:
 * never in development or Expo Go, where `checkForUpdateAsync` rejects.
 */
function otaUpdatesActive(): boolean {
  return !__DEV__ && Updates.isEnabled;
}

/**
 * The phone's real updater: EAS Update over the air. app.json sets
 * `checkAutomatically: NEVER`, so nothing downloads or applies except through
 * here. A downloaded update the user doesn't restart into still loads on the
 * next cold launch, because expo-updates launches the newest one it has.
 */
export const deviceUpdater: UpdaterPort = {
  supported: true,
  currentVersion() {
    const version = getAppVersion();
    // Running an OTA update: name it, so bug reports say which one.
    if (Updates.isEmbeddedLaunch || !Updates.updateId) return version;
    return `${version} · ${Updates.updateId.slice(0, 8)}`;
  },
  async check(onDownloading) {
    if (!otaUpdatesActive()) return null;
    const found = await Updates.checkForUpdateAsync();
    if (!found.isAvailable && !found.isRollBackToEmbedded) return null;
    onDownloading();
    const fetched = await Updates.fetchUpdateAsync();
    return fetched.isNew || fetched.isRollBackToEmbedded ? "ota" : null;
  },
  async apply() {
    await Updates.reloadAsync();
  },
};
