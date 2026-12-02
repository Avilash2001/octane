import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface StorageLike {
  getItem: (key: string) => Promise<string | null> | string | null;
  setItem: (key: string, value: string) => Promise<void> | void;
  removeItem: (key: string) => Promise<void> | void;
}

export interface SupabaseConfig {
  url?: string;
  anonKey?: string;
}

export function isSupabaseConfigured(config: SupabaseConfig): boolean {
  return Boolean(config.url?.trim() && config.anonKey?.trim());
}

export function createOctaneSupabaseClient(
  config: SupabaseConfig,
  storage?: StorageLike
): SupabaseClient | null {
  if (!isSupabaseConfigured(config)) return null;
  return createClient(config.url!.trim(), config.anonKey!.trim(), {
    auth: {
      storage,
      autoRefreshToken: true,
      persistSession: Boolean(storage),
      detectSessionInUrl: false,
    },
  });
}
