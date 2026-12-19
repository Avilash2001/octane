import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  computeFleetAnalytics,
  computeVehicleAnalytics,
  convertFillUpUnits,
  convertVolume,
  BUNDLED_RATE_SHEET,
  checkRateSheet,
  chooseRateSheet,
  matchBenchmarkCity,
  unitsDiffer,
  type FillUp,
  type FleetAnalytics,
  type FuelVariantId,
  type FullFill,
  type Gauge,
  type GaugeReading,
  type LocalFuelPriceQuote,
  type RateSheet,
  type Vehicle,
  type VehicleAnalytics,
} from "@octane/core";
import {
  createOctaneSupabaseClient,
  eraseCloudData,
  isSupabaseConfigured,
  isRetryableFetchError,
  isSyncProfileGoneError,
  isWrongPasswordError,
  parseErasePoint,
  syncWithSupabase,
} from "@octane/sync";
import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";
import {
  deviceLocationPort,
  quoteAllVariants,
} from "@/services/location-fuel";
import {
  indiaAverageLocation,
  type DetectedLocation,
  type LocationPort,
} from "@/services/location-port";
import { deviceRateSheetPort, type RateSheetPort } from "@/services/rate-sheet-port";
import { deviceScanPort } from "@/services/scan-device";
import type { ScanPort } from "@/services/scan-port";
import {
  buildSampleGarage,
  createUuid,
  eraseAll,
  eraseRecords,
  getMetaValue,
  loadAllFillUps,
  loadAllVehicles,
  setMetaValue,
  upsertFillUp,
  upsertVehicle,
  upsertVehicleWithFillUps,
} from "@/services/storage";
import {
  ACTIVE_VEHICLE_META_KEY,
  FILL_UP_DRAFT_META_KEY,
  type OctaneStorageAdapter,
} from "@/services/storage-shared";
import { deviceUpdater } from "@/services/updater";
import { useDashboardLayoutStore } from "@/state/dashboard-layout-store";
import { useFillUpDraftStore } from "@/state/fill-up-draft-store";
import {
  canCheckForUpdate,
  UpdateDeclinedError,
  type UpdateStatus,
  type UpdaterPort,
} from "@/services/updater-port";
import { capacityNudgeVehicle as findCapacityNudgeVehicle } from "@/view-models/add-vehicle-view-model";
import type { DashboardLayout } from "@/scan/dashboard-layout";
import type { FillUpDraft } from "@/view-models/fill-up-draft";
import { comparableBenchmarkPrice } from "@/view-models/fuel-pricing";

export interface AddVehicleInput {
  name: string;
  makeModel?: string;
  year?: number;
  licensePlate?: string;
  distanceUnit: "km" | "mi";
  volumeUnit: "L" | "gal";
  currency: string;
  defaultFuelVariant: FuelVariantId;
  /** In `volumeUnit`; null or absent when not known. */
  tankCapacity?: number | null;
  gauge?: Gauge | null;
  accentColor: string;
}

/**
 * The details the Add Vehicle form sets, and edits later. Tank Capacity and
 * gauge left out (undefined) keep the Vehicle's own, the capacity converted
 * to the new units; null clears them.
 */
export type VehicleDetailsInput = Pick<
  AddVehicleInput,
  | "name"
  | "makeModel"
  | "year"
  | "distanceUnit"
  | "volumeUnit"
  | "currency"
  | "defaultFuelVariant"
  | "accentColor"
  | "tankCapacity"
  | "gauge"
>;

export interface AddFillUpInput {
  vehicleId: string;
  fuelAmount: number;
  totalCost: number;
  odometer: number;
  fuelVariant: FuelVariantId;
  loggedAt?: string;
  stationName?: string;
  notes?: string;
  /** The Tank full toggle's answer; omitted or null when unknown. */
  fullFill?: FullFill | null;
  /** Marks showing before fuelling; omitted or null when not recorded. */
  gaugeReading?: GaugeReading | null;
}

/** What editing a past Fill-Up can change. Its Vehicle and time stay as logged. */
export type FillUpEditInput = Pick<
  AddFillUpInput,
  | "fuelAmount"
  | "totalCost"
  | "odometer"
  | "fuelVariant"
  | "stationName"
  | "notes"
  | "fullFill"
  | "gaugeReading"
>;

export interface SyncAccountState {
  isConfigured: boolean;
  userId: string | null;
  userEmail: string | null;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  error: string | null;
  /**
   * Why this phone was signed out without the user asking, e.g. the Sync
   * Profile was deleted from another device. Shown until dismissed or the
   * next sign-in.
   */
  notice: string | null;
}

export interface DeleteAccountOptions {
  /** Also run Erase Data's local part once the Sync Profile is gone. */
  alsoEraseLocal: boolean;
}

export interface DeleteAccountResult {
  /**
   * Asked to also erase this phone's data, but that failed. The Sync Profile
   * is gone regardless, and Erase Data can still be run.
   */
  localEraseFailed: boolean;
}

export type LocationPrimerAnswer = "approximate-location" | "choose-city";

export interface UpdatesState {
  /** False on web, which updates on reload: no update row, no checks. */
  supported: boolean;
  /** The version running on this phone, for display. */
  currentVersion: string;
  status: UpdateStatus;
  /** The user closed the Update ready pill: it stays hidden this session. */
  pillDismissed: boolean;
}

