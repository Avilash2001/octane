import * as PlayUpdates from "expo-in-app-updates";
import * as Updates from "expo-updates";
import { getAppVersion } from "@/services/app-version";
import {
  createUpdater,
  UpdateDeclinedError,
  type UpdateSource,
} from "@/services/updater-port";

/**
 * Over-the-air updates can only run in a release build with expo-updates on:
 * never in development or Expo Go, where `checkForUpdateAsync` rejects.
 */
function otaUpdatesActive(): boolean {
  return !__DEV__ && Updates.isEnabled;
}

/**
 * EAS Update over the air. app.json sets `checkAutomatically: NEVER`, so
 * nothing downloads or applies except through here. A downloaded update the
 * user doesn't restart into still loads on the next cold launch, because
 * expo-updates launches the newest one it has.
 */
const otaUpdates: UpdateSource = {
  kind: "ota",
  async check(onDownloading) {
    if (!otaUpdatesActive()) return false;
    const found = await Updates.checkForUpdateAsync();
    if (!found.isAvailable && !found.isRollBackToEmbedded) return false;
    onDownloading();
    const fetched = await Updates.fetchUpdateAsync();
    return fetched.isNew || fetched.isRollBackToEmbedded;
  },
  async apply() {
    await Updates.reloadAsync();
  },
};

/**
 * Listens for the end of a Play download: ready, declined (the user said no
 * to Play's prompt or cancelled the download) or failed. Listen before asking
 * Play anything, so a download that ends meanwhile isn't missed.
 */
function watchPlayDownload() {
  let stop = () => {};
  const done = new Promise<boolean>((resolve, reject) => {
    const removers = [
      PlayUpdates.addUpdateListener("updateDownloaded", () => resolve(true)),
      PlayUpdates.addUpdateListener("updateCancelled", () =>
        reject(new UpdateDeclinedError())
      ),
      PlayUpdates.addUpdateListener("updateFailed", () =>
        reject(new Error("Google Play couldn't download the update"))
      ),
    ];
    stop = () => removers.forEach((remove) => remove());
  });
  // Settled before anyone awaits it (an early return): not an unhandled rejection.
  done.catch(() => {});
  // The executor ran synchronously, so `stop` already removes the listeners.
  return { done, stop };
}

/**
 * Google Play In-App Updates, flexible flow, Android only. Play shows its own
 * "Update available" prompt; once the user accepts, the build downloads in the
 * background and waits. Applying it is Play's complete-update, which installs
 * and restarts the app.
 *
 * expo-in-app-updates is patched (patches/) so a finished download waits for
 * `completeUpdate()` instead of installing at once, and reports failures
 * instead of opening the Play Store. A download the user doesn't install stays
 * with Play: the next launch's check finds it and offers it again.
 */
const playUpdates: UpdateSource = {
  kind: "store",
  async check(onDownloading) {
    // Play only answers release builds it installed.
    if (__DEV__) return false;
    const download = watchPlayDownload();
    try {
      const info = await PlayUpdates.checkForUpdate();
      if (info.downloaded) return true;
      if (!info.downloading) {
        if (!info.updateAvailable || !info.flexibleAllowed) return false;
        if (!(await PlayUpdates.startUpdate(false))) return false;
      }
      onDownloading();
      return await download.done;
    } finally {
      download.stop();
    }
  },
  async apply() {
    await PlayUpdates.completeUpdate();
  },
};

/**
 * The phone's real updater: a compatible OTA update first, otherwise a new
 * store build from Play. iOS isn't on the App Store yet, so it gets OTA only.
 * Both do nothing in development and Expo Go.
 */
export const deviceUpdater = createUpdater({
  currentVersion() {
    const version = getAppVersion();
    // Running an OTA update: name it, so bug reports say which one.
    if (Updates.isEmbeddedLaunch || !Updates.updateId) return version;
    return `${version} · ${Updates.updateId.slice(0, 8)}`;
  },
  sources:
    process.env.EXPO_OS === "android" ? [otaUpdates, playUpdates] : [otaUpdates],
});
