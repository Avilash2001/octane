// delete-account: Account Deletion for Octane's Sync Profile.
//
// Called by the app right after it re-authenticates the user with their
// password. It verifies the caller's JWT, deletes the auth user with the
// service-role key (which only ever lives here, never in the app), and
// sweeps the caller's rows from every table that holds them.
//
// All or nothing: the auth user is deleted first, in one statement that
// cascades to `vehicles`, `fill_ups` and `erase_points` (the Erase Point
// migration's table; all reference `auth.users` with `on delete cascade`) and
// removes every session and refresh token of the user, which ends their
// sessions everywhere. If that
// fails, nothing has been deleted. The explicit sweep afterwards states what
// is removed and catches any row a missing cascade would leave behind.
//
// Responses: 200 `{ ok: true }`, or `{ ok: false, error }` where `error` is
// "method_not_allowed" (405), "unauthorized" (401), "server_misconfigured"
// (500) or "delete_failed" (500).
//
// Runs on Supabase Edge Functions (Deno). Deploy steps: see README.md.

import { createClient } from "jsr:@supabase/supabase-js@2";

/** The tables holding a Sync Profile's rows, swept after the user is deleted. */
const USER_TABLES = ["fill_ups", "vehicles", "erase_points"] as const;

/** Postgres / PostgREST codes for a table that isn't there (yet). */
const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205"]);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type DeleteAccountError =
  | "method_not_allowed"
  | "unauthorized"
  | "server_misconfigured"
  | "delete_failed";

function reply(status: number, body: { ok: true } | { ok: false; error: DeleteAccountError }) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return reply(405, { ok: false, error: "method_not_allowed" });

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return reply(401, { ok: false, error: "unauthorized" });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) {
    console.error("delete-account: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set");
    return reply(500, { ok: false, error: "server_misconfigured" });
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  // Verifies the JWT with the auth server: a forged or expired token, a
  // revoked session, or a user already deleted are all refused here.
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const userId = userData?.user?.id;
  if (userError || !userId) return reply(401, { ok: false, error: "unauthorized" });

  // Hard delete (not soft): the user, their sessions and refresh tokens, and,
  // by cascade, every row of theirs, in one transaction.
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId, false);
  if (deleteError) {
    console.error("delete-account: deleteUser failed", deleteError.message);
    return reply(500, { ok: false, error: "delete_failed" });
  }

  // The Sync Profile is gone, so the caller must sign out whatever happens
  // here: a sweep that fails is logged, not reported as a failed deletion.
  for (const table of USER_TABLES) {
    const { error } = await admin.from(table).delete().eq("user_id", userId);
    if (error && !MISSING_TABLE_CODES.has(error.code)) {
      console.error(`delete-account: sweeping ${table} failed`, error.message);
    }
  }

  return reply(200, { ok: true });
});
