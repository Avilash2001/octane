/** Auth error codes meaning the Sync Profile or this phone's session no longer exists. */
const PROFILE_GONE_CODES = new Set([
  "user_not_found",
  "session_not_found",
  "refresh_token_not_found",
  "session_expired",
  "bad_jwt",
]);

/** The fields supabase-js auth errors carry, read off anything thrown or returned. */
interface AuthErrorShape {
  name?: unknown;
  status?: unknown;
  code?: unknown;
  message?: unknown;
}

function asAuthError(error: unknown): AuthErrorShape | null {
  return error && typeof error === "object" ? (error as AuthErrorShape) : null;
}

/**
 * True when an auth error says the Sync Profile was deleted or this phone's
 * session was revoked: the auth server no longer knows the user or the
 * session, rejects the token, or the client has no session left. False when
 * the cloud just can't be reached, and for anything that isn't an auth answer
 * about who the caller is.
 */
export function isSyncProfileGoneError(error: unknown): boolean {
  const err = asAuthError(error);
  if (!err) return false;
  if (err.name === "AuthSessionMissingError") return true;
  if (typeof err.code === "string" && PROFILE_GONE_CODES.has(err.code)) return true;
  // Only the auth server's own answers: a retryable fetch error carries 0 or 5xx.
  return err.name === "AuthApiError" && (err.status === 401 || err.status === 403);
}

/** True when signing in failed because the email and password don't match. */
export function isWrongPasswordError(error: unknown): boolean {
  const err = asAuthError(error);
  if (!err) return false;
  if (err.code === "invalid_credentials") return true;
  return (
    err.name === "AuthApiError" &&
    err.status === 400 &&
    typeof err.message === "string" &&
    /invalid login credentials/i.test(err.message)
  );
}

/** True when the auth server couldn't be reached (offline, or a 5xx/timeout). */
export function isRetryableFetchError(error: unknown): boolean {
  const err = asAuthError(error);
  if (!err) return false;
  if (err.name === "AuthRetryableFetchError") return true;
  // A fetch that never got an answer, e.g. "Network request failed".
  return err.name === "TypeError";
}
