import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  computeFleetAnalytics,
  computeVehicleAnalytics,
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
  detectDeviceLocation,
  fetchQuotesForAllVariants,
  type DetectedLocation,
} from "@/services/location-fuel";
import {
  buildSampleGarage,
  createUuid,
  getMetaValue,
  loadAllFillUps,
  loadAllVehicles,
  setMetaValue,
  upsertFillUp,
  upsertVehicle,
} from "@/services/storage";
import type { OctaneStorageAdapter } from "@/services/storage-shared";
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
  selectVehicle: (vehicleId: string) => void;
  addVehicle: (input: AddVehicleInput) => Promise<Vehicle>;
  deleteVehicle: (vehicleId: string) => Promise<void>;
  addFillUp: (input: AddFillUpInput) => Promise<FillUp>;
  deleteFillUp: (fillUpId: string) => Promise<void>;
  loadSampleData: () => Promise<void>;
  refreshLocalPrices: (interactiveLocationPrompt?: boolean) => Promise<void>;
  selectIndianCity: (city: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<{ needsVerification: boolean }>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const OctaneContext = createContext<OctaneContextValue | null>(null);

const ACTIVE_VEHICLE_META_KEY = "active_vehicle_id";
const LAST_SYNCED_META_KEY = "last_synced_at";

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
};

export interface OctaneStoreProviderProps {
  children: React.ReactNode;
  storage?: OctaneStorageAdapter;
  detectLocation?: (interactivePrompt: boolean) => Promise<DetectedLocation>;
  supabaseClient?: ReturnType<typeof createOctaneSupabaseClient>;
  supabaseConfigured?: boolean;
  syncRunner?: typeof syncWithSupabase;
}

export function OctaneStoreProvider({
  children,
  storage = defaultStorageAdapter,
  detectLocation = detectDeviceLocation,
  supabaseClient: supabaseClientOverride,
  supabaseConfigured,
  syncRunner = syncWithSupabase,
}: OctaneStoreProviderProps) {
  const [isHydrated, setIsHydrated] = useState(false);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [fillUps, setFillUps] = useState<FillUp[]>([]);
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(null);
  const [location, setLocation] = useState<DetectedLocation>({
    countryCode: "IN",
    regionLabel: "Bengaluru, IN",
    permissionStatus: "unasked",
  });
  const [localQuotes, setLocalQuotes] = useState<
    Partial<Record<FuelVariantId, LocalFuelPriceQuote>>
  >({});
  const [isRefreshingPrices, setIsRefreshingPrices] = useState(false);

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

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

  const refreshPricesInternal = useCallback(
    async (
      interactivePrompt: boolean,
      targetVehicles: Vehicle[],
      targetFillUps: FillUp[],
      focusedVehicle: Vehicle | null
    ) => {
      setIsRefreshingPrices(true);
      try {
        const loc = await detectLocation(interactivePrompt);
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
        setLocalQuotes(quotes);
      } finally {
        setIsRefreshingPrices(false);
      }
    },
    [detectLocation]
  );

  // Initial local hydration (instant, zero auth required)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [loadedVehicles, loadedFills, savedActiveId, savedSynced] =
        await Promise.all([
          storage.loadAllVehicles(),
          storage.loadAllFillUps(),
          storage.getMetaValue(ACTIVE_VEHICLE_META_KEY),
          storage.getMetaValue(LAST_SYNCED_META_KEY),
        ]);

      if (!mounted) return;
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
  }, [refreshPricesInternal, storage]);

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

  const selectIndianCity = useCallback(
    async (city: string) => {
      const nextLoc: DetectedLocation = {
        countryCode: "IN",
        regionLabel: `${city}, IN`,
        permissionStatus: location.permissionStatus,
      };
      setLocation(nextLoc);
      setIsRefreshingPrices(true);
      try {
        const unitMap = new Map(
          vehiclesRef.current.map((v) => [v.id, v.volumeUnit])
        );
        const quotes = await fetchQuotesForAllVariants({
          location: nextLoc,
          volumeUnit: activeVehicle?.volumeUnit ?? "L",
          currency: activeVehicle?.currency ?? "INR",
          selectedVariant:
            activeVehicle?.defaultFuelVariant ?? "petrol_normal",
          fillUps: fillUpsRef.current,
          volumeUnitResolver: (vid) => unitMap.get(vid) ?? "L",
        });
        setLocalQuotes(quotes);
      } finally {
        setIsRefreshingPrices(false);
      }
    },
    [activeVehicle, location.permissionStatus]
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

  const syncNow = useCallback(async () => {
    if (!supabase || !userId) {
      setSyncError("Sign in to sync across devices.");
      return;
    }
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
      selectVehicle,
      addVehicle,
      deleteVehicle,
      addFillUp,
      deleteFillUp,
      loadSampleData,
      refreshLocalPrices,
      selectIndianCity,
      signInWithEmail,
      signUpWithEmail,
      signOut,
      syncNow,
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
      selectVehicle,
      addVehicle,
      deleteVehicle,
      addFillUp,
      deleteFillUp,
      loadSampleData,
      refreshLocalPrices,
      selectIndianCity,
      signInWithEmail,
      signUpWithEmail,
      signOut,
      syncNow,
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
