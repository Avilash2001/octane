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
  const { focused, onFocus, onBlur } = useFieldFocus();
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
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
          ...fieldBorder(focused, error),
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
