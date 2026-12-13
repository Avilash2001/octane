import type { SupabaseClient } from "@supabase/supabase-js";

/** The part of a Supabase client Erase Data needs: one RPC call. */
export type EraseDataClient = Pick<SupabaseClient, "rpc">;

/**
 * Erase Data, cloud side (ADR 0002): one `erase_data` RPC, run as the signed-in
 * user, hard-deletes their cloud Vehicles and Fill-Ups and sets their Erase
 * Point to the server's clock, all or nothing.
 *
 * Resolves with the new Erase Point exactly as the server stamped it. Rejects
 * when the call fails for any reason (offline, signed out, server error); the
 * cloud is then unchanged.
 */
export async function eraseCloudData(
  client: EraseDataClient
): Promise<{ erasePoint: string }> {
  const { data, error } = await client.rpc("erase_data");
  if (error) throw error;
  if (typeof data !== "string" || !data) {
    throw new Error("The cloud didn't confirm the erase.");
  }
  return { erasePoint: data };
}
