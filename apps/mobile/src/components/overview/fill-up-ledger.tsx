import { Trash2 } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { confirmDestructive } from "@/components/confirm-destructive";
import { fonts, obsidian, typography } from "@/theme";
import type { FillUpLedgerRowModel } from "@/view-models/overview-view-model";

const TABULAR = { fontVariant: ["tabular-nums" as const] };

/** Native confirmation before a Fill-Up is removed from the ledger. */
export function confirmFillUpDeletion(onConfirm: () => void) {
  confirmDestructive({
    title: "Delete Fill-Up?",
    message: "This Fill-Up will be removed from the ledger and its Interval analytics.",
    actionLabel: "Delete",
    onConfirm,
  });
}

export interface FillUpLedgerProps {
  vehicleName: string;
  rows: FillUpLedgerRowModel[];
  onDeleteFillUp: (fillUpId: string) => void;
  onEditFillUp: (fillUpId: string) => void;
  onOpenInsights: () => void;
}

/** Borderless hairline Fill-Up ledger for the active Vehicle. */
export function FillUpLedger({
  vehicleName,
  rows,
  onDeleteFillUp,
  onEditFillUp,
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
          style={[typography.micro, { color: obsidian.ivorySubtle, letterSpacing: 1.8 }]}
        >
          {`Fill-Up Ledger · ${rows.length}`}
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
          style={[typography.footnote, { color: obsidian.ivoryMuted, paddingVertical: 16 }]}
        >
          {`No Fill-Ups logged for ${vehicleName} yet.`}
        </Text>
      ) : (
        rows.map((row, index) => (
          <FillUpLedgerRow
            key={row.id}
            row={row}
            isFirst={index === 0}
            onEdit={() => onEditFillUp(row.id)}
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
  onEdit,
  onDelete,
}: {
  row: FillUpLedgerRowModel;
  isFirst: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const summary = [
    `logged ${row.dateLabel}`,
    `${row.volumeLabel} ${row.fuelVariantLabel}`,
    `Pump Unit Price ${row.pumpUnitPriceLabel}`,
    `odometer ${row.odometerLabel}`,
    `total ${row.totalCostLabel}`,
    row.intervalAccessibilityLabel,
    ...(row.conflictHint ? [`Conflict: ${row.conflictHint}`] : []),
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
        gap: 10,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Edit Fill-Up: ${summary}`}
        onPress={onEdit}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        {/* Date stamp */}
        <View style={{ width: 30, alignItems: "center" }}>
          <Text
            style={[
              { fontFamily: fonts.sansBold, fontSize: 17, lineHeight: 20, color: obsidian.ivory },
              TABULAR,
            ]}
          >
            {row.dayOfMonthLabel}
          </Text>
          <Text
            style={[
              typography.micro,
              { fontSize: 9, letterSpacing: 1.2, color: obsidian.ivorySubtle },
            ]}
          >
            {row.monthLabel}
          </Text>
        </View>

        <View
          testID={`fill-up-row-${row.id}-variant-bar`}
          style={{
            width: 2,
            height: 32,
            borderRadius: 1,
            backgroundColor: row.fuelVariantColor,
          }}
        />

        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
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
          <Text
            numberOfLines={1}
            style={[
              typography.caption,
              { color: obsidian.ivorySubtle, letterSpacing: 0 },
              TABULAR,
            ]}
          >
            {`${row.odometerLabel} • ${row.pumpUnitPriceLabel}`}
          </Text>
          {row.conflictHint ? (
            // Quiet by design: a label to fix later, never a pop-up.
            <Text
              testID={`fill-up-conflict-${row.id}`}
              numberOfLines={2}
              style={[typography.caption, { color: obsidian.champagne, letterSpacing: 0 }]}
            >
              {row.conflictHint}
            </Text>
          ) : null}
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
          {row.intervalEconomyLabel ? (
            <Text style={[typography.caption, { color: obsidian.emerald }, TABULAR]}>
              {row.intervalEconomyLabel}
            </Text>
          ) : (
            <Text
              style={[
                typography.footnote,
                { fontSize: 12, lineHeight: 16, color: obsidian.ivorySubtle },
                TABULAR,
              ]}
            >
              {row.intervalDistanceLabel ?? "First Fill-Up"}
            </Text>
          )}
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Delete Fill-Up"
        hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
        onPress={onDelete}
        style={({ pressed }) => ({
          width: 36,
          height: 36,
          marginRight: -8,
          borderRadius: 18,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pressed ? obsidian.surfaceRaised : "transparent",
        })}
      >
        <Trash2 size={14} color={obsidian.ivorySubtle} />
      </Pressable>
    </View>
  );
}
