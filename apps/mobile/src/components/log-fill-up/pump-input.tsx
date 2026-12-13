import React from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type ReturnKeyTypeOptions,
  type TextInputInstance,
} from "react-native";
import { fonts, obsidian, radius, typography } from "@/theme";

/** Large thumb-zone numeric input with a unit suffix and an inline error. */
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
}) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={[typography.micro, { color: obsidian.ivoryMuted }]}>{label}</Text>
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
          borderWidth: error ? 1 : StyleSheet.hairlineWidth,
          borderColor: error ? obsidian.crimson : obsidian.hairlineBright,
        }}
      >
        <TextInput
          ref={inputRef}
          testID={testID}
          accessibilityLabel={label}
          accessibilityHint={error}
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
          selectionColor={obsidian.champagne}
          style={{
            flex: 1,
            minHeight: 58,
            color: obsidian.ivory,
            fontFamily: fonts.monoBold,
            fontSize: 24,
            fontVariant: ["tabular-nums"],
          }}
        />
        <Text style={[typography.caption, { color: obsidian.ivorySubtle }]}>
          {unit}
        </Text>
      </View>
      {error ? (
        <Text
          testID={`${testID}-error`}
          accessibilityLiveRegion="polite"
          style={[typography.caption, { color: obsidian.crimson }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
