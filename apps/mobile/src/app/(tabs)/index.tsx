import { router } from "expo-router";
import { Fuel } from "lucide-react-native";
import React from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NeoPopButton } from "@/components/neo-pop-button";
import { ClubWelcomeStage } from "@/components/overview/club-welcome-stage";
import { FillUpLedger } from "@/components/overview/fill-up-ledger";
import { FuelLeftNote } from "@/components/overview/fuel-left-note";
import { LocationPrimerStage } from "@/components/overview/location-primer-stage";
import { TelemetryStrip } from "@/components/overview/telemetry-strip";
import { VehiclePassCarousel } from "@/components/overview/vehicle-pass-carousel";
import { TabHeader } from "@/components/tab-header";
import { useOctaneStore } from "@/state/octane-store";
import { obsidian } from "@/theme";
import {
  buildFillUpLedger,
  buildFuelLeft,
  buildTelemetryStrip,
  buildVehiclePasses,
  claimedEconomyFromModelProfile,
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
    isLocationPrimerPending,
    answerLocationPrimer,
    selectVehicle,
    deleteFillUp,
    loadSampleData,
  } = useOctaneStore();

  const passes = React.useMemo(
    () => buildVehiclePasses(
        vehicles,
        allVehicleAnalytics,
        activeVehicle?.id ?? null,
        claimedEconomyFromModelProfile
      ),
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

  const fuelLeft = React.useMemo(
    () => (activeVehicle ? buildFuelLeft(activeVehicle, activeVehicleAnalytics) : null),
    [activeVehicle, activeVehicleAnalytics]
  );

  const ledgerRows = React.useMemo(
    () =>
      activeVehicle
        ? buildFillUpLedger(activeVehicle, fillUps, activeVehicleAnalytics)
        : [],
    [activeVehicle, fillUps, activeVehicleAnalytics]
  );

  // The launch splash covers hydration, so there is nothing of our own to show.
  if (!isHydrated) {
    return <View style={{ flex: 1, backgroundColor: obsidian.canvas }} />;
  }

  // The one-time Location Primer comes before Club Welcome and the garage.
  if (isLocationPrimerPending) {
    return (
      <LocationPrimerStage
        topInset={insets.top}
        bottomInset={insets.bottom}
        onUseApproximateLocation={() => answerLocationPrimer("approximate-location")}
        onChooseCity={() => {
          // Dismissing the Benchmark Selector still counts as an answer.
          void answerLocationPrimer("choose-city");
          router.push("/benchmark-selector");
        }}
      />
    );
  }

  const header = (
    <TabHeader locationLabel={location.regionLabel} syncState={syncState} />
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

        {fuelLeft ? <FuelLeftNote model={fuelLeft} /> : null}

        <View style={{ paddingHorizontal: 20 }}>
          <NeoPopButton
            testID="overview-log-fill-up"
            label="Log Fill-Up"
            icon={<Fuel size={16} color={obsidian.ink} strokeWidth={2.4} />}
            onPress={() => router.push("/add-fillup")}
          />
        </View>

        {activeVehicle ? (
          <FillUpLedger
            vehicleName={activeVehicle.name}
            rows={ledgerRows}
            onDeleteFillUp={(id) => void deleteFillUp(id)}
            onEditFillUp={(fillUpId) =>
              router.push({ pathname: "/edit-fillup", params: { fillUpId } })
            }
            onOpenInsights={() => router.push("/(tabs)/analytics")}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}
