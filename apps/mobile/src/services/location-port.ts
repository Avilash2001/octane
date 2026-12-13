export type LocationPermissionStatus = "granted" | "denied" | "unasked";

export interface DetectedLocation {
  countryCode: string;
  regionLabel: string;
  latitude?: number;
  longitude?: number;
  permissionStatus: LocationPermissionStatus;
}

/**
 * The store's view of the device's location: permission status and detection
 * are separate, so the store can check permission without ever prompting.
 * Android stays approximate (coarse) only.
 */
export interface LocationPort {
  /** The current location permission. Never prompts. */
  getPermissionStatus: () => Promise<LocationPermissionStatus>;
  /** Asks for approximate location (the OS prompt, when it can still show) and returns the answer. */
  requestPermission: () => Promise<LocationPermissionStatus>;
  /** The device's approximate city; the India average when it can't be detected. */
  detect: () => Promise<DetectedLocation>;
}

export const INDIA_AVERAGE_LABEL = "India (Avg)";

/** The honest Benchmark City fallback: no permission and no city picked by hand. */
export function indiaAverageLocation(
  permissionStatus: LocationPermissionStatus
): DetectedLocation {
  return { countryCode: "IN", regionLabel: INDIA_AVERAGE_LABEL, permissionStatus };
}

/**
 * In-memory location port for tests and previews: starts at `status`, answers
 * a permission request with `requestResult`, and detects `location` while
 * permission is granted.
 */
export function createFixedLocationPort(options: {
  status?: LocationPermissionStatus;
  requestResult?: LocationPermissionStatus;
  location?: Omit<DetectedLocation, "permissionStatus">;
}): LocationPort {
  let status = options.status ?? "granted";
  const requestResult = options.requestResult ?? "granted";
  return {
    async getPermissionStatus() {
      return status;
    },
    async requestPermission() {
      status = requestResult;
      return status;
    },
    async detect() {
      if (status !== "granted" || !options.location) {
        return indiaAverageLocation(status);
      }
      return { ...options.location, permissionStatus: "granted" };
    },
  };
}
