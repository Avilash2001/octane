import { useCallback, useRef, useState } from "react";
import { dashboardLayoutMetaKey, type OctaneStorageAdapter } from "@/services/storage-shared";
import {
  parseDashboardLayout,
  serializeDashboardLayout,
  type DashboardLayout,
} from "@/scan/dashboard-layout";

/**
 * Each Vehicle's Dashboard Layout, kept in device-only `scan:` meta keys: it
 * never syncs, Erase Data clears it, signing out doesn't.
 */
export function useDashboardLayoutStore(storage: OctaneStorageAdapter) {
  const [dashboardLayouts, setDashboardLayouts] = useState<Record<string, DashboardLayout>>({});
  // Writes land in the order they were asked for, so a late save can't
  // bring back a layout that has since been reset.
  const writesRef = useRef<Promise<void>>(Promise.resolve());

  const write = useCallback(
    (vehicleId: string, value: string) => {
      const next = writesRef.current
        .then(() => storage.setMetaValue(dashboardLayoutMetaKey(vehicleId), value))
        // A lost layout costs only a little speed on the next Scan.
        .catch(() => {});
      writesRef.current = next;
      return next;
    },
    [storage]
  );

  /** Reads the stored layouts of these Vehicles, at launch. */
  const loadDashboardLayouts = useCallback(
    async (vehicleIds: readonly string[]) => {
      const stored = await Promise.all(
        vehicleIds.map(async (id) => {
          const raw = await storage.getMetaValue(dashboardLayoutMetaKey(id)).catch(() => null);
          return [id, parseDashboardLayout(raw)] as const;
        })
      );
      const layouts: Record<string, DashboardLayout> = {};
      for (const [id, layout] of stored) if (layout) layouts[id] = layout;
      return layouts;
    },
    [storage]
  );

  const hydrateDashboardLayouts = useCallback((layouts: Record<string, DashboardLayout>) => {
    setDashboardLayouts((current) => ({ ...layouts, ...current }));
  }, []);

  /** Saves what a Scan sealed unchanged taught this Vehicle's layout. */
  const saveDashboardLayout = useCallback(
    async (vehicleId: string, layout: DashboardLayout) => {
      setDashboardLayouts((current) => ({ ...current, [vehicleId]: layout }));
      await write(vehicleId, serializeDashboardLayout(layout));
    },
    [write]
  );

  /** A gauge edit or the Vehicle's deletion: its layout is forgotten. */
  const forgetDashboardLayout = useCallback(
    async (vehicleId: string) => {
      setDashboardLayouts((current) => {
        const { [vehicleId]: _forgotten, ...rest } = current;
        return rest;
      });
      await write(vehicleId, "");
    },
    [write]
  );

  /** Erase Data removed every stored layout with Scan's device-only state. */
  const forgetDashboardLayoutsAfterErase = useCallback(() => {
    setDashboardLayouts({});
  }, []);

  return {
    dashboardLayouts,
    loadDashboardLayouts,
    hydrateDashboardLayouts,
    saveDashboardLayout,
    forgetDashboardLayout,
    forgetDashboardLayoutsAfterErase,
  };
}