interface OctaneContextValue {
  isHydrated: boolean;
  vehicles: Vehicle[];
  fillUps: FillUp[];
  activeVehicleId: string | null;
  activeVehicle: Vehicle | null;
  activeVehicleAnalytics: VehicleAnalytics | null;
  allVehicleAnalytics: Record<string, VehicleAnalytics>;
  fleetAnalytics: FleetAnalytics;
  location: DetectedLocation;
  localQuotes: Partial<Record<FuelVariantId, LocalFuelPriceQuote>>;
  /**
   * The Rate Sheet Indian benchmarks are priced from: the newer, by
   * `checkedAt`, of the last good download and the Bundled Rate Sheet.
   * `rateSheet.checkedAt` is when the prices in use were checked.
   */
  rateSheet: RateSheet;
  isRefreshingPrices: boolean;
  syncState: SyncAccountState;
  /**
   * The Location Primer is waiting for an answer: it hasn't been answered, location
   * permission isn't granted, and no Benchmark City is saved. False until hydrated.
   */
  isLocationPrimerPending: boolean;
  /**
   * Answers the Location Primer for good. "approximate-location" asks for location
   * permission and re-detects the Benchmark City; "choose-city" leaves the pick to
   * the Benchmark Selector.
   */
  answerLocationPrimer: (answer: LocationPrimerAnswer) => Promise<void>;
  selectVehicle: (vehicleId: string) => void;
  addVehicle: (input: AddVehicleInput) => Promise<Vehicle>;
  /**
   * Saves a Vehicle's edited details as a change made on this phone. A unit
   * change converts its Fill-Ups too, in the same save, so their stats stay
   * true; a currency change leaves their amounts as they are. Saving nothing
   * new writes nothing. Saving the details form answers the Capacity Nudge
   * for good.
   */
  updateVehicle: (vehicleId: string, input: VehicleDetailsInput) => Promise<Vehicle>;
  /**
   * Sets a Vehicle's fuel gauge alone, as a change made on this phone: the
   * inline gauge question on a Dashboard Photo. The Capacity Nudge then asks
   * for the Tank Capacity alone. A changed gauge forgets the Dashboard Layout.
   */
  setVehicleGauge: (vehicleId: string, gauge: Gauge) => Promise<Vehicle>;
  /**
   * The Vehicle the one-time Tank Capacity and gauge nudge asks about, or
   * null. Saving a Vehicle through the form, or dismissing the nudge, retires
   * it for that Vehicle for good (device-only, never synced).
   */
  capacityNudgeVehicle: Vehicle | null;
  dismissCapacityNudge: (vehicleId: string) => Promise<void>;
  deleteVehicle: (vehicleId: string) => Promise<void>;
  addFillUp: (input: AddFillUpInput) => Promise<FillUp>;
  /**
   * Saves a past Fill-Up's edited values as a change made on this phone.
   * Saving nothing new writes nothing.
   */
  updateFillUp: (fillUpId: string, input: FillUpEditInput) => Promise<FillUp>;
  deleteFillUp: (fillUpId: string) => Promise<void>;
  loadSampleData: () => Promise<void>;
  /**
   * Erase Data: permanently removes every Vehicle and Fill-Up on this phone and
   * the active-vehicle choice, keeping the Benchmark City and the sign-in.
   * Signed in, it erases the cloud first and sets the Erase Point (ADR 0002);
   * if the cloud can't be reached it rejects with nothing erased anywhere.
   */
  eraseData: () => Promise<void>;
  /**
   * Re-prices the Benchmark City; with no city picked by hand, re-detects it
   * (prompting when asked to). Also downloads the Rate Sheet in the
   * background, whatever the age of the last download; benchmarks re-price
   * when it lands.
   */
  refreshLocalPrices: (interactiveLocationPrompt?: boolean) => Promise<void>;
  /** Picks the Benchmark City by hand and remembers it: it wins over detected location. */
  setBenchmarkCity: (city: string) => Promise<void>;
  /** Forgets the hand-picked Benchmark City and re-detects it, asking for location if needed. */
  clearBenchmarkCity: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<{ needsVerification: boolean }>;
  signOut: () => Promise<void>;
  /**
   * Account Deletion: re-authenticates with the password, has the
   * `delete-account` Edge Function delete the Sync Profile and its cloud data,
   * then signs out and, if asked, erases this phone's data. Throws with a
   * message for the user when nothing was deleted (wrong password, offline,
   * the function failed).
   */
  deleteAccount: (
    password: string,
    options: DeleteAccountOptions
  ) => Promise<DeleteAccountResult>;
  /** Hides the sync notice. */
  dismissSyncNotice: () => void;
  syncNow: () => Promise<void>;
  updates: UpdatesState;
  /** Checks for a newer version and downloads it; reports the outcome in `updates.status`. */
  checkForUpdate: () => Promise<void>;
  /** Restarts into the ready update. Callers must not call it while a sheet is open. */
  applyUpdate: () => Promise<void>;
  /** Hides the Update ready pill for the rest of the session. */
  dismissUpdatePill: () => void;
  /** The camera and text recognition Scan reads photos with. */
  scanPort: ScanPort;
  /** This phone's Fill-Up Draft, if one is live. Device-only: it never syncs. */
  fillUpDraft: FillUpDraft | null;
  /** Starts or updates the Fill-Up Draft. */
  saveFillUpDraft: (draft: FillUpDraft) => Promise<void>;
  /** Ends the Fill-Up Draft (Seal, Discard draft) and deletes its photos. */
  endFillUpDraft: () => Promise<void>;
  /**
   * Each Vehicle's Dashboard Layout learned on this phone, by Vehicle id.
   * Device-only: it never syncs.
   */
  dashboardLayouts: Record<string, DashboardLayout>;
  /** Saves what a Scan sealed with its odometer and Gauge Reading unchanged taught. */
  saveDashboardLayout: (vehicleId: string, layout: DashboardLayout) => Promise<void>;
}

const OctaneContext = createContext<OctaneContextValue | null>(null);

/**
 * Where this phone keeps its last sync time and the latest Erase Point it has
 * handled (exactly as the server stamped it) for one Sync Profile. Both belong
 * to that profile (ADR 0002): a phone signed in to another one has never
 * synced with it.
 */
function syncMetaKeys(userId: string) {
  return {
    lastSyncedAt: `last_synced_at:${userId}`,
    handledErasePoint: `handled_erase_point:${userId}`,
  };
}
// The hand-picked Benchmark City; an empty value means none (detect instead).
const BENCHMARK_CITY_META_KEY = "benchmark_city";
// Set once the Location Primer has been answered, whatever the answer.
const LOCATION_PRIMER_META_KEY = "location_primer_answered";
// JSON array of the Vehicle ids whose Tank Capacity nudge was answered or dismissed.
const CAPACITY_NUDGE_META_KEY = "capacity_nudge_retired";

function parseRetiredIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}
// The last downloaded Rate Sheet that passed the check (its JSON), and when
// the last successful download happened (epoch ms).
const RATE_SHEET_META_KEY = "rate_sheet";
const RATE_SHEET_DOWNLOADED_AT_META_KEY = "rate_sheet_downloaded_at";
// Launch and foreground download the Rate Sheet only when the last download is older.
const RATE_SHEET_MAX_AGE_MS = 6 * 60 * 60 * 1000;

const CLOUD_ERASE_FAILED_MESSAGE = "Couldn't reach the cloud. Nothing was erased.";

// The user id this phone was last signed in as; empty once it signs out. A
// session found gone at launch was ended elsewhere, not signed out here.
const SIGNED_IN_USER_META_KEY = "signed_in_user_id";

const DELETED_ELSEWHERE_NOTICE = "Your Sync Profile was deleted from another device.";
const WAIT_FOR_SYNC_MESSAGE = "Wait for Sync Now to finish, then try again.";
const DELETE_FAILED_MESSAGE =
  "Couldn't delete your Sync Profile. Nothing was deleted. Try again.";

/** The active Vehicle: the preferred one if still live, else the first live one. */
function chooseActiveVehicle(
  vehicles: Vehicle[],
  preferredId: string | null
): Vehicle | null {
  const live = vehicles.filter((v) => !v.deletedAt);
  return live.find((v) => v.id === preferredId) ?? live[0] ?? null;
}
/** The one-time notice after a sync applied another device's Erase Point. */
function erasedElsewhereNotice(erasePoint: string): string {
  const at = parseErasePoint(erasePoint);
  if (Number.isNaN(at)) return "Your data was erased from another device.";
  const date = new Date(at).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `Your data was erased from another device on ${date}.`;
}

/** A stored Rate Sheet, if it still parses and passes the check. */
function parseStoredRateSheet(saved: string | null): RateSheet | null {
  if (!saved) return null;
  try {
    const checked = checkRateSheet(JSON.parse(saved));
    return checked.ok ? checked.sheet : null;
  } catch {
    return null;
  }
}

/** A saved epoch-ms time, or null. */
function parseSavedTime(saved: string | null): number | null {
  const time = saved ? Number(saved) : NaN;
  return Number.isFinite(time) ? time : null;
}

/** A saved city name, if it is still one of the Rate Sheet's Benchmark Cities. */
function knownBenchmarkCity(sheet: RateSheet, saved: string | null): string | null {
  return matchBenchmarkCity(sheet, saved)?.city ?? null;
}

function handPickedBenchmarkCity(
  city: string,
  permissionStatus: DetectedLocation["permissionStatus"]
): DetectedLocation {
  return { countryCode: "IN", regionLabel: `${city}, IN`, permissionStatus };
}

/**
 * Updaters that have had their launch check. The real updater lives as long as
 * the JS runtime, so a remount without a cold start doesn't check again.
 */
const launchCheckedUpdaters = new WeakSet<UpdaterPort>();

const supabaseConfig = {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL,
  anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
};

const defaultStorageAdapter: OctaneStorageAdapter = {
  loadAllVehicles,
  upsertVehicle,
  loadAllFillUps,
  upsertFillUp,
  upsertVehicleWithFillUps,
  getMetaValue,
  setMetaValue,
  eraseAll,
  eraseRecords,
};

