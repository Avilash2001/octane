import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  computeFleetAnalytics,
  computeVehicleAnalytics,
  matchIndianCityRate,
  type FillUp,
  type FleetAnalytics,
  type FuelVariantId,
  type LocalFuelPriceQuote,
  type Vehicle,
  type VehicleAnalytics,
} from "@octane/core";
import {
  createOctaneSupabaseClient,
  eraseCloudData,
  isSupabaseConfigured,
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
import {
  deviceLocationPort,
  fetchQuotesForAllVariants,
} from "@/services/location-fuel";
import {
  indiaAverageLocation,
  type DetectedLocation,
  type LocationPort,
} from "@/services/location-port";
import {
  buildSampleGarage,
  createUuid,
  eraseAll,
  getMetaValue,
  loadAllFillUps,
  loadAllVehicles,
  setMetaValue,
  upsertFillUp,
  upsertVehicle,
} from "@/services/storage";
import {
  ACTIVE_VEHICLE_META_KEY,
  type OctaneStorageAdapter,
} from "@/services/storage-shared";
import { deviceUpdater } from "@/services/updater";
import {
  canCheckForUpdate,
  UpdateDeclinedError,
  type UpdateStatus,
  type UpdaterPort,
} from "@/services/updater-port";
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
  tankCapacity?: number;
  accentColor: string;
}

export interface AddFillUpInput {
  vehicleId: string;
  fuelAmount: number;
  totalCost: number;
  odometer: number;
  fuelVariant: FuelVariantId;
  loggedAt?: string;
  stationName?: string;
  notes?: string;
}

export interface SyncAccountState {
  isConfigured: boolean;
  userId: string | null;
  userEmail: string | null;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  error: string | null;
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
  deleteVehicle: (vehicleId: string) => Promise<void>;
  addFillUp: (input: AddFillUpInput) => Promise<FillUp>;
  deleteFillUp: (fillUpId: string) => Promise<void>;
  loadSampleData: () => Promise<void>;
  /**
   * Erase Data: permanently removes every Vehicle and Fill-Up on this phone and
   * the active-vehicle choice, keeping the Benchmark City and the sign-in.
   * Signed in, it erases the cloud first and sets the Erase Point (ADR 0002);
   * if the cloud can't be reached it rejects with nothing erased anywhere.
   */
  eraseData: () => Promise<void>;
  /** Re-prices the Benchmark City; with no city picked by hand, re-detects it (prompting when asked to). */
  refreshLocalPrices: (interactiveLocationPrompt?: boolean) => Promise<void>;
  /** Picks the Benchmark City by hand and remembers it: it wins over detected location. */
  setBenchmarkCity: (city: string) => Promise<void>;
  /** Forgets the hand-picked Benchmark City and re-detects it, asking for location if needed. */
  clearBenchmarkCity: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<{ needsVerification: boolean }>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  updates: UpdatesState;
  /** Checks for a newer version and downloads it; reports the outcome in `updates.status`. */
  checkForUpdate: () => Promise<void>;
  /** Restarts into the ready update. Callers must not call it while a sheet is open. */
  applyUpdate: () => Promise<void>;
  /** Hides the Update ready pill for the rest of the session. */
  dismissUpdatePill: () => void;
}

const OctaneContext = createContext<OctaneContextValue | null>(null);

const LAST_SYNCED_META_KEY = "last_synced_at";
// The latest Erase Point this phone has handled, exactly as the server stamped it.
const HANDLED_ERASE_POINT_META_KEY = "handled_erase_point";
// The hand-picked Benchmark City; an empty value means none (detect instead).
const BENCHMARK_CITY_META_KEY = "benchmark_city";
// Set once the Location Primer has been answered, whatever the answer.
const LOCATION_PRIMER_META_KEY = "location_primer_answered";

const CLOUD_ERASE_FAILED_MESSAGE = "Couldn't reach the cloud. Nothing was erased.";

/** A saved city name, if it is still one of the benchmark cities. */
function knownBenchmarkCity(saved: string | null): string | null {
  return matchIndianCityRate(saved)?.city ?? null;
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
  getMetaValue,
  setMetaValue,
  eraseAll,
};

export interface OctaneStoreProviderProps {
  children: React.ReactNode;
  storage?: OctaneStorageAdapter;
  locationPort?: LocationPort;
  supabaseClient?: ReturnType<typeof createOctaneSupabaseClient>;
  supabaseConfigured?: boolean;
  syncRunner?: typeof syncWithSupabase;
  updater?: UpdaterPort;
}

