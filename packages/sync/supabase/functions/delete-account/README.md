# `delete-account` Edge Function

**Account Deletion** for Octane: permanently removes the caller's **Sync Profile** and all of its cloud data. The app calls it from Settings → Delete Account, right after re-authenticating the user with their password.

What it does, in order:

1. Verifies the caller's JWT with the auth server (`auth.getUser(token)`), so a forged or expired token, a revoked session or an already-deleted user is refused with `401`.
2. Hard-deletes the auth user with `auth.admin.deleteUser`. In one transaction this removes the user's sessions and refresh tokens (ending every session on every phone) and, by `on delete cascade`, their `vehicles`, `fill_ups` and Erase Point (`erase_points`, from the Erase Point migration) rows. If it fails, nothing is deleted and the function returns `500 delete_failed`.
3. Sweeps `fill_ups`, `vehicles` and `erase_points` for the user id, so what is removed is explicit. A table that doesn't exist yet is skipped; any other sweep error is logged, and the call still succeeds because the Sync Profile is already gone.

Responses are JSON: `200 { "ok": true }`, or `{ "ok": false, "error": "method_not_allowed" | "unauthorized" | "server_misconfigured" | "delete_failed" }`.

## Secrets

The function reads only the variables Supabase injects into every hosted Edge Function:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Project API URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin access for `auth.admin.deleteUser` and the sweep |

Nothing needs to be set by hand with `supabase secrets set`. The service-role key exists only inside the function: never put it in the app, `apps/mobile/.env` or EAS environment variables.

## Deploy

Deploy it to the live project before a build with Delete Account reaches testers. From `packages/sync` (the folder holding `supabase/functions`), with the Supabase CLI logged in to an account that owns the project:

```sh
supabase functions deploy delete-account --project-ref vytirfithszetpbdkuhx
```

Keep JWT verification on (the default; don't pass `--no-verify-jwt`): the gateway rejects calls without a valid user token before the function runs.

## Check by hand

There is no Deno test setup in the repo, so check it against the live project after deploying:

1. Create a throwaway Sync Profile in the app, add a Vehicle and a Fill-Up, and Sync Now.
2. Settings → Delete Account with the password. The app signs out.
3. In the dashboard, confirm the user is gone from Authentication → Users, and that `vehicles`, `fill_ups` and `erase_points` hold no rows for its id.
4. Calling the function with no `Authorization` header, or with the deleted user's old token, returns `401`.
