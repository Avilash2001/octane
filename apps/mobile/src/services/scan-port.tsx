import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import type { ScanFrame } from "@/scan/scan-reader";

export type CameraPermissionStatus = "granted" | "denied" | "unasked";

/** A photo just taken, as a file in the app's private cache. */
export interface ScanPhoto {
  uri: string;
}

/** What the Log Fill-Up sheet can ask of a live viewfinder. */
export interface ScanViewfinderHandle {
  /** Takes the photo now; the frames read so far stay with the caller. */
  capture: () => Promise<ScanPhoto>;
}

export interface ScanViewfinderProps {
  style?: StyleProp<ViewStyle>;
  torch: boolean;
  /** Called on the JS thread with the text read from each new frame. */
  onFrame: (frame: ScanFrame) => void;
}

/**
 * A photo picked from the gallery: the app's own copy in the private cache
 * (the gallery original is never changed), the text read from it as a still,
 * and when it was taken, from its EXIF data (null when it has none).
 */
export interface ScanImport {
  uri: string;
  frames: ScanFrame[];
  takenAtMs: number | null;
}

export type ScanViewfinder = React.ForwardRefExoticComponent<
  ScanViewfinderProps & React.RefAttributes<ScanViewfinderHandle>
>;

/**
 * The store's view of the camera and text recognition used by Scan (ADR
 * 0005). Like the other device ports it never prompts on its own: permission
 * is asked only when the rider taps a photo slot.
 */
export interface ScanPort {
  /** False where Scan can't run (web): the photo slots are hidden. */
  readonly available: boolean;
  /** The camera permission. Never prompts. */
  getPermissionStatus: () => Promise<CameraPermissionStatus>;
  /** Asks for the camera (the OS prompt, when it can still show) and returns the answer. */
  requestPermission: () => Promise<CameraPermissionStatus>;
  /** Opens this app's system settings, where a denied camera can be allowed. */
  openSettings: () => Promise<void>;
  /**
   * A live capture session: shows the camera, streams each frame's recognised
   * text to `onFrame`, and captures a photo into the private cache on demand.
   * Unmounting it stops the session.
   */
  Viewfinder: ScanViewfinder;
  /**
   * Opens the system photo picker (no permission needed) and reads the photo
   * picked. Null when the rider backs out.
   */
  importPhoto: () => Promise<ScanImport | null>;
  /** Deletes a photo this port captured or imported. Deleting one already gone is fine. */
  deletePhoto: (uri: string) => Promise<void>;
}

/** A port for platforms with no camera Scan: web. */
export const unavailableScanPort: ScanPort = {
  available: false,
  getPermissionStatus: async () => "denied",
  requestPermission: async () => "denied",
  openSettings: async () => {},
  Viewfinder: forwardRef<ScanViewfinderHandle, ScanViewfinderProps>(
    function UnavailableViewfinder(_props, ref) {
      useImperativeHandle(ref, () => ({
        capture: () => Promise.reject(new Error("Scan is not available here")),
      }));
      return null;
    }
  ),
  importPhoto: async () => null,
  deletePhoto: async () => {},
};

export interface FakeScanPort extends ScanPort {
  /** Photos captured and not yet deleted. */
  livePhotos: () => string[];
  /** How many times the permission prompt was asked for. */
  permissionRequests: () => number;
  /** How many times settings were opened. */
  settingsOpened: () => number;
  /** How many times the photo picker was opened. */
  importsOpened: () => number;
  /**
   * Whether a photo this port never handed out (a gallery original) was ever
   * deleted: the app only ever deletes its own copies.
   */
  galleryChanged: () => boolean;
}

/** A photo in the fake gallery: the text it reads as, and when it was taken. */
export interface FakeGalleryPhoto {
  frames: readonly ScanFrame[];
  takenAtMs: number | null;
}

/**
 * In-memory Scan port for tests and previews: starts at `status`, answers a
 * permission request with `requestResult`, and each viewfinder replays
 * `frames` as soon as it opens, as a live camera would stream them. Given
 * `sessions`, the first viewfinder opened replays the first list, the next
 * the second, and so on (the last list repeats). Each photo import picks
 * the next of `gallery`, and backs out once none are left.
 */
export function createFakeScanPort(
  options: {
    available?: boolean;
    status?: CameraPermissionStatus;
    requestResult?: CameraPermissionStatus;
    frames?: readonly ScanFrame[];
    sessions?: readonly (readonly ScanFrame[])[];
    gallery?: readonly FakeGalleryPhoto[];
  } = {}
): FakeScanPort {
  let status = options.status ?? "granted";
  const requestResult = options.requestResult ?? "granted";
  const sessions = options.sessions ?? [options.frames ?? []];
  let opened = 0;
  const photos = new Set<string>();
  let captured = 0;
  let requests = 0;
  let settings = 0;
  const gallery = options.gallery ?? [];
  let imports = 0;
  let galleryChanged = false;
  const handedOut = new Set<string>();

  const Viewfinder = forwardRef<ScanViewfinderHandle, ScanViewfinderProps>(
    function FakeViewfinder({ style, torch, onFrame }, ref) {
      const onFrameRef = useRef(onFrame);
      onFrameRef.current = onFrame;
      useImperativeHandle(ref, () => ({
        async capture() {
          captured += 1;
          const uri = `file:///cache/scan-${captured}.jpg`;
          photos.add(uri);
          handedOut.add(uri);
          return { uri };
        },
      }));
      useEffect(() => {
        const frames = sessions[Math.min(opened, sessions.length - 1)] ?? [];
        opened += 1;
        for (const frame of frames) onFrameRef.current(frame);
      }, []);
      return (
        <View
          testID="scan-viewfinder"
          accessibilityState={{ checked: torch }}
          style={style}
        />
      );
    }
  );

  return {
    available: options.available ?? true,
    async getPermissionStatus() {
      return status;
    },
    async requestPermission() {
      requests += 1;
      status = requestResult;
      return status;
    },
    async openSettings() {
      settings += 1;
    },
    Viewfinder,
    async importPhoto() {
      const picked = gallery[imports];
      imports += 1;
      if (!picked) return null;
      // Like the system picker, the app gets its own copy in the cache.
      const uri = `file:///cache/ImagePicker/import-${imports}.jpg`;
      photos.add(uri);
      handedOut.add(uri);
      return { uri, frames: [...picked.frames], takenAtMs: picked.takenAtMs };
    },
    async deletePhoto(uri) {
      if (!handedOut.has(uri)) galleryChanged = true;
      photos.delete(uri);
    },
    livePhotos: () => [...photos],
    permissionRequests: () => requests,
    settingsOpened: () => settings,
    importsOpened: () => imports,
    galleryChanged: () => galleryChanged,
  };
}
