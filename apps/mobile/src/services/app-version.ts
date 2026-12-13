import Constants from "expo-constants";

/**
 * The version of Octane running on this phone, for display. The installed
 * native build's version wins; the app config's version covers dev and web.
 */
export function getAppVersion(): string {
  return Constants.nativeAppVersion ?? Constants.expoConfig?.version ?? "Unknown";
}