export interface OctaneStoreProviderProps {
  children: React.ReactNode;
  storage?: OctaneStorageAdapter;
  locationPort?: LocationPort;
  /** Downloads the published Rate Sheet. */
  rateSheetPort?: RateSheetPort;
  /** The Rate Sheet shipped with the app; tests pass a fixed one. */
  bundledRateSheet?: RateSheet;
  supabaseClient?: ReturnType<typeof createOctaneSupabaseClient>;
  supabaseConfigured?: boolean;
  syncRunner?: typeof syncWithSupabase;
  updater?: UpdaterPort;
  /** The camera and text recognition for Scan; tests pass a fake. */
  scanPort?: ScanPort;
}

/**
 * Whether saving `gauge` edits the Vehicle's gauge, which makes its learned
 * Dashboard Layout stale. Setting a first gauge changes none: what was
 * learned of the odometer still holds.
 */
function gaugeEdited(target: Vehicle, gauge: Gauge | null | undefined): boolean {
  return target.gauge != null && JSON.stringify(gauge ?? null) !== JSON.stringify(target.gauge);
}

export function OctaneStoreProvider({
  children,
  storage = defaultStorageAdapter,
  locationPort = deviceLocationPort,
  rateSheetPort = deviceRateSheetPort,
  bundledRateSheet = BUNDLED_RATE_SHEET,
  supabaseClient: supabaseClientOverride,
  supabaseConfigured,
  syncRunner = syncWithSupabase,
  updater = deviceUpdater,
  scanPort = deviceScanPort,
}: OctaneStoreProviderProps) {
  const [isHydrated, setIsHydrated] = useState(false);
  const {
    fillUpDraft,
    saveFillUpDraft,
    endFillUpDraft,
    endFillUpDraftWithout,
    hydrateFillUpDraft,
    forgetFillUpDraftAfterErase,
  } = useFillUpDraftStore(storage, scanPort);
  const {
    dashboardLayouts,
    loadDashboardLayouts,
    hydrateDashboardLayouts,
    saveDashboardLayout,
    forgetDashboardLayout,
    forgetDashboardLayoutsAfterErase,
  } = useDashboardLayoutStore(storage);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [fillUps, setFillUps] = useState<FillUp[]>([]);
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(null);
  const [location, setLocation] = useState<DetectedLocation>(() =>
    indiaAverageLocation("unasked")
  );
  const [localQuotes, setLocalQuotes] = useState<
    Partial<Record<FuelVariantId, LocalFuelPriceQuote>>
  >({});
  // The Rate Sheet benchmarks are priced from: the Bundled Rate Sheet until
  // hydration reads a newer stored one or a download lands.
  const [rateSheet, setRateSheet] = useState<RateSheet>(bundledRateSheet);
  // Read by pricing callbacks, so a new sheet doesn't rebuild them. Moved
  // together with the state, so a re-price right after sees the new sheet.
  const rateSheetRef = useRef(rateSheet);
  const applyRateSheet = useCallback((sheet: RateSheet) => {
    rateSheetRef.current = sheet;
    setRateSheet(sheet);
  }, []);
  // When the last successful Rate Sheet download happened (epoch ms); null:
  // never, or not read yet. Undefined until hydration reads it.
  const rateSheetDownloadedAtRef = useRef<number | null | undefined>(undefined);
  const [isRefreshingPrices, setIsRefreshingPrices] = useState(false);
  const [isLocationPrimerPending, setIsLocationPrimerPending] = useState(false);
  // Set by any answer, so a hydration still in flight can't raise the primer after it.
  const primerAnsweredRef = useRef(false);
  const [retiredCapacityNudges, setRetiredCapacityNudges] = useState<string[]>([]);
  // Read and written synchronously, so retiring merges with a hydration in flight.
  const retiredCapacityNudgesRef = useRef<string[]>([]);

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  // The last sync of the Sync Profile it was read for: another one's never shows.
  const [savedLastSync, setSavedLastSync] = useState<{
    userId: string;
    at: string | null;
  } | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  // The signed-in user as the auth listener last saw it, read without re-rendering.
  const userIdRef = useRef<string | null>(null);
  // True while this phone signs itself out, so the auth listener can tell that
  // apart from a session the server ended.
  const signingOutRef = useRef(false);

  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ phase: "idle" });
  const [updatePillDismissed, setUpdatePillDismissed] = useState(false);

  const supabase = useMemo(
    () =>
      supabaseClientOverride !== undefined
        ? supabaseClientOverride
        : createOctaneSupabaseClient(supabaseConfig, AsyncStorage),
    [supabaseClientOverride]
  );

  const activeVehicles = useMemo(
    () => vehicles.filter((v) => !v.deletedAt),
    [vehicles]
  );
  const activeFillUps = useMemo(
    () => fillUps.filter((f) => !f.deletedAt),
    [fillUps]
  );

  // The Fill-Up Draft ends with its Vehicle: archived here, or deleted on another phone.
  useEffect(() => {
    if (isHydrated) endFillUpDraftWithout(activeVehicles.map((v) => v.id));
  }, [isHydrated, activeVehicles, fillUpDraft, endFillUpDraftWithout]);

  const activeVehicle = useMemo(
    () =>
      activeVehicles.find((v) => v.id === activeVehicleId) ??
      activeVehicles[0] ??
      null,
    [activeVehicles, activeVehicleId]
  );

  // The hand-picked Benchmark City (null: use detected location). Undefined
  // until hydration reads the saved one, unless the user picks or clears first.
  const benchmarkCityRef = useRef<string | null | undefined>(undefined);
  // Only the latest Benchmark City lookup may land: a city picked while launch
  // detection is still running must not be overwritten by it.
  const benchmarkRequestRef = useRef(0);

  /** The Benchmark City rule: picked by hand, else detected, else India (Avg). */
  const resolveBenchmarkCity = useCallback(
    async (interactivePrompt: boolean): Promise<DetectedLocation> => {
      const manualCity = benchmarkCityRef.current;
      let status = await locationPort.getPermissionStatus();
      if (manualCity) return handPickedBenchmarkCity(manualCity, status);
      if (status !== "granted" && interactivePrompt) {
        status = await locationPort.requestPermission();
      }
      return status === "granted"
        ? locationPort.detect()
        : indiaAverageLocation(status);
    },
    [locationPort]
  );

  // The Benchmark City the current quotes were priced for; null until the
  // first lookup lands. A new Rate Sheet re-quotes it without a new lookup.
  const pricedLocationRef = useRef<DetectedLocation | null>(null);

  /** Quotes every Fuel Variant for `loc` from the Rate Sheet in use. */
  const quoteLocation = useCallback(
    (
      loc: DetectedLocation,
      targetVehicles: Vehicle[],
      targetFillUps: FillUp[],
      focusedVehicle: Vehicle | null
    ) => {
      const unitMap = new Map(targetVehicles.map((v) => [v.id, v.volumeUnit]));
      return quoteAllVariants({
        location: loc,
        rateSheet: rateSheetRef.current,
        volumeUnit: focusedVehicle?.volumeUnit ?? "L",
        currency: focusedVehicle?.currency ?? "INR",
        fillUps: targetFillUps,
        volumeUnitResolver: (vid) => unitMap.get(vid) ?? "L",
      });
    },
    []
  );

  const refreshPricesInternal = useCallback(
    async (
      interactivePrompt: boolean,
      targetVehicles: Vehicle[],
      targetFillUps: FillUp[],
      focusedVehicle: Vehicle | null
    ) => {
      const request = ++benchmarkRequestRef.current;
      const isLatest = () => request === benchmarkRequestRef.current;
      setIsRefreshingPrices(true);
      try {
        const loc = await resolveBenchmarkCity(interactivePrompt);
        if (!isLatest()) return;
        pricedLocationRef.current = loc;
        setLocation(loc);
        setLocalQuotes(quoteLocation(loc, targetVehicles, targetFillUps, focusedVehicle));
      } finally {
        if (isLatest()) setIsRefreshingPrices(false);
      }
    },
    [quoteLocation, resolveBenchmarkCity]
  );

  // Initial local hydration (instant, zero auth required)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [
        loadedVehicles,
        loadedFills,
        savedActiveId,
        savedBenchmarkCity,
        savedPrimerAnswer,
        savedRetiredNudges,
        savedRateSheet,
        savedRateSheetDownloadedAt,
        savedFillUpDraft,
        permissionStatus,
      ] = await Promise.all([
        storage.loadAllVehicles(),
        storage.loadAllFillUps(),
        storage.getMetaValue(ACTIVE_VEHICLE_META_KEY),
        storage.getMetaValue(BENCHMARK_CITY_META_KEY),
        storage.getMetaValue(LOCATION_PRIMER_META_KEY),
        storage.getMetaValue(CAPACITY_NUDGE_META_KEY).catch(() => null),
        // An unreadable cache only costs the downloaded prices until the next download.
        storage.getMetaValue(RATE_SHEET_META_KEY).catch(() => null),
        storage.getMetaValue(RATE_SHEET_DOWNLOADED_AT_META_KEY).catch(() => null),
        // An unreadable draft costs only the fill in progress.
        storage.getMetaValue(FILL_UP_DRAFT_META_KEY).catch(() => null),
        locationPort.getPermissionStatus(),
      ]);

      // Before the sheet can open a camera, so the first Scan already looks there.
      const savedLayouts = await loadDashboardLayouts(
        loadedVehicles.filter((v) => !v.deletedAt).map((v) => v.id)
      );

      if (!mounted) return;
      // Before any network call: the newer of the stored sheet and the bundle,
      // so a store build or OTA update with a newer bundle wins.
      const fromStorage = chooseRateSheet(
        parseStoredRateSheet(savedRateSheet),
        bundledRateSheet
      );
      if (rateSheetDownloadedAtRef.current === undefined) {
        applyRateSheet(fromStorage);
        rateSheetDownloadedAtRef.current = parseSavedTime(savedRateSheetDownloadedAt);
      } else {
        // A refresh's download landed first: it wins unless storage is newer.
        applyRateSheet(chooseRateSheet(fromStorage, rateSheetRef.current));
      }
      if (benchmarkCityRef.current === undefined) {
        benchmarkCityRef.current = knownBenchmarkCity(
          rateSheetRef.current,
          savedBenchmarkCity
        );
      }
      if (savedPrimerAnswer) primerAnsweredRef.current = true;
      setIsLocationPrimerPending(
        !primerAnsweredRef.current &&
          permissionStatus !== "granted" &&
          !benchmarkCityRef.current
      );
      retiredCapacityNudgesRef.current = [
        ...new Set([...parseRetiredIds(savedRetiredNudges), ...retiredCapacityNudgesRef.current]),
      ];
      setRetiredCapacityNudges(retiredCapacityNudgesRef.current);
      hydrateFillUpDraft(savedFillUpDraft);
      hydrateDashboardLayouts(savedLayouts);
      setVehicles(loadedVehicles);
      setFillUps(loadedFills);

      const chosen = chooseActiveVehicle(loadedVehicles, savedActiveId);
      setActiveVehicleId(chosen?.id ?? null);
      setIsHydrated(true);

      await refreshPricesInternal(false, loadedVehicles, loadedFills, chosen);
    })();

    return () => {
      mounted = false;
    };
  }, [
    locationPort,
    refreshPricesInternal,
    storage,
    applyRateSheet,
    bundledRateSheet,
    hydrateFillUpDraft,
    loadDashboardLayouts,
    hydrateDashboardLayouts,
  ]);

  const lastSyncedAt =
    userId && savedLastSync?.userId === userId ? savedLastSync.at : null;
  useEffect(() => {
    if (!userId) return;
    let current = true;
    void storage
      .getMetaValue(syncMetaKeys(userId).lastSyncedAt)
      .catch(() => null)
      .then((at) => {
        if (current) setSavedLastSync({ userId, at });
      });
    return () => {
      current = false;
    };
  }, [storage, userId]);

  // Optional Supabase auth listener
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const applySession = (user: { id: string; email?: string } | null | undefined) => {
      const id = user?.id ?? null;
      if (id !== userIdRef.current) {
        // A failed save only costs the notice after a session ended elsewhere.
        void storage.setMetaValue(SIGNED_IN_USER_META_KEY, id ?? "").catch(() => {});
      }
      userIdRef.current = id;
      setUserId(id);
      setUserEmail(user?.email ?? null);
    };
    void (async () => {
      const [{ data }, lastSignedInUser] = await Promise.all([
        supabase.auth.getSession(),
        storage.getMetaValue(SIGNED_IN_USER_META_KEY).catch(() => null),
      ]);
      if (!active) return;
      // Signed in when the app last ran, but the auth client dropped the
      // session while starting up: the server refused it.
      if (!data.session && lastSignedInUser && !userIdRef.current) {
        setSyncNotice(DELETED_ELSEWHERE_NOTICE);
        void storage.setMetaValue(SIGNED_IN_USER_META_KEY, "").catch(() => {});
      }
      if (data.session || !userIdRef.current) applySession(data.session?.user);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // Signed out without this phone asking: the auth server refused the
      // session (revoked, or the Sync Profile was deleted elsewhere). Local data stays.
      if (event === "SIGNED_OUT" && userIdRef.current && !signingOutRef.current) {
        setSyncNotice(DELETED_ELSEWHERE_NOTICE);
      }
      applySession(session?.user);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [storage, supabase]);

  // Latest-value refs for async callbacks; synced after commit, never during render.
  const vehiclesRef = useRef(vehicles);
  const fillUpsRef = useRef(fillUps);
  const activeVehicleRef = useRef(activeVehicle);
  useLayoutEffect(() => {
    vehiclesRef.current = vehicles;
    fillUpsRef.current = fillUps;
    activeVehicleRef.current = activeVehicle;
  }, [vehicles, fillUps, activeVehicle]);

  /** Re-prices the Benchmark City from the latest Vehicles, Fill-Ups and Rate Sheet. */
  const repriceLocal = useCallback(
    async (interactiveLocationPrompt = false) => {
      await refreshPricesInternal(
        interactiveLocationPrompt,
        vehiclesRef.current,
        fillUpsRef.current,
        activeVehicleRef.current
      );
    },
    [refreshPricesInternal]
  );

  /**
   * Re-quotes the Benchmark City already priced, from the Rate Sheet in use:
   * no lookup, no spinner, and a lookup in flight still lands. With none
   * landed yet, the first one prices from the new sheet anyway.
   */
  const requoteLocal = useCallback(() => {
    const loc = pricedLocationRef.current;
    if (!loc) return;
    setLocalQuotes(
      quoteLocation(loc, vehiclesRef.current, fillUpsRef.current, activeVehicleRef.current)
    );
  }, [quoteLocation]);

  // One Rate Sheet download at a time; a trigger while one runs joins it.
  const rateSheetDownloadRef = useRef<Promise<void> | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /**
   * Downloads the Rate Sheet once, never retrying. A download that fails the
   * check (or has an unknown schema version) is discarded and the sheet in
   * use stays. A good one is stored, and benchmarks re-price from it unless
   * the sheet in use was checked later. Never rejects.
   */
  const downloadRateSheet = useCallback((): Promise<void> => {
    if (rateSheetDownloadRef.current) return rateSheetDownloadRef.current;
    const run = (async () => {
      let downloaded: RateSheet;
      try {
        const checked = checkRateSheet(await rateSheetPort.download());
        if (!checked.ok) return;
        downloaded = checked.sheet;
      } catch {
        return;
      }
      const downloadedAt = Date.now();
      rateSheetDownloadedAtRef.current = downloadedAt;
      // A copy older than the sheet in use (a stale CDN copy) is a successful
      // download but replaces nothing. Ties go to the download: a price
      // corrected by hand may keep its checked time.
      const next = chooseRateSheet(rateSheetRef.current, downloaded);
      // A failed save costs the cache, not the prices: they still apply now.
      await Promise.all([
        next === downloaded
          ? storage.setMetaValue(RATE_SHEET_META_KEY, JSON.stringify(downloaded))
          : null,
        storage.setMetaValue(RATE_SHEET_DOWNLOADED_AT_META_KEY, String(downloadedAt)),
      ]).catch(() => {});
      if (!mountedRef.current || next !== downloaded) return;
      applyRateSheet(downloaded);
      requoteLocal();
    })().finally(() => {
      rateSheetDownloadRef.current = null;
    });
    rateSheetDownloadRef.current = run;
    return run;
  }, [rateSheetPort, requoteLocal, storage, applyRateSheet]);

  /** Downloads the Rate Sheet if the last successful download is over 6 hours old. */
  const downloadStaleRateSheet = useCallback(() => {
    const last = rateSheetDownloadedAtRef.current;
    if (last === undefined) return; // Not hydrated yet: hydration downloads.
    // A last download in the future means the clock went back: treat it as stale.
    const age = last === null ? Infinity : Date.now() - last;
    if (age >= 0 && age <= RATE_SHEET_MAX_AGE_MS) return;
    void downloadRateSheet();
  }, [downloadRateSheet]);

  // On launch (once hydrated and priced from what's stored), in the background.
  useEffect(() => {
    if (isHydrated) downloadStaleRateSheet();
  }, [downloadStaleRateSheet, isHydrated]);

  // On returning to the foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") downloadStaleRateSheet();
    });
    return () => subscription.remove();
  }, [downloadStaleRateSheet]);

  const refreshLocalPrices = useCallback(
    async (interactiveLocationPrompt = false) => {
      // Not awaited: a slow download never holds up the refresh.
      void downloadRateSheet();
      await repriceLocal(interactiveLocationPrompt);
    },
    [downloadRateSheet, repriceLocal]
  );

  /** Any answer, or a Benchmark City chosen some other way, retires the primer for good. */
  const markLocationPrimerAnswered = useCallback(async () => {
    setIsLocationPrimerPending(false);
    if (primerAnsweredRef.current) return;
    primerAnsweredRef.current = true;
    try {
      await storage.setMetaValue(LOCATION_PRIMER_META_KEY, "1");
    } catch {
      // Not saved: it stays hidden this session and asks again on the next launch.
      primerAnsweredRef.current = false;
    }
  }, [storage]);

  const setBenchmarkCity = useCallback(
    async (city: string) => {
      const known = knownBenchmarkCity(rateSheetRef.current, city);
      if (!known) return;
      benchmarkCityRef.current = known;
      await Promise.all([
        storage.setMetaValue(BENCHMARK_CITY_META_KEY, known),
        markLocationPrimerAnswered(),
        repriceLocal(false),
      ]);
    },
    [markLocationPrimerAnswered, repriceLocal, storage]
  );

  const clearBenchmarkCity = useCallback(async () => {
    benchmarkCityRef.current = null;
    await Promise.all([
      storage.setMetaValue(BENCHMARK_CITY_META_KEY, ""),
      markLocationPrimerAnswered(),
      repriceLocal(true),
    ]);
  }, [markLocationPrimerAnswered, repriceLocal, storage]);

  const answerLocationPrimer = useCallback(
    async (answer: LocationPrimerAnswer) => {
      if (answer === "choose-city") {
        // Answered at once: dismissing the Benchmark Selector counts too.
        await markLocationPrimerAnswered();
        return;
      }
      // The primer stays up behind the OS prompt; whatever the user answers, it's done.
      try {
        await locationPort.requestPermission();
      } finally {
        await markLocationPrimerAnswered();
      }
      // No city is picked while the primer shows, so this detects (if granted).
      await repriceLocal(false);
    },
    [locationPort, markLocationPrimerAnswered, repriceLocal]
  );

  const selectVehicle = useCallback(
    (vehicleId: string) => {
      setActiveVehicleId(vehicleId);
      void storage.setMetaValue(ACTIVE_VEHICLE_META_KEY, vehicleId);
    },
    [storage]
  );

  /** Retires the Tank Capacity nudge for this Vehicle, for good. */
  const retireCapacityNudge = useCallback(
    async (vehicleId: string) => {
      if (retiredCapacityNudgesRef.current.includes(vehicleId)) return;
      const retired = [...retiredCapacityNudgesRef.current, vehicleId];
      retiredCapacityNudgesRef.current = retired;
      setRetiredCapacityNudges(retired);
      try {
        await storage.setMetaValue(CAPACITY_NUDGE_META_KEY, JSON.stringify(retired));
      } catch {
        // Not saved: hidden this session, and asks once more on the next launch.
      }
    },
    [storage]
  );

  const addVehicle = useCallback(
    async (input: AddVehicleInput) => {
      const now = new Date().toISOString();
      const vehicle: Vehicle = {
        id: createUuid(),
        name: input.name.trim(),
        makeModel: input.makeModel?.trim() || undefined,
        year: input.year,
        licensePlate: input.licensePlate?.trim() || undefined,
        distanceUnit: input.distanceUnit,
        volumeUnit: input.volumeUnit,
        currency: input.currency,
        defaultFuelVariant: input.defaultFuelVariant,
        tankCapacity: input.tankCapacity ?? undefined,
        gauge: input.gauge ?? null,
        accentColor: input.accentColor,
        createdAt: now,
        updatedAt: now,
        localChangedAt: now,
        deletedAt: null,
      };
      await storage.upsertVehicle(vehicle);
      // The form just asked for its capacity and gauge: no nudge for it later.
      await retireCapacityNudge(vehicle.id);
      setVehicles((prev) => [...prev, vehicle]);
      setActiveVehicleId(vehicle.id);
      await storage.setMetaValue(ACTIVE_VEHICLE_META_KEY, vehicle.id);
      return vehicle;
    },
    [retireCapacityNudge, storage]
  );

  const updateVehicle = useCallback(
    async (vehicleId: string, input: VehicleDetailsInput) => {
      const target = vehiclesRef.current.find((v) => v.id === vehicleId && !v.deletedAt);
      if (!target) throw new Error("This Vehicle is no longer in your Garage.");

      const tankCapacity =
        input.tankCapacity !== undefined
          ? (input.tankCapacity ?? undefined)
          : typeof target.tankCapacity === "number"
            ? convertVolume(target.tankCapacity, target.volumeUnit, input.volumeUnit)
            : target.tankCapacity;
      const gauge = input.gauge !== undefined ? input.gauge : (target.gauge ?? null);
      const details = {
        name: input.name.trim(),
        makeModel: input.makeModel?.trim() || undefined,
        year: input.year,
        distanceUnit: input.distanceUnit,
        volumeUnit: input.volumeUnit,
        currency: input.currency,
        defaultFuelVariant: input.defaultFuelVariant,
        accentColor: input.accentColor,
        tankCapacity,
        gauge,
      };
      // Gauge is a small object, so compare every detail by value.
      const unchanged = (Object.keys(details) as (keyof typeof details)[]).every(
        (key) => JSON.stringify(details[key] ?? null) === JSON.stringify(target[key] ?? null)
      );
      // Saving the form answers the Tank Capacity nudge, changed or not.
      if (unchanged) {
        await retireCapacityNudge(vehicleId);
        return target;
      }

      const now = new Date().toISOString();
      const unitsChanged = unitsDiffer(details, target);
      const updated: Vehicle = {
        ...target,
        ...details,
        updatedAt: now,
        localChangedAt: now,
      };
      const convertedFillUps: FillUp[] = unitsChanged
        ? fillUpsRef.current
            .filter((f) => f.vehicleId === vehicleId && !f.deletedAt)
            .map((f) => ({
              ...convertFillUpUnits(f, target, details),
              updatedAt: now,
              localChangedAt: now,
            }))
        : [];

      await storage.upsertVehicleWithFillUps(updated, convertedFillUps);
      if (gaugeEdited(target, details.gauge)) await forgetDashboardLayout(vehicleId);
      await retireCapacityNudge(vehicleId);
      setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? updated : v)));
      if (convertedFillUps.length > 0) {
        const byId = new Map(convertedFillUps.map((f) => [f.id, f]));
        setFillUps((prev) => prev.map((f) => byId.get(f.id) ?? f));
      }
      return updated;
    },
    [forgetDashboardLayout, retireCapacityNudge, storage]
  );

  const setVehicleGauge = useCallback(
    async (vehicleId: string, gauge: Gauge) => {
      const target = vehiclesRef.current.find((v) => v.id === vehicleId && !v.deletedAt);
      if (!target) throw new Error("This Vehicle is no longer in your Garage.");
      if (JSON.stringify(target.gauge ?? null) === JSON.stringify(gauge)) return target;
      const now = new Date().toISOString();
      const updated: Vehicle = { ...target, gauge, updatedAt: now, localChangedAt: now };
      await storage.upsertVehicle(updated);
      if (gaugeEdited(target, gauge)) await forgetDashboardLayout(vehicleId);
      setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? updated : v)));
      return updated;
    },
    [forgetDashboardLayout, storage]
  );

  const deleteVehicle = useCallback(
    async (vehicleId: string) => {
      const target = vehiclesRef.current.find((v) => v.id === vehicleId);
      if (!target) return;
      const now = new Date().toISOString();
      const tombstoned: Vehicle = {
        ...target,
        deletedAt: now,
        updatedAt: now,
        localChangedAt: now,
      };
      await storage.upsertVehicle(tombstoned);
      await forgetDashboardLayout(vehicleId);
      setVehicles((prev) =>
        prev.map((v) => (v.id === vehicleId ? tombstoned : v))
      );
      if (activeVehicleId === vehicleId) {
        const next = vehiclesRef.current.find(
          (v) => v.id !== vehicleId && !v.deletedAt
        );
        setActiveVehicleId(next?.id ?? null);
      }
    },
    [activeVehicleId, forgetDashboardLayout, storage]
  );

  const addFillUp = useCallback(
    async (input: AddFillUpInput) => {
      const now = new Date().toISOString();
      const quote = localQuotes[input.fuelVariant];
      const vehicle = vehiclesRef.current.find((v) => v.id === input.vehicleId);
      const fillUp: FillUp = {
        id: createUuid(),
        vehicleId: input.vehicleId,
        fuelAmount: input.fuelAmount,
        totalCost: input.totalCost,
        odometer: input.odometer,
        fuelVariant: input.fuelVariant,
        loggedAt: input.loggedAt ?? now,
        stationName: input.stationName?.trim() || undefined,
        locationLabel: location.regionLabel,
        countryCode: location.countryCode,
        latitude: location.latitude,
        longitude: location.longitude,
        // Cached quotes follow whichever Vehicle refreshed them: store the price in
        // this Vehicle's unit and currency, or nothing when it can't be compared.
        localBenchmarkPrice: vehicle
          ? comparableBenchmarkPrice(vehicle, quote) ?? undefined
          : undefined,
        notes: input.notes?.trim() || undefined,
        fullFill: input.fullFill ?? null,
        gaugeReading: input.gaugeReading ?? null,
        createdAt: now,
        updatedAt: now,
        localChangedAt: now,
        deletedAt: null,
      };
      await storage.upsertFillUp(fillUp);
      setFillUps((prev) => [fillUp, ...prev]);
      return fillUp;
    },
    [localQuotes, location, storage]
  );

  const updateFillUp = useCallback(
    async (fillUpId: string, input: FillUpEditInput) => {
      const target = fillUpsRef.current.find((f) => f.id === fillUpId && !f.deletedAt);
      if (!target) throw new Error("This Fill-Up is no longer in your ledger.");
      const edited = {
        fuelAmount: input.fuelAmount,
        totalCost: input.totalCost,
        odometer: input.odometer,
        fuelVariant: input.fuelVariant,
        stationName: input.stationName?.trim() || undefined,
        notes: input.notes?.trim() || undefined,
        fullFill: input.fullFill ?? null,
        gaugeReading: input.gaugeReading ?? null,
      } satisfies Partial<FillUp>;
      const unchanged = (Object.keys(edited) as (keyof typeof edited)[]).every(
        (key) => (target[key] ?? null) === (edited[key] ?? null)
      );
      if (unchanged) return target;

      const now = new Date().toISOString();
      const updated: FillUp = { ...target, ...edited, updatedAt: now, localChangedAt: now };
      // The benchmark was captured for the old grade, and today's quotes don't
      // say what the new one cost back then: keep none rather than a wrong one.
      if (edited.fuelVariant !== target.fuelVariant) updated.localBenchmarkPrice = undefined;
      await storage.upsertFillUp(updated);
      setFillUps((prev) => prev.map((f) => (f.id === fillUpId ? updated : f)));
      return updated;
    },
    [storage]
  );

  const deleteFillUp = useCallback(
    async (fillUpId: string) => {
      const target = fillUpsRef.current.find((f) => f.id === fillUpId);
      if (!target) return;
      const now = new Date().toISOString();
      const tombstoned: FillUp = {
        ...target,
        deletedAt: now,
        updatedAt: now,
        localChangedAt: now,
      };
      await storage.upsertFillUp(tombstoned);
      setFillUps((prev) =>
        prev.map((f) => (f.id === fillUpId ? tombstoned : f))
      );
    },
    [storage]
  );

  const loadSampleData = useCallback(async () => {
    // Made on this phone just now, whatever their back-dated updatedAt says.
    const now = new Date().toISOString();
    const sample = buildSampleGarage();
    const sampleVehicles = sample.vehicles.map((v) => ({ ...v, localChangedAt: now }));
    const sampleFills = sample.fillUps.map((f) => ({ ...f, localChangedAt: now }));
    for (const v of sampleVehicles) {
      await storage.upsertVehicle(v);
    }
    for (const f of sampleFills) {
      await storage.upsertFillUp(f);
    }
    const mergedV = [...vehiclesRef.current, ...sampleVehicles];
    const mergedF = [...sampleFills, ...fillUpsRef.current];
    setVehicles(mergedV);
    setFillUps(mergedF);
    const first = sampleVehicles[0];
    if (first) {
      setActiveVehicleId(first.id);
      await storage.setMetaValue(ACTIVE_VEHICLE_META_KEY, first.id);
      await refreshPricesInternal(false, mergedV, mergedF, first);
    }
  }, [refreshPricesInternal, storage]);

  // Erase Data and Sync Now never overlap: a sync in flight would write the
  // erased rows back, to the cloud or to this phone.
  const isSyncingRef = useRef(false);
  const isErasingRef = useRef(false);

  /** Erase Data's local part: every Vehicle and Fill-Up on this phone. */
  const eraseLocalData = useCallback(async () => {
    // Scan's device-only state goes with it: the Fill-Up Draft and every Dashboard Layout.
    await storage.eraseAll();
    forgetFillUpDraftAfterErase();
    forgetDashboardLayoutsAfterErase();
    setVehicles([]);
    setFillUps([]);
    setActiveVehicleId(null);
    // Quotes may lean on the erased Fill-Ups; a failed re-price is no erase failure.
    await refreshPricesInternal(false, [], [], null).catch(() => {});
  }, [
    forgetDashboardLayoutsAfterErase,
    forgetFillUpDraftAfterErase,
    refreshPricesInternal,
    storage,
  ]);

  const eraseData = useCallback(async () => {
    if (isSyncingRef.current) {
      throw new Error(WAIT_FOR_SYNC_MESSAGE);
    }
    isErasingRef.current = true;
    try {
      // Signed in: cloud first, all or nothing. Nothing local changes unless
      // the cloud erase and its Erase Point landed.
      let erasePoint: string | null = null;
      if (supabase && userId) {
        try {
          ({ erasePoint } = await eraseCloudData(supabase));
        } catch {
          throw new Error(CLOUD_ERASE_FAILED_MESSAGE);
        }
      }
      try {
        await eraseLocalData();
      } catch (err) {
        if (!erasePoint) throw err;
        // The cloud is already erased; trying again erases this phone too.
        const reason = err instanceof Error ? err.message : "Unknown error.";
        throw new Error(
          `Your cloud data was erased, but this phone's wasn't (${reason}). Try again.`
        );
      }
      // Recorded only once this phone is erased too, so a sync still finds an
      // Erase Point it hasn't handled. A failed save only means the next sync
      // handles it again, which is harmless on an empty phone.
      if (erasePoint && userId) {
        await storage
          .setMetaValue(syncMetaKeys(userId).handledErasePoint, erasePoint)
          .catch(() => {});
      }
    } finally {
      isErasingRef.current = false;
    }
  }, [eraseLocalData, storage, supabase, userId]);

  /**
   * Signs this phone out only and keeps local data. A global sign-out would
   * end the user's other phones' sessions, which they'd report as a Sync
   * Profile deleted elsewhere. Never throws: the session is dropped locally
   * even when the server can't be told.
   */
  const signOut = useCallback(async () => {
    if (!supabase) return;
    signingOutRef.current = true;
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // supabase-js clears the stored session before it reports a failure.
    } finally {
      signingOutRef.current = false;
    }
    userIdRef.current = null;
    setUserId(null);
    setUserEmail(null);
    setSyncError(null);
    await storage.setMetaValue(SIGNED_IN_USER_META_KEY, "").catch(() => {});
  }, [storage, supabase]);

  /** True when the auth server says this phone's Sync Profile or session is gone. */
  const isSyncProfileGone = useCallback(
    async (cause: unknown) => {
      if (!supabase) return false;
      if (isSyncProfileGoneError(cause)) return true;
      try {
        const { error } = await supabase.auth.getUser();
        return isSyncProfileGoneError(error);
      } catch {
        return false;
      }
    },
    [supabase]
  );

  const syncNow = useCallback(async () => {
    if (!supabase || !userId) {
      setSyncError("Sign in to sync across devices.");
      return;
    }
    if (isErasingRef.current) {
      setSyncError("Wait for Erase Data to finish, then try again.");
      return;
    }
    isSyncingRef.current = true;
    setIsSyncing(true);
    setSyncError(null);
    try {
      const metaKeys = syncMetaKeys(userId);
      const [handledErasePoint, savedLastSyncedAt] = await Promise.all([
        storage.getMetaValue(metaKeys.handledErasePoint),
        storage.getMetaValue(metaKeys.lastSyncedAt),
      ]);
      const result = await syncRunner({
        client: supabase,
        userId,
        localVehicles: vehiclesRef.current,
        localFillUps: fillUpsRef.current,
        handledErasePoint,
        lastSyncedAt: savedLastSyncedAt,
        eraseLocalRecords: async (records) => {
          await storage.eraseRecords(records);
          const [remainingVehicles, remainingFills] = await Promise.all([
            storage.loadAllVehicles(),
            storage.loadAllFillUps(),
          ]);
          setVehicles(remainingVehicles);
          setFillUps(remainingFills);
          const chosen = chooseActiveVehicle(remainingVehicles, activeVehicleId);
          setActiveVehicleId(chosen?.id ?? null);
          // Quotes may lean on the erased Fill-Ups; a failed re-price is no sync failure.
          await refreshPricesInternal(
            false,
            remainingVehicles,
            remainingFills,
            chosen
          ).catch(() => {});
        },
        applyRemoteVehicles: async (remoteVehicles) => {
          for (const rv of remoteVehicles) await storage.upsertVehicle(rv);
          setVehicles(await storage.loadAllVehicles());
        },
        applyRemoteFillUps: async (remoteFills) => {
          for (const rf of remoteFills) await storage.upsertFillUp(rf);
          setFillUps(await storage.loadAllFillUps());
        },
      });
      // The handled Erase Point is saved before the last sync time: with only
      // the latter saved, the next sync would apply the same Erase Point again
      // and erase what this one pulled. A failure here fails the sync.
      if (result.erasePoint) {
        await storage.setMetaValue(metaKeys.handledErasePoint, result.erasePoint);
      }
      await storage.setMetaValue(metaKeys.lastSyncedAt, result.syncedAt);
      setSavedLastSync({ userId, at: result.syncedAt });
      if (result.eraseApplied && result.erasePoint) {
        setSyncNotice(erasedElsewhereNotice(result.erasePoint));
      }
    } catch (err) {
      // A sync refused because the Sync Profile is gone signs out and keeps local data.
      if (await isSyncProfileGone(err)) {
        await signOut();
        setSyncNotice(DELETED_ELSEWHERE_NOTICE);
      } else {
        setSyncError(err instanceof Error ? err.message : "Cloud sync failed.");
      }
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [
    activeVehicleId,
    isSyncProfileGone,
    refreshPricesInternal,
    signOut,
    storage,
    supabase,
    syncRunner,
    userId,
  ]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!supabase) {
        throw new Error(
          "Supabase environment variables are not configured in this build."
        );
      }
      setSyncError(null);
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      setSyncNotice(null);
    },
    [supabase]
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!supabase) {
        throw new Error(
          "Supabase environment variables are not configured in this build."
        );
      }
      setSyncError(null);
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      return { needsVerification: !data.session };
    },
    [supabase]
  );

  const deleteAccount = useCallback(
    async (password: string, { alsoEraseLocal }: DeleteAccountOptions) => {
      if (!supabase || !userId || !userEmail) {
        throw new Error("Sign in to delete your Sync Profile.");
      }
      if (isSyncingRef.current) {
        throw new Error(WAIT_FOR_SYNC_MESSAGE);
      }

      // 1. Re-authenticate: a fresh session, and proof it's the owner.
      let reauthError: unknown;
      try {
        ({ error: reauthError } = await supabase.auth.signInWithPassword({
          email: userEmail,
          password,
        }));
      } catch (err) {
        reauthError = err;
      }
      // A refusal from a Sync Profile that's already gone (an earlier attempt
      // deleted it but its answer was lost) finishes the deletion instead.
      let deleted = false;
      if (reauthError) {
        deleted = await isSyncProfileGone(reauthError);
        if (!deleted) {
          throw new Error(
            isWrongPasswordError(reauthError)
              ? "That password isn't right. Nothing was deleted."
              : isRetryableFetchError(reauthError)
                ? "Couldn't reach the cloud. Nothing was deleted."
                : DELETE_FAILED_MESSAGE
          );
        }
      }

      // 2. The Edge Function deletes the Sync Profile and its cloud data, or nothing.
      if (!deleted) {
        try {
          const { data, error } = await supabase.functions.invoke<{ ok?: boolean }>(
            "delete-account",
            { method: "POST" }
          );
          deleted = !error && data?.ok === true;
        } catch {
          deleted = false;
        }
        // No confirmation: unless the auth server says the user is gone after
        // all, nothing was deleted.
        if (!deleted && !(await isSyncProfileGone(null))) {
          throw new Error(DELETE_FAILED_MESSAGE);
        }
      }

      // 3. The Sync Profile is gone: sign out, then erase this phone if asked.
      await signOut();
      if (!alsoEraseLocal) return { localEraseFailed: false };
      try {
        await eraseLocalData();
        return { localEraseFailed: false };
      } catch {
        return { localEraseFailed: true };
      }
    },
    [eraseLocalData, isSyncProfileGone, signOut, supabase, userEmail, userId]
  );

  const dismissSyncNotice = useCallback(() => setSyncNotice(null), []);

  // Latest update status for async callbacks; one check at a time, and none
  // once an update is ready.
  const updateStatusRef = useRef(updateStatus);
  useLayoutEffect(() => {
    updateStatusRef.current = updateStatus;
  }, [updateStatus]);

  const runUpdateCheck = useCallback(
    async (quiet: boolean) => {
      if (!updater.supported || !canCheckForUpdate(updateStatusRef.current)) return;
      // The ref moves at once, so a second check can't start before the re-render.
      const moveTo = (next: UpdateStatus) => {
        updateStatusRef.current = next;
        setUpdateStatus(next);
      };
      moveTo({ phase: "checking" });
      try {
        const kind = await updater.check(() => moveTo({ phase: "downloading" }));
        moveTo(kind ? { phase: "ready", kind } : { phase: "upToDate" });
      } catch (err) {
        // A declined Play prompt leaves nothing to report. The launch check
        // fails quietly; a check the user asked for says so.
        const nothingToSay = quiet || err instanceof UpdateDeclinedError;
        moveTo(nothingToSay ? { phase: "idle" } : { phase: "error" });
      }
    },
    [updater]
  );

  // Once per cold launch, after hydration, in the background.
  useEffect(() => {
    if (!isHydrated || !updater.supported || launchCheckedUpdaters.has(updater)) return;
    launchCheckedUpdaters.add(updater);
    void runUpdateCheck(true);
  }, [isHydrated, runUpdateCheck, updater]);

  const checkForUpdate = useCallback(() => runUpdateCheck(false), [runUpdateCheck]);

  const applyUpdate = useCallback(async () => {
    const status = updateStatusRef.current;
    if (status.phase !== "ready") return;
    try {
      await updater.apply(status.kind);
    } catch {
      // The restart didn't happen: the update stays ready. An OTA update still
      // loads on the next cold launch; a Play update is offered again then.
    }
  }, [updater]);

  const dismissUpdatePill = useCallback(() => setUpdatePillDismissed(true), []);

  const updates: UpdatesState = useMemo(
    () => ({
      supported: updater.supported,
      currentVersion: updater.currentVersion(),
      status: updateStatus,
      pillDismissed: updatePillDismissed,
    }),
    [updater, updateStatus, updatePillDismissed]
  );

  const allVehicleAnalytics = useMemo(() => {
    const map: Record<string, VehicleAnalytics> = {};
    for (const v of activeVehicles) {
      map[v.id] = computeVehicleAnalytics(v, activeFillUps);
    }
    return map;
  }, [activeVehicles, activeFillUps]);

  const activeVehicleAnalytics = useMemo(() => {
    if (!activeVehicle) return null;
    return allVehicleAnalytics[activeVehicle.id] ?? null;
  }, [activeVehicle, allVehicleAnalytics]);

  const fleetAnalytics = useMemo(() => {
    const activeQuote = activeVehicle
      ? localQuotes[activeVehicle.defaultFuelVariant] ?? null
      : null;
    return computeFleetAnalytics({
      vehicles: activeVehicles,
      fillUps: activeFillUps,
      activeVehicleId: activeVehicle?.id,
      localQuote: activeQuote,
    });
  }, [activeVehicles, activeFillUps, activeVehicle, localQuotes]);

  const syncState: SyncAccountState = useMemo(
    () => ({
      isConfigured: supabaseConfigured ?? isSupabaseConfigured(supabaseConfig),
      userId,
      userEmail,
      lastSyncedAt,
      isSyncing,
      error: syncError,
      notice: syncNotice,
    }),
    [supabaseConfigured, userId, userEmail, lastSyncedAt, isSyncing, syncError, syncNotice]
  );

  const capacityNudgeVehicle = useMemo(
    () =>
      findCapacityNudgeVehicle(activeVehicles, retiredCapacityNudges, activeVehicle?.id ?? null),
    [activeVehicles, retiredCapacityNudges, activeVehicle]
  );

  const value = useMemo<OctaneContextValue>(
    () => ({
      isHydrated,
      vehicles: activeVehicles,
      fillUps: activeFillUps,
      activeVehicleId: activeVehicle?.id ?? null,
      activeVehicle,
      activeVehicleAnalytics,
      allVehicleAnalytics,
      fleetAnalytics,
      location,
      localQuotes,
      rateSheet,
      isRefreshingPrices,
      syncState,
      isLocationPrimerPending,
      answerLocationPrimer,
      selectVehicle,
      addVehicle,
      updateVehicle,
      setVehicleGauge,
      capacityNudgeVehicle,
      dismissCapacityNudge: retireCapacityNudge,
      deleteVehicle,
      addFillUp,
      updateFillUp,
      deleteFillUp,
      loadSampleData,
      eraseData,
      refreshLocalPrices,
      setBenchmarkCity,
      clearBenchmarkCity,
      signInWithEmail,
      signUpWithEmail,
      signOut,
      deleteAccount,
      dismissSyncNotice,
      syncNow,
      updates,
      checkForUpdate,
      applyUpdate,
      dismissUpdatePill,
      scanPort,
      fillUpDraft,
      saveFillUpDraft,
      endFillUpDraft,
      dashboardLayouts,
      saveDashboardLayout,
    }),
    [
      isHydrated,
      activeVehicles,
      activeFillUps,
      activeVehicle,
      activeVehicleAnalytics,
      allVehicleAnalytics,
      fleetAnalytics,
      location,
      localQuotes,
      rateSheet,
      isRefreshingPrices,
      syncState,
      isLocationPrimerPending,
      answerLocationPrimer,
      selectVehicle,
      addVehicle,
      updateVehicle,
      setVehicleGauge,
      capacityNudgeVehicle,
      retireCapacityNudge,
      deleteVehicle,
      addFillUp,
      updateFillUp,
      deleteFillUp,
      loadSampleData,
      eraseData,
      refreshLocalPrices,
      setBenchmarkCity,
      clearBenchmarkCity,
      signInWithEmail,
      signUpWithEmail,
      signOut,
      deleteAccount,
      dismissSyncNotice,
      syncNow,
      updates,
      checkForUpdate,
      applyUpdate,
      dismissUpdatePill,
      scanPort,
      fillUpDraft,
      saveFillUpDraft,
      endFillUpDraft,
      dashboardLayouts,
      saveDashboardLayout,
    ]
  );

  return (
    <OctaneContext.Provider value={value}>{children}</OctaneContext.Provider>
  );
}

export function useOctaneStore(): OctaneContextValue {
  const ctx = React.use(OctaneContext);
  if (!ctx) {
    throw new Error("useOctaneStore must be used inside OctaneStoreProvider");
  }
  return ctx;
}
