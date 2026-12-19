/**
 * The device Scan port: VisionCamera v5 streams frames through its worklets
 * frame output, and ML Kit (bundled, Latin only, via
 * react-native-vision-camera-ocr-plus) reads the text in each, sent with a
 * small upright luma plane of the same frame for the gauge. A photo file in
 * the cache (a gallery import through the system photo picker, or a photo
 * taken earlier) is read as a still by the same ML Kit recogniser, with its
 * luma from its decoded pixels (react-native-nitro-image). Not unit tested,
 * like the other device ports: jest swaps it for a fake, and web gets
 * `scan-device.web.ts`, so neither loads the native modules. The pure parts
 * (`luma-sampling.ts`, `photo-exif.ts`) are tested under `node --test`.
 */
import { File, FileMode } from "expo-file-system";
import { launchImageLibraryAsync } from "expo-image-picker";
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { Linking, View } from "react-native";
import {
  Camera,
  useCameraDevice,
  useFrameOutput,
  usePhotoOutput,
  VisionCamera,
  type Frame,
  type PermissionStatus,
} from "react-native-vision-camera";
import { Images } from "react-native-nitro-image";
import {
  PhotoRecognizer,
  useTextRecognition,
  type Text as RecognisedText,
  type TextRecognitionOptions,
} from "react-native-vision-camera-ocr-plus";
import { scheduleOnRN } from "react-native-worklets";
import {
  LONG_SIDE,
  photoLuma,
  sampleLuma,
  type PixelLayout,
  type ScanLumaPlane,
} from "@/scan/luma-sampling";
import { exifRotationDegrees, exifTakenAtMs, jpegRotationDegrees } from "@/scan/photo-exif";
import type { ScanBox, ScanFrame } from "@/scan/scan-reader";
import type {
  CameraPermissionStatus,
  ScanImport,
  ScanPort,
  ScanViewfinderHandle,
  ScanViewfinderProps,
} from "@/services/scan-port";

// Stable, so each viewfinder configures its recogniser once.
const RECOGNITION: TextRecognitionOptions = { language: "latin", frameSkipThreshold: 5 };

// ML Kit on Android reads RGBA buffers it can lock on the CPU; iOS takes any.
const PIXEL_FORMAT = process.env.EXPO_OS === "android" ? "rgb" : "yuv";

function permissionOf(status: PermissionStatus): CameraPermissionStatus {
  if (status === "authorized") return "granted";
  if (status === "not-determined") return "unasked";
  return "denied";
}

function boxOf(frame: { x: number; y: number; width: number; height: number } | undefined): ScanBox {
  return {
    x: frame?.x ?? 0,
    y: frame?.y ?? 0,
    width: frame?.width ?? 0,
    height: frame?.height ?? 0,
  };
}

/**
 * The frame's brightness for the gauge reading: the Y plane of a YUV frame
 * (iOS), or worked out from the RGB pixels ML Kit needs on Android. Null for
 * a format it can't read; the gauge then goes unread, the text still counts.
 */
function lumaOf(frame: Frame): ScanLumaPlane<number[]> | null {
  "worklet";
  try {
    const { pixelFormat, orientation } = frame;
    if (pixelFormat.startsWith("yuv-") && pixelFormat.includes("-8-bit-") && frame.isPlanar) {
      const plane = frame.getPlanes()[0];
      if (!plane) return null;
      const layout: PixelLayout = {
        width: plane.width,
        height: plane.height,
        bytesPerRow: plane.bytesPerRow,
        format: "y",
        orientation,
      };
      return sampleLuma(new Uint8Array(plane.getPixelBuffer()), layout);
    }
    const format =
      pixelFormat === "rgb-bgra-8-bit"
        ? "bgra"
        : pixelFormat === "rgb-rgba-8-bit"
          ? "rgba"
          : pixelFormat === "rgb-rgb-8-bit"
            ? "rgb"
            : null;
    if (!format || !frame.hasPixelBuffer) return null;
    const layout: PixelLayout = {
      width: frame.width,
      height: frame.height,
      bytesPerRow: frame.bytesPerRow,
      format,
      orientation,
    };
    return sampleLuma(new Uint8Array(frame.getPixelBuffer()), layout);
  } catch {
    return null;
  }
}

