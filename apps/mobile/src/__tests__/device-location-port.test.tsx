import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import * as Location from "expo-location";
import { deviceLocationPort } from "../services/location-fuel";

const permission = (status: string) => ({ status }) as never;

beforeEach(() => {
  jest.clearAllMocks();
});

describe("device location port", () => {
  it("reports permission without prompting, and an unanswered prompt as unasked", async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValueOnce(permission("undetermined"));

    await expect(deviceLocationPort.getPermissionStatus()).resolves.toBe("unasked");
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it("falls back to India (Avg) without permission instead of a city", async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValueOnce(permission("denied"));

    await expect(deviceLocationPort.detect()).resolves.toEqual({
      countryCode: "IN",
      regionLabel: "India (Avg)",
      permissionStatus: "denied",
    });
  });

  it("falls back to India (Avg) when a granted fix fails", async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValueOnce(permission("granted"));
    jest.mocked(Location.getCurrentPositionAsync).mockRejectedValueOnce(new Error("no fix"));

    await expect(deviceLocationPort.detect()).resolves.toEqual({
      countryCode: "IN",
      regionLabel: "India (Avg)",
      permissionStatus: "granted",
    });
  });

  it("detects the approximate city once granted", async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValueOnce(permission("granted"));
    jest.mocked(Location.getCurrentPositionAsync).mockResolvedValueOnce({
      coords: { latitude: 18.52, longitude: 73.85 },
    } as never);
    jest.mocked(Location.reverseGeocodeAsync).mockResolvedValueOnce([
      { city: "Pune", isoCountryCode: "in" },
    ] as never);

    await expect(deviceLocationPort.detect()).resolves.toEqual({
      countryCode: "IN",
      regionLabel: "Pune, IN",
      latitude: 18.52,
      longitude: 73.85,
      permissionStatus: "granted",
    });
  });
});
