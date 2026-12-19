/**
 * The device Scan port: VisionCamera v5 streams frames through its worklets
 * frame output, and ML Kit (bundled, Latin only, via
 * react-native-vision-camera-ocr-plus) reads the text in each, sent with a
 * small upright luma plane of the same frame for the gauge. Gallery
 * imports come through the system photo picker (expo-image-picker) and are
 * read as stills by the same ML Kit recogniser. Not unit
 * tested, like the other device ports: jest swaps it for a fake, and web gets
 * `scan-device.web.ts`, so neither loads the native modules.
 */
import { File } from "expo-file-system";
import { launchImageLibraryAsync } from "expo-image-picker";
import React, { forwardRef, useCallback, useImperativeHandle, useRef } from "react";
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
import { sampleLuma, type PixelLayout, type ScanLumaPlane } from "@/scan/luma-sampling";
import { exifRotationDegrees, exifTakenAtMs } from "@/scan/photo-exif";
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

function scanFrameOf(text: RecognisedText, luma: ScanLumaPlane<number[]> | null): ScanFrame {
  return {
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
  function DeviceViewfinder({ style, torch, onFrame }, ref) {
    const device = useCameraDevice("back");
    const { scanText } = useTextRecognition(RECOGNITION);
    const photoOutput = usePhotoOutput({ qualityPrioritization: "speed" });

    const onFrameRef = useRef(onFrame);
    onFrameRef.current = onFrame;
    // `scanText` returns ML Kit's latest finished result, so the same result
    // comes back for several frames: count each once.
    const lastResult = useRef("");
    const deliver = useCallback((text: RecognisedText, luma: ScanLumaPlane<number[]> | null) => {
      const key = JSON.stringify(text.blocks);
      if (key === lastResult.current) return;
      lastResult.current = key;
      onFrameRef.current(scanFrameOf(text, luma));
    }, []);

    const frameOutput = useFrameOutput({
      pixelFormat: PIXEL_FORMAT,
      onFrame: (frame) => {
        "worklet";
        // A throw here aborts an iOS release build: never let one out.
        try {
          const result = scanText(frame);
          // Each text reading carries the brightness of the frame it came with.
          if (result.blocks.length > 0) scheduleOnRN(deliver, result, lumaOf(frame));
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
        torchMode={torch ? "on" : "off"}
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

/**
 * Stands an imported photo's pixels upright in place. Android's still-photo
 * recogniser decodes the raw pixels and ignores the EXIF orientation, so a
 * phone photo stored sideways would be read sideways; iOS honours the flag.
 */
async function uprightForRecognition(uri: string, degrees: number) {
  if (process.env.EXPO_OS !== "android" || degrees === 0) return;
  const path = uri.replace(/^file:\/\//, "");
  const image = await Images.loadFromFileAsync(path);
  const upright = await image.rotateAsync(degrees);
  await upright.saveToFileAsync(path, "jpg", 95);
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
    await uprightForRecognition(uri, exifRotationDegrees(exif));
    const text = await PhotoRecognizer({ uri });
    return { uri, frames: [scanFrameOf(text, null)], takenAtMs: exifTakenAtMs(exif) };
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
  async deletePhoto(uri) {
    deletePhotoFile(uri);
  },
};
