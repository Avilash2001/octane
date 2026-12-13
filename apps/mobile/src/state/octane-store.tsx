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
  isSupabaseConfigured,
  isSyncProfileGoneError,
  isWrongPasswordError,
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
   * Local only for now, signed in or not.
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
  /**
   * Account Deletion: re-authenticates with the password, has the
   * `delete-account` Edge Function delete the Sync Profile and its cloud data,
   * then signs out and, if asked, erases this phone's data. Throws with a
   * message for the user when nothing was deleted (wrong password, offline,
   * the function failed).
   */
  deleteAccount: (password: string, options: DeleteAccountOptions) => Promise<void>;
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
}

const OctaneContext = createContext<OctaneContextValue | null>(null);

const LAST_SYNCED_META_KEY = "last_synced_at";
// The hand-picked Benchmark City; an empty value means none (detect instead).
const BENCHMARK_CITY_META_KEY = "benchmark_city";
// Set once the Location Primer has been answered, whatever the answer.
const LOCATION_PRIMER_META_KEY = "location_primer_answered";

const DELETED_ELSEWHERE_NOTICE = "Your Sync Profile was deleted from another device.";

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
    const applySession = (user: { id: string; email?: string } | null | undefined) => {
      userIdRef.current = user?.id ?? null;
      setUserId(user?.id ?? null);
      setUserEmail(user?.email ?? null);
    };
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      applySession(data.session?.user);
    });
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

  // A sync in flight would write the cloud rows back after an erase.
  const isSyncingRef = useRef(false);

  /** Erase Data's local part: every Vehicle and Fill-Up on this phone. */
  const eraseLocalData = useCallback(async () => {
    await storage.eraseAll();
    setVehicles([]);
    setFillUps([]);
    setActiveVehicleId(null);
    // Quotes may lean on the erased Fill-Ups; a failed re-price is no erase failure.
    await refreshPricesInternal(false, [], [], null).catch(() => {});
  }, [refreshPricesInternal, storage]);

  const eraseData = useCallback(async () => {
    if (isSyncingRef.current) {
      throw new Error("Wait for Sync Now to finish, then try again.");
    }
    await eraseLocalData();
  }, [eraseLocalData]);

  /**
   * Signs this phone out only (other phones keep their sessions) and keeps
   * local data. Never throws: the session is dropped locally even when the
   * server can't be told.
   */
  const signOutLocally = useCallback(async () => {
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
  }, [supabase]);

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
      // A sync refused because the Sync Profile is gone signs out and keeps local data.
      if (await isSyncProfileGone(err)) {
        await signOutLocally();
        setSyncNotice(DELETED_ELSEWHERE_NOTICE);
      } else {
        setSyncError(err instanceof Error ? err.message : "Cloud sync failed.");
      }
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [isSyncProfileGone, signOutLocally, storage, supabase, syncRunner, userId]);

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

  // This phone only: a global sign-out would end the user's other phones'
  // sessions, which they'd report as a Sync Profile deleted elsewhere.
  const signOut = signOutLocally;

  const deleteAccount = useCallback(
    async (password: string, { alsoEraseLocal }: DeleteAccountOptions) => {
      if (!supabase || !userId || !userEmail) {
        throw new Error("Sign in to delete your Sync Profile.");
      }
      if (isSyncingRef.current) {
        throw new Error("Wait for Sync Now to finish, then try again.");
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
      if (reauthError) {
        throw new Error(
          isWrongPasswordError(reauthError)
            ? "That password isn't right. Nothing was deleted."
            : "Couldn't reach the cloud. Nothing was deleted."
        );
      }

      // 2. The Edge Function deletes the Sync Profile and its cloud data, or nothing.
      let deleted = false;
      try {
        const { data, error } = await supabase.functions.invoke<{ ok?: boolean }>(
          "delete-account",
          { method: "POST" }
        );
        deleted = !error && data?.ok === true;
      } catch {
        deleted = false;
      }
      if (!deleted) {
        throw new Error("Couldn't delete your Sync Profile. Nothing was deleted. Try again.");
      }

      // 3. The Sync Profile is gone: sign out, then erase this phone if asked.
      await signOutLocally();
      if (alsoEraseLocal) {
        try {
          await eraseLocalData();
        } catch {
          throw new Error(
            "Your Sync Profile was deleted, but this phone's data couldn't be erased. Use Erase Data to try again."
          );
        }
      }
    },
    [eraseLocalData, signOutLocally, supabase, userEmail, userId]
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
      } catch {
        // The launch check fails quietly; a check the user asked for says so.
        moveTo(quiet ? { phase: "idle" } : { phase: "error" });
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
      // The restart didn't happen: the update stays ready, and still loads on
      // the next cold launch.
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
      deleteAccount,
      dismissSyncNotice,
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
      deleteAccount,
      dismissSyncNotice,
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
