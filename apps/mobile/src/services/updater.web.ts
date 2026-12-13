import { getAppVersion } from "@/services/app-version";
import type { UpdaterPort } from "@/services/updater-port";

/** The web app updates on reload: no checks, no update row. */
export const deviceUpdater: UpdaterPort = {
  supported: false,
  currentVersion: getAppVersion,
  async check() {
    return null;
  },
  async apply() {},
};
