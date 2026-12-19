import React from "react";
import {
  Text,
  TextInput,
  View,
  type ReturnKeyTypeOptions,
  type TextInputInstance,
} from "react-native";
import { fieldBorder, NO_FOCUS_OUTLINE, useFieldFocus } from "@/components/field-focus";
import { fonts, obsidian, radius, typography } from "@/theme";
import type { ScanTag } from "@/view-models/log-fill-up-view-model";

const SCAN_TAG_COPY: Record<ScanTag, { label: string; color: string; background: string }> = {
  scanned: { label: "Scanned", color: obsidian.emerald, background: obsidian.emeraldSoft },
  check: { label: "Check this", color: obsidian.amber, background: obsidian.amberSoft },
  unread: { label: "Couldn't read", color: obsidian.ivoryMuted, background: obsidian.surfaceRaised },
};

/** The tag a Scan left on a field: "Scanned", "Check this" or "Couldn't read". */
export function ScanTagLabel({ testID, tag }: { testID: string; tag: ScanTag }) {
  const copy = SCAN_TAG_COPY[tag];
  return (
    <Text
      testID={testID}
      numberOfLines={1}
      style={[
        typography.micro,
        {
          flexShrink: 1,
          color: copy.color,
          backgroundColor: copy.background,
          borderRadius: radius.full,
          overflow: "hidden",
          paddingHorizontal: 6,
          paddingVertical: 1,
        },
      ]}
    >
      {copy.label}
    </Text>
  );
}

/**
 * Large thumb-zone numeric input with a unit suffix, an inline error, and the
 * tag a Scan left on it.
 */
export function PumpInput({
  testID,
  label,
  unit,
  value,
  onChangeText,
  placeholder,
  error,
  autoFocus = false,
  returnKeyType = "next",
  onSubmitEditing,
  inputRef,
  scanTag,
}: {
  testID: string;
  label: string;
  unit: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string;
  autoFocus?: boolean;
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmitEditing?: () => void;
  inputRef?: React.Ref<TextInputInstance>;
  scanTag?: ScanTag;
}) {
  const { focused, onFocus, onBlur } = useFieldFocus();
  const tag = scanTag ? SCAN_TAG_COPY[scanTag] : null;
  // A value to check is outlined amber until the rider edits it; errors still win.
  const border =
    scanTag === "check" && !error && !focused
      ? { borderWidth: 1, borderColor: obsidian.amber }
      : fieldBorder(focused, error);
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 18 }}>
        <Text style={[typography.micro, { color: obsidian.ivoryMuted }]}>{label}</Text>
        {scanTag ? <ScanTagLabel testID={`${testID}-tag`} tag={scanTag} /> : null}
      </View>
      <View
        style={{
          minHeight: 60,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingHorizontal: 14,
          borderRadius: radius.md,
          borderCurve: "continuous",
          backgroundColor: obsidian.surface,
          ...border,
        }}
      >
        <TextInput
          ref={inputRef}
          testID={testID}
          accessibilityLabel={label}
          accessibilityHint={error ?? tag?.label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={obsidian.ivorySubtle}
          keyboardType="decimal-pad"
          keyboardAppearance="dark"
          returnKeyType={returnKeyType}
          submitBehavior={returnKeyType === "done" ? "blurAndSubmit" : "submit"}
          onSubmitEditing={onSubmitEditing}
          autoFocus={autoFocus}
          onFocus={onFocus}
          onBlur={onBlur}
          selectionColor={obsidian.champagne}
          style={{
            flex: 1,
            // Lets the field shrink so the unit suffix always stays visible.
            minWidth: 0,
            width: "100%",
            minHeight: 58,
            ...NO_FOCUS_OUTLINE,
            color: obsidian.ivory,
            fontFamily: fonts.monoBold,
            fontSize: 24,
            fontVariant: ["tabular-nums"],
          }}
        />
        <Text style={[typography.caption, { color: obsidian.ivoryMuted }]}>
          {unit}
        </Text>
      </View>
      {error ? (
        <Text
          testID={`${testID}-error`}
          accessibilityLiveRegion="polite"
          style={[typography.footnote, { fontSize: 12, lineHeight: 16, color: obsidian.crimson }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
