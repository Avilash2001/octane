import { Trash2 } from "lucide-react-native";
import React from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { fonts, obsidian, typography } from "@/theme";
import type { FillUpLedgerRowModel } from "@/view-models/overview-view-model";

const TABULAR = { fontVariant: ["tabular-nums" as const] };

/**
 * Native confirmation before a Fill-Up is removed (Alert on iOS/Android,
 * `window.confirm` on web where `Alert.alert` is a no-op).
 */
export function confirmFillUpDeletion(onConfirm: () => void) {
  const title = "Delete Fill-Up?";
  const message =
    "This Fill-Up will be removed from the ledger and its Interval analytics.";

  if (process.env.EXPO_OS === "web") {
    if (globalThis.confirm?.(`${title}\n\n${message}`)) onConfirm();
    return;
  }

  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Delete", style: "destructive", onPress: onConfirm },
  ]);
}

export interface FillUpLedgerProps {
  vehicleName: string;
  rows: FillUpLedgerRowModel[];
  onDeleteFillUp: (fillUpId: string) => void;
  onOpenInsights: () => void;
}

/** Borderless hairline Fill-Up ledger for the active Vehicle. */
export function FillUpLedger({
  vehicleName,
  rows,
  onDeleteFillUp,
  onOpenInsights,
}: FillUpLedgerProps) {
  return (
    <View testID="fill-up-ledger" style={{ paddingHorizontal: 20, gap: 4 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          minHeight: 44,
        }}
      >
        <Text
          accessibilityRole="header"
          style={[typography.micro, { color: obsidian.ivorySubtle, letterSpacing: 2 }]}
        >
          {`Fill-Up Ledger (${rows.length})`}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Insights"
          onPress={onOpenInsights}
          hitSlop={{ left: 12, right: 12 }}
          style={{ minHeight: 44, minWidth: 44, justifyContent: "center" }}
        >
          <Text style={[typography.caption, { color: obsidian.champagne }]}>
            Insights →
          </Text>
        </Pressable>
      </View>

      {rows.length === 0 ? (
        <Text
          style={[typography.body, { color: obsidian.ivoryMuted, paddingVertical: 16 }]}
        >
          {`No Fill-Ups logged for ${vehicleName} yet.`}
        </Text>
      ) : (
        rows.map((row, index) => (
          <FillUpLedgerRow
            key={row.id}
            row={row}
            isFirst={index === 0}
            onDelete={() => confirmFillUpDeletion(() => onDeleteFillUp(row.id))}
          />
        ))
      )}
    </View>
  );
}

function FillUpLedgerRow({
  row,
  isFirst,
  onDelete,
}: {
  row: FillUpLedgerRowModel;
  isFirst: boolean;
  onDelete: () => void;
}) {
  const economyOrDate = row.intervalEconomyLabel ?? row.dateLabel;
  const summary = [
    `${row.volumeLabel} ${row.fuelVariantLabel}`,
    `Pump Unit Price ${row.pumpUnitPriceLabel}`,
    `odometer ${row.odometerLabel}`,
    `total ${row.totalCostLabel}`,
    row.intervalEconomyLabel
      ? `Interval economy ${row.intervalEconomyLabel}`
      : `logged ${row.dateLabel}`,
  ].join(", ");

  return (
    <View
      testID={`fill-up-row-${row.id}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 14,
        borderTopWidth: isFirst ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: obsidian.hairline,
        gap: 12,
      }}
    >
      <View
        accessible
        accessibilityLabel={`Fill-Up: ${summary}`}
        style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}
      >
        <View
          testID={`fill-up-row-${row.id}-variant-bar`}
          style={{
            width: 3,
            height: 34,
            borderRadius: 2,
            backgroundColor: row.fuelVariantColor,
          }}
        />

        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
            <Text
              style={[
                { fontFamily: fonts.sansSemi, fontSize: 15, color: obsidian.ivory },
                TABULAR,
              ]}
            >
              {row.volumeLabel}
            </Text>
            <Text
              numberOfLines={1}
              style={[typography.caption, { color: obsidian.ivoryMuted, flexShrink: 1 }]}
            >
              {row.fuelVariantLabel.toUpperCase()}
            </Text>
          </View>
          <Text style={[typography.caption, { color: obsidian.ivorySubtle }, TABULAR]}>
            {`${row.odometerLabel} • ${row.pumpUnitPriceLabel}`}
          </Text>
        </View>

        <View style={{ alignItems: "flex-end", gap: 3 }}>
          <Text
            selectable
            style={[
              { fontFamily: fonts.monoBold, fontSize: 15, color: obsidian.ivory },
              TABULAR,
            ]}
          >
            {row.totalCostLabel}
          </Text>
          <Text
            style={[
              typography.caption,
              {
                color: row.intervalEconomyLabel
                  ? obsidian.emerald
                  : obsidian.ivorySubtle,
              },
              TABULAR,
            ]}
          >
            {economyOrDate}
          </Text>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Delete Fill-Up"
        hitSlop={14}
        onPress={onDelete}
        style={({ pressed }) => ({
          minWidth: 30,
          minHeight: 30,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Trash2 size={14} color={obsidian.ivorySubtle} />
      </Pressable>
    </View>
  );
}