export function OctaneStoreProvider({
  children,
  storage = defaultStorageAdapter,
  locationPort = deviceLocationPort,
  supabaseClient: supabaseClientOverride,
  supabaseConfigured,
  syncRunner = syncWithSupabase,
  updater = deviceUpdater,
}: OctaneStoreProviderProps) {
  const [isHydrated, setIsHydrated] = useState(false);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [fillUps, setFillUps] = useState<FillUp[]>([]);
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(null);
  const [location, setLocation] = useState<DetectedLocation>(() =>
    indiaAverageLocation("unasked")
  );
  const [localQuotes, setLocalQuotes] = useState<
    Partial<Record<FuelVariantId, LocalFuelPriceQuote>>
  >({});
  const [isRefreshingPrices, setIsRefreshingPrices] = useState(false);
  const [isLocationPrimerPending, setIsLocationPrimerPending] = useState(false);
  // Set by any answer, so a hydration still in flight can't raise the primer after it.
  const primerAnsweredRef = useRef(false);

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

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
        setLocation(loc);
        const unitMap = new Map(targetVehicles.map((v) => [v.id, v.volumeUnit]));
        const quotes = await fetchQuotesForAllVariants({
          location: loc,
          volumeUnit: focusedVehicle?.volumeUnit ?? "L",
          currency: focusedVehicle?.currency ?? "INR",
          selectedVariant: focusedVehicle?.defaultFuelVariant ?? "petrol_normal",
          fillUps: targetFillUps,
          volumeUnitResolver: (vid) => unitMap.get(vid) ?? "L",
        });
        if (!isLatest()) return;
        setLocalQuotes(quotes);
      } finally {
        if (isLatest()) setIsRefreshingPrices(false);
      }
    },
    [resolveBenchmarkCity]
  );

  // Initial local hydration (instant, zero auth required)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [
        loadedVehicles,
        loadedFills,
        savedActiveId,
        savedSynced,
        savedBenchmarkCity,
        savedPrimerAnswer,
        permissionStatus,
      ] = await Promise.all([
        storage.loadAllVehicles(),
        storage.loadAllFillUps(),
        storage.getMetaValue(ACTIVE_VEHICLE_META_KEY),
        storage.getMetaValue(LAST_SYNCED_META_KEY),
        storage.getMetaValue(BENCHMARK_CITY_META_KEY),
        storage.getMetaValue(LOCATION_PRIMER_META_KEY),
        locationPort.getPermissionStatus(),
      ]);

      if (!mounted) return;
      if (benchmarkCityRef.current === undefined) {
        benchmarkCityRef.current = knownBenchmarkCity(savedBenchmarkCity);
      }
      if (savedPrimerAnswer) primerAnsweredRef.current = true;
      setIsLocationPrimerPending(
        !primerAnsweredRef.current &&
          permissionStatus !== "granted" &&
          !benchmarkCityRef.current
      );
      setVehicles(loadedVehicles);
      setFillUps(loadedFills);

      const liveVehicles = loadedVehicles.filter((v) => !v.deletedAt);
      const chosen =
        liveVehicles.find((v) => v.id === savedActiveId) ?? liveVehicles[0] ?? null;
      setActiveVehicleId(chosen?.id ?? null);
      setLastSyncedAt(savedSynced);
      setIsHydrated(true);

      await refreshPricesInternal(false, loadedVehicles, loadedFills, chosen);
    })();

    return () => {
      mounted = false;
    };
  }, [locationPort, refreshPricesInternal, storage]);

  // Optional Supabase auth listener
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUserId(data.session?.user?.id ?? null);
      setUserEmail(data.session?.user?.email ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
      setUserEmail(session?.user?.email ?? null);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase]);

  // Latest-value refs for async callbacks; synced after commit, never during render.
  const vehiclesRef = useRef(vehicles);
  const fillUpsRef = useRef(fillUps);
  useLayoutEffect(() => {
    vehiclesRef.current = vehicles;
    fillUpsRef.current = fillUps;
  }, [vehicles, fillUps]);

  const refreshLocalPrices = useCallback(
    async (interactiveLocationPrompt = false) => {
      await refreshPricesInternal(
        interactiveLocationPrompt,
        vehiclesRef.current,
        fillUpsRef.current,
        activeVehicle
      );
    },
    [activeVehicle, refreshPricesInternal]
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
      const known = knownBenchmarkCity(city);
      if (!known) return;
      benchmarkCityRef.current = known;
      await Promise.all([
        storage.setMetaValue(BENCHMARK_CITY_META_KEY, known),
        markLocationPrimerAnswered(),
        refreshLocalPrices(false),
      ]);
    },
    [markLocationPrimerAnswered, refreshLocalPrices, storage]
  );

  const clearBenchmarkCity = useCallback(async () => {
    benchmarkCityRef.current = null;
    await Promise.all([
      storage.setMetaValue(BENCHMARK_CITY_META_KEY, ""),
      markLocationPrimerAnswered(),
      refreshLocalPrices(true),
    ]);
  }, [markLocationPrimerAnswered, refreshLocalPrices, storage]);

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
      await refreshLocalPrices(false);
    },
    [locationPort, markLocationPrimerAnswered, refreshLocalPrices]
  );

  const selectVehicle = useCallback(
    (vehicleId: string) => {
      setActiveVehicleId(vehicleId);
      void storage.setMetaValue(ACTIVE_VEHICLE_META_KEY, vehicleId);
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
        tankCapacity: input.tankCapacity,
        accentColor: input.accentColor,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await storage.upsertVehicle(vehicle);
      setVehicles((prev) => [...prev, vehicle]);
      setActiveVehicleId(vehicle.id);
      await storage.setMetaValue(ACTIVE_VEHICLE_META_KEY, vehicle.id);
      return vehicle;
    },
    [storage]
  );

  const deleteVehicle = useCallback(
    async (vehicleId: string) => {
      const target = vehiclesRef.current.find((v) => v.id === vehicleId);
      if (!target) return;
      const now = new Date().toISOString();
      const tombstoned: Vehicle = { ...target, deletedAt: now, updatedAt: now };
      await storage.upsertVehicle(tombstoned);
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
    [activeVehicleId, storage]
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
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await storage.upsertFillUp(fillUp);
      setFillUps((prev) => [fillUp, ...prev]);
      return fillUp;
    },
    [localQuotes, location, storage]
  );

  const deleteFillUp = useCallback(
    async (fillUpId: string) => {
      const target = fillUpsRef.current.find((f) => f.id === fillUpId);
      if (!target) return;
      const now = new Date().toISOString();
      const tombstoned: FillUp = { ...target, deletedAt: now, updatedAt: now };
      await storage.upsertFillUp(tombstoned);
      setFillUps((prev) =>
        prev.map((f) => (f.id === fillUpId ? tombstoned : f))
      );
    },
    [storage]
  );

  const loadSampleData = useCallback(async () => {
    const { vehicles: sampleVehicles, fillUps: sampleFills } =
      buildSampleGarage();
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

  const eraseData = useCallback(async () => {
    if (isSyncingRef.current) {
      throw new Error("Wait for Sync Now to finish, then try again.");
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
        await storage.eraseAll();
      } catch (err) {
        if (!erasePoint) throw err;
        // The cloud is already erased; trying again erases this phone too.
        const reason = err instanceof Error ? err.message : "Unknown error.";
        throw new Error(
          `Your cloud data was erased, but this phone's wasn't (${reason}). Try again.`
        );
      }
      setVehicles([]);
      setFillUps([]);
      setActiveVehicleId(null);
      // Recorded only once this phone is erased too, so a sync still finds an
      // Erase Point it hasn't handled. A failed save only means the next sync
      // handles it again, which is harmless on an empty phone.
      if (erasePoint) {
        await storage
          .setMetaValue(HANDLED_ERASE_POINT_META_KEY, erasePoint)
          .catch(() => {});
      }
    } finally {
      isErasingRef.current = false;
    }
    // Quotes may lean on the erased Fill-Ups; a failed re-price is no erase failure.
    await refreshPricesInternal(false, [], [], null).catch(() => {});
  }, [refreshPricesInternal, storage, supabase, userId]);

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
      const result = await syncRunner({
        client: supabase,
        userId,
        localVehicles: vehiclesRef.current,
        localFillUps: fillUpsRef.current,
        applyRemoteVehicles: async (remoteVehicles) => {
          for (const rv of remoteVehicles) await storage.upsertVehicle(rv);
          setVehicles(await storage.loadAllVehicles());
        },
        applyRemoteFillUps: async (remoteFills) => {
          for (const rf of remoteFills) await storage.upsertFillUp(rf);
          setFillUps(await storage.loadAllFillUps());
        },
      });
      setLastSyncedAt(result.syncedAt);
      await storage.setMetaValue(LAST_SYNCED_META_KEY, result.syncedAt);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Cloud sync failed.");
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [storage, supabase, syncRunner, userId]);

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

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUserId(null);
    setUserEmail(null);
  }, [supabase]);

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
    }),
    [supabaseConfigured, userId, userEmail, lastSyncedAt, isSyncing, syncError]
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
      isRefreshingPrices,
      syncState,
      isLocationPrimerPending,
      answerLocationPrimer,
      selectVehicle,
      addVehicle,
      deleteVehicle,
      addFillUp,
      deleteFillUp,
      loadSampleData,
      eraseData,
      refreshLocalPrices,
      setBenchmarkCity,
      clearBenchmarkCity,
      signInWithEmail,
      signUpWithEmail,
      signOut,
      syncNow,
      updates,
      checkForUpdate,
      applyUpdate,
      dismissUpdatePill,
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
      isRefreshingPrices,
      syncState,
      isLocationPrimerPending,
      answerLocationPrimer,
      selectVehicle,
      addVehicle,
      deleteVehicle,
      addFillUp,
      deleteFillUp,
      loadSampleData,
      eraseData,
      refreshLocalPrices,
      setBenchmarkCity,
      clearBenchmarkCity,
      signInWithEmail,
      signUpWithEmail,
      signOut,
      syncNow,
      updates,
      checkForUpdate,
      applyUpdate,
      dismissUpdatePill,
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
