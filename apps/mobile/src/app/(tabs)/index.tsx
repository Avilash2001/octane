import { router } from "expo-router";
import { Fuel } from "lucide-react-native";
import React from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NeoPopButton } from "@/components/neo-pop-button";
import { OctaneLogo } from "@/components/octane-logo";
import { ClubWelcomeStage } from "@/components/overview/club-welcome-stage";
import { FillUpLedger } from "@/components/overview/fill-up-ledger";
import { TelemetryStrip } from "@/components/overview/telemetry-strip";
import { VehiclePassCarousel } from "@/components/overview/vehicle-pass-carousel";
import { TopStatusPills } from "@/components/top-status-pills";
import { useOctaneStore } from "@/state/octane-store";
import { fonts, obsidian } from "@/theme";
import {
  buildFillUpLedger,
  buildTelemetryStrip,
  buildVehiclePasses,
} from "@/view-models/overview-view-model";

/** Overview — Vault Deck (spec #1, Variant A). */
export default function OverviewScreen() {
  const insets = useSafeAreaInsets();
  const {
    isHydrated,
    vehicles,
    fillUps,
    activeVehicle,
    activeVehicleAnalytics,
    allVehicleAnalytics,
    location,
    localQuotes,
    syncState,
    selectVehicle,
    deleteFillUp,
    loadSampleData,
    refreshLocalPrices,
  } = useOctaneStore();

  const passes = React.useMemo(
    () => buildVehiclePasses(vehicles, allVehicleAnalytics, activeVehicle?.id ?? null),
    [vehicles, allVehicleAnalytics, activeVehicle]
  );

  const activeAccent =
    passes.find((p) => p.isActive)?.finish.accent ?? obsidian.champagne;

  const activeQuote = activeVehicle
    ? localQuotes[activeVehicle.defaultFuelVariant]
    : undefined;

  const telemetryCells = React.useMemo(
    () =>
      activeVehicle && activeVehicleAnalytics
        ? buildTelemetryStrip(activeVehicle, activeVehicleAnalytics, activeQuote)
        : null,
    [activeVehicle, activeVehicleAnalytics, activeQuote]
  );

  const ledgerRows = React.useMemo(
    () =>
      activeVehicle
        ? buildFillUpLedger(activeVehicle, fillUps, activeVehicleAnalytics)
        : [],
    [activeVehicle, fillUps, activeVehicleAnalytics]
  );

  if (!isHydrated) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: obsidian.canvas,
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
        }}
      >
        <OctaneLogo size={52} />
        <ActivityIndicator color={obsidian.champagne} />
      </View>
    );
  }

  const header = (
    <OverviewHeader>
      <TopStatusPills
        locationLabel={location.regionLabel}
        syncState={syncState}
        onRefreshPrices={() => void refreshLocalPrices(true)}
      />
    </OverviewHeader>
  );

  if (vehicles.length === 0) {
    return (
      <ClubWelcomeStage
        header={header}
        topInset={insets.top}
        bottomInset={insets.bottom}
        onAddVehicle={() => router.push("/add-vehicle")}
        onPreviewSampleGarage={loadSampleData}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: obsidian.canvas }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingBottom: insets.bottom + 128,
          gap: 24,
        }}
      >
        <View style={{ paddingHorizontal: 20 }}>{header}</View>

        <VehiclePassCarousel
          passes={passes}
          onSelectVehicle={selectVehicle}
          onAddVehicle={() => router.push("/add-vehicle")}
        />

        {telemetryCells ? (
          <TelemetryStrip
            cells={telemetryCells}
            accent={activeAccent}
          />
        ) : null}

        <View style={{ paddingHorizontal: 20 }}>
          <NeoPopButton
            testID="overview-log-fill-up"
            label="Log Fill-Up"
            icon={<Fuel size={16} color="#0A0A0C" strokeWidth={2.4} />}
            onPress={() => router.push("/add-fillup")}
          />
        </View>

        {activeVehicle ? (
          <FillUpLedger
            vehicleName={activeVehicle.name}
            rows={ledgerRows}
            onDeleteFillUp={(id) => void deleteFillUp(id)}
            onOpenInsights={() => router.push("/(tabs)/analytics")}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

function OverviewHeader({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
      }}
    >
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel="Octane Overview"
        style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
      >
        <OctaneLogo size={26} />
        <Text
          style={{
            fontFamily: fonts.monoBold,
            fontSize: 12,
            letterSpacing: 3,
            color: obsidian.ivory,
          }}
        >
          OCTANE
        </Text>
      </View>
      {children}
    </View>
  );
}
