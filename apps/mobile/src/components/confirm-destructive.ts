import { Alert } from "react-native";

/**
 * Native confirmation before a destructive action (Alert on iOS/Android,
 * `window.confirm` on web where `Alert.alert` is a no-op).
 */
export function confirmDestructive({
  title,
  message,
  actionLabel,
  onConfirm,
}: {
  title: string;
  message: string;
  actionLabel: string;
  onConfirm: () => void;
}) {
  if (process.env.EXPO_OS === "web") {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onConfirm();
    return;
  }

  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: actionLabel, style: "destructive", onPress: onConfirm },
  ]);
}