/** A live frame's upright size: a sideways frame's width and height swap. */
function uprightSizeOf(frame: Frame): ScanFrame["size"] {
  "worklet";
  const sideways = frame.orientation === "left" || frame.orientation === "right";
  return sideways
    ? { width: frame.height, height: frame.width }
    : { width: frame.width, height: frame.height };
}

function scanFrameOf(
  text: RecognisedText,
  luma: ScanLumaPlane<ArrayLike<number>> | null,
  size: ScanFrame["size"],
  atMs?: number
): ScanFrame {
  return {
    size,
    ...(atMs === undefined ? {} : { atMs }),
    ...(luma
      ? { luma: { width: luma.width, height: luma.height, data: Uint8Array.from(luma.data) } }
      : {}),
    blocks: text.blocks.map((block) => ({
      text: block.blockText,
      box: boxOf(block.blockFrame),
      lines: block.lines.map((line) => ({
        text: line.lineText,
        box: boxOf(line.lineFrame),
        elements: (line.elements ?? []).map((element) => ({
          text: element.elementText,
          box: boxOf(element.elementFrame),
        })),
      })),
    })),
  };
}

const DeviceViewfinder = forwardRef<ScanViewfinderHandle, ScanViewfinderProps>(
  function DeviceViewfinder({ style, torch, onFrame, onTorchAvailable }, ref) {
    const device = useCameraDevice("back");
    const hasTorch = device?.hasTorch ?? false;
    const onTorchAvailableRef = useRef(onTorchAvailable);
    onTorchAvailableRef.current = onTorchAvailable;
    useEffect(() => {
      if (device) onTorchAvailableRef.current?.(hasTorch);
    }, [device, hasTorch]);
    const { scanText } = useTextRecognition(RECOGNITION);
    const photoOutput = usePhotoOutput({ qualityPrioritization: "speed" });

    const onFrameRef = useRef(onFrame);
    onFrameRef.current = onFrame;
    // `scanText` returns ML Kit's latest finished result, so the same result
    // comes back for several frames. Each still counts as a frame, with its
    // own brightness: the camera keeps one per interval (`withFrame`).
    const deliver = useCallback(
      (
        text: RecognisedText,
        luma: ScanLumaPlane<number[]> | null,
        size: ScanFrame["size"],
        atMs: number
      ) => {
        onFrameRef.current(scanFrameOf(text, luma, size, atMs));
      },
      []
    );

    const frameOutput = useFrameOutput({
      pixelFormat: PIXEL_FORMAT,
      onFrame: (frame) => {
        "worklet";
        // A throw here aborts an iOS release build: never let one out.
        try {
          const result = scanText(frame);
          // Each text reading carries the brightness of the frame it came with.
          if (result.blocks.length > 0) {
            scheduleOnRN(deliver, result, lumaOf(frame), uprightSizeOf(frame), Date.now());
          }
        } catch {
          // One unreadable frame; the next one is read.
        } finally {
          frame.dispose();
        }
      },
    });

    useImperativeHandle(ref, () => ({
      async capture() {
        const { filePath } = await photoOutput.capturePhotoToFile(
          { enableShutterSound: false },
          {}
        );
        // A temporary file in the app's sandbox, never the gallery.
        return { uri: filePath.startsWith("file://") ? filePath : `file://${filePath}` };
      },
    }));

    if (!device) return <View style={style} />;
    return (
      <Camera
        style={style}
        device={device}
        isActive
        outputs={[frameOutput, photoOutput]}
        // A camera with no flash throws "No flash unit" when told to switch
        // its torch, even off: leave the torch alone there.
        torchMode={hasTorch ? (torch ? "on" : "off") : undefined}
        // iOS mutes haptics while the camera runs; the snap tick needs them.
        allowHapticsAndSystemSoundsPlayback
      />
    );
  }
);

