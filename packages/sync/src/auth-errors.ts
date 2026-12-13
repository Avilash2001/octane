/** Auth error codes meaning the Sync Profile or this phone's session no longer exists. */
const PROFILE_GONE_CODES = new Set([
  "user_not_found",
  "session_not_found",
  "refresh_token_not_found",
  "session_expired",
  "bad_jwt",
]);

/**
 * True when an auth error says the Sync Profile was deleted or this phone's
 * session was revoked: the auth server no longer knows the user or the
 * session, rejects the token, or the client has no session left. False when
 * the cloud just can't be reached, and for anything that isn't an auth answer
 * about who the caller is.
 */
export function isSyncProfileGoneError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { name, status, code } = error as {
    name?: unknown;
    status?: unknown;
    code?: unknown;
  };
  if (name === "AuthSessionMissingError") return true;
  if (typeof code === "string" && PROFILE_GONE_CODES.has(code)) return true;
  // Only the auth server's own answers: a retryable fetch error carries 0 or 5xx.
  return name === "AuthApiError" && (status === 401 || status === 403);
}

/** True when signing in failed because the email and password don't match. */
export function isWrongPasswordError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { name, status, code, message } = error as {
    name?: unknown;
    status?: unknown;
    code?: unknown;
    message?: unknown;
  };
  if (code === "invalid_credentials") return true;
  return (
    name === "AuthApiError" &&
    status === 400 &&
    typeof message === "string" &&
    /invalid login credentials/i.test(message)
  );
}
