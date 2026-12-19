/**
 * The device Scan port: VisionCamera v5 streams frames through its worklets
 * frame output, and ML Kit (bundled, Latin only, via
 * react-native-vision-camera-ocr-plus) reads the text in each. Not unit
 * tested, like the other device ports: jest swaps it for a fake, and web gets
 * `scan-device.web.ts`, so neither loads the native modules.
 */
import { File } from "expo-file-system";
import React, { forwardRef, useCallback, useImperativeHandle, useRef } from "react";
import { Linking, View } from "react-native";
import {
  Camera,
  useCameraDevice,
  useFrameOutput,
  usePhotoOutput,
  VisionCamera,
  type PermissionStatus,
} from "react-native-vision-camera";
import {
  useTextRecognition,
  type Text as RecognisedText,
  type TextRecognitionOptions,
} from "react-native-vision-camera-ocr-plus";
import { scheduleOnRN } from "react-native-worklets";
import type { ScanBox, ScanFrame } from "@/scan/scan-reader";
import type {
  CameraPermissionStatus,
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

function scanFrameOf(text: RecognisedText): ScanFrame {
  return {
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
    const deliver = useCallback((text: RecognisedText) => {
      const key = JSON.stringify(text.blocks);
      if (key === lastResult.current) return;
      lastResult.current = key;
      onFrameRef.current(scanFrameOf(text));
    }, []);

    const frameOutput = useFrameOutput({
      pixelFormat: PIXEL_FORMAT,
      onFrame: (frame) => {
        "worklet";
        // A throw here aborts an iOS release build: never let one out.
        try {
          const result = scanText(frame);
          if (result.blocks.length > 0) scheduleOnRN(deliver, result);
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
  async deletePhoto(uri) {
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // Already gone, or the system cleared it: nothing is kept either way.
    }
  },
};