function deletePhotoFile(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Already gone, or the system cleared it: nothing is kept either way.
  }
}

const pathOf = (uri: string) => uri.replace(/^file:\/\//, "");

/** The Exif orientation's turn, from the file's first bytes. */
function fileRotationDegrees(uri: string): number {
  try {
    const handle = new File(uri).open(FileMode.ReadOnly);
    try {
      return jpegRotationDegrees(handle.readBytesSync(128 * 1024));
    } finally {
      handle.close();
    }
  } catch {
    return 0;
  }
}

/**
 * Stands a cached photo's pixels upright in place, once. Android's
 * still-photo recogniser and image decoder read the raw pixels and ignore the
 * EXIF orientation, so a photo stored sideways would be read sideways; the
 * file saved upright carries no orientation, so it is never turned twice.
 * iOS honours the flag everywhere.
 */
async function standUpright(uri: string, degrees = fileRotationDegrees(uri)) {
  if (process.env.EXPO_OS !== "android" || degrees === 0) return;
  const image = await Images.loadFromFileAsync(pathOf(uri));
  const upright = await image.rotateAsync(degrees);
  await upright.saveToFileAsync(pathOf(uri), "jpg", 95);
}

/**
 * Reads an upright photo file as a still: the text in it, and its
 * brightness for the gauge, shrunk first as a camera frame's is.
 */
async function readStill(uri: string): Promise<ScanFrame[]> {
  const text = await PhotoRecognizer({ uri });
  // Decoded upright (iOS draws it by its orientation), at its full size.
  const image = await Images.loadFromFileAsync(pathOf(uri));
  const size = { width: image.width, height: image.height };
  let luma: ScanLumaPlane | null = null;
  try {
    // Always redrawn: on iOS only a drawn image has its orientation applied.
    const scale = Math.min(1, LONG_SIDE / Math.max(size.width, size.height));
    const small = await image.resizeAsync(
      Math.max(1, Math.round(size.width * scale)),
      Math.max(1, Math.round(size.height * scale))
    );
    const raw = await small.toRawPixelDataAsync();
    luma = photoLuma({
      pixels: new Uint8Array(raw.buffer),
      width: raw.width,
      height: raw.height,
      pixelFormat: raw.pixelFormat,
    });
  } catch {
    // No brightness: the gauge goes unread, the text still counts.
  }
  return [scanFrameOf(text, luma, size)];
}

async function readPhoto(uri: string): Promise<ScanFrame[]> {
  await standUpright(uri);
  return readStill(uri);
}

async function importPhoto(): Promise<ScanImport | null> {
  // The system photo picker needs no permission, and hands back a copy in the
  // app's cache: the gallery original is never opened for writing.
  const result = await launchImageLibraryAsync({
    mediaTypes: "images",
    exif: true,
    quality: 1,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const { uri, exif } = asset;
  try {
    // The picker read the original's EXIF; its copy may have lost it.
    await standUpright(uri, exif ? exifRotationDegrees(exif) : undefined);
    return { uri, frames: await readStill(uri), takenAtMs: exifTakenAtMs(exif) };
  } catch (error) {
    // Unreadable: the copy goes now, as nothing will hold it.
    deletePhotoFile(uri);
    throw error;
  }
}

export const deviceScanPort: ScanPort = {
  available: true,
  async getPermissionStatus() {
    return permissionOf(VisionCamera.cameraPermissionStatus);
  },
  async requestPermission() {
    const granted = await VisionCamera.requestCameraPermission();
    return granted ? "granted" : permissionOf(VisionCamera.cameraPermissionStatus);
  },
  openSettings: () => Linking.openSettings(),
  Viewfinder: DeviceViewfinder,
  importPhoto,
  readPhoto,
  async deletePhoto(uri) {
    deletePhotoFile(uri);
  },
};
