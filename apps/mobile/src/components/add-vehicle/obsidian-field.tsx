import React from "react";
import {
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type ReturnKeyTypeOptions,
  type TextInputInstance,
  type TextInputProps,
} from "react-native";
import { fieldBorder, NO_FOCUS_OUTLINE, useFieldFocus } from "@/components/field-focus";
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
  secureTextEntry,
  autoComplete,
  textContentType,
  editable,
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
  secureTextEntry?: boolean;
  autoComplete?: TextInputProps["autoComplete"];
  textContentType?: TextInputProps["textContentType"];
  editable?: boolean;
}) {
  const { focused, onFocus, onBlur } = useFieldFocus();
  return (
    <View style={[{ gap: 6, minWidth: 0 }, style]}>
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
        secureTextEntry={secureTextEntry}
        autoComplete={autoComplete}
        textContentType={textContentType}
        editable={editable}
        onFocus={onFocus}
        onBlur={onBlur}
        selectionColor={obsidian.champagne}
        style={{
          minHeight: 52,
          minWidth: 0,
          ...NO_FOCUS_OUTLINE,
          paddingHorizontal: 14,
          borderRadius: radius.md,
          borderCurve: "continuous",
          ...fieldBorder(focused, error),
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
          style={[typography.footnote, { fontSize: 12, lineHeight: 16, color: obsidian.crimson }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
