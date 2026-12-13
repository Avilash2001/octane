import React from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type ReturnKeyTypeOptions,
  type TextInputInstance,
} from "react-native";
import { fonts, obsidian, radius, typography } from "@/theme";

/** Labelled obsidian text input with a hairline border and an inline error. */
export function ObsidianField({
  testID,
  label,
  value,
  onChangeText,
  placeholder,
  error,
  keyboardType,
  maxLength,
  autoCapitalize = "words",
  returnKeyType = "next",
  onSubmitEditing,
  inputRef,
  style,
}: {
  testID: string;
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  autoCapitalize?: "none" | "words" | "sentences";
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmitEditing?: () => void;
  inputRef?: React.Ref<TextInputInstance>;
  style?: { flex?: number };
}) {
  return (
    <View style={[{ gap: 6 }, style]}>
      <Text style={[typography.micro, { color: obsidian.ivoryMuted }]}>{label}</Text>
      <TextInput
        ref={inputRef}
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={error}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={obsidian.ivorySubtle}
        keyboardType={keyboardType}
        keyboardAppearance="dark"
        maxLength={maxLength}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        returnKeyType={returnKeyType}
        submitBehavior={returnKeyType === "done" ? "blurAndSubmit" : "submit"}
        onSubmitEditing={onSubmitEditing}
        selectionColor={obsidian.champagne}
        style={{
          minHeight: 52,
          paddingHorizontal: 14,
          borderRadius: radius.md,
          borderCurve: "continuous",
          borderWidth: error ? 1 : StyleSheet.hairlineWidth,
          borderColor: error ? obsidian.crimson : obsidian.hairlineBright,
          backgroundColor: obsidian.surface,
          color: obsidian.ivory,
          fontFamily: fonts.sansSemi,
          fontSize: 16,
        }}
      />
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
