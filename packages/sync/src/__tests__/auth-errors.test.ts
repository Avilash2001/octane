import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isRetryableFetchError,
  isSyncProfileGoneError,
  isWrongPasswordError,
} from "../auth-errors.ts";

describe("isSyncProfileGoneError", () => {
  it("is true when the auth server no longer knows the user or the session", () => {
    assert.equal(
      isSyncProfileGoneError({ name: "AuthApiError", status: 403, code: "user_not_found" }),
      true
    );
    assert.equal(
      isSyncProfileGoneError({ name: "AuthApiError", status: 403, code: "session_not_found" }),
      true
    );
    assert.equal(
      isSyncProfileGoneError({
        name: "AuthApiError",
        status: 400,
        code: "refresh_token_not_found",
      }),
      true
    );
  });

  it("is true for a rejected token or a session that is no longer there", () => {
    assert.equal(isSyncProfileGoneError({ name: "AuthApiError", status: 401 }), true);
    assert.equal(
      isSyncProfileGoneError({ name: "AuthSessionMissingError", status: 400 }),
      true
    );
  });

  it("is false when the cloud just can't be reached", () => {
    assert.equal(
      isSyncProfileGoneError({ name: "AuthRetryableFetchError", status: 0 }),
      false
    );
    assert.equal(
      isSyncProfileGoneError({ name: "AuthRetryableFetchError", status: 503 }),
      false
    );
    assert.equal(isSyncProfileGoneError(new TypeError("Network request failed")), false);
  });

  it("is false for a wrong password or another client error", () => {
    assert.equal(
      isSyncProfileGoneError({ name: "AuthApiError", status: 400, code: "invalid_credentials" }),
      false
    );
    assert.equal(isSyncProfileGoneError({ code: "23503", message: "fk violation" }), false);
  });

  it("is false for nothing at all", () => {
    assert.equal(isSyncProfileGoneError(null), false);
    assert.equal(isSyncProfileGoneError(undefined), false);
    assert.equal(isSyncProfileGoneError("oops"), false);
  });
});

describe("isWrongPasswordError", () => {
  it("is true when the auth server refuses the email and password", () => {
    assert.equal(
      isWrongPasswordError({ name: "AuthApiError", status: 400, code: "invalid_credentials" }),
      true
    );
    // Older auth servers answer without a code.
    assert.equal(
      isWrongPasswordError({
        name: "AuthApiError",
        status: 400,
        message: "Invalid login credentials",
      }),
      true
    );
  });

  it("is false when the cloud can't be reached or something else went wrong", () => {
    assert.equal(isWrongPasswordError({ name: "AuthRetryableFetchError", status: 0 }), false);
    assert.equal(
      isWrongPasswordError({ name: "AuthApiError", status: 429, code: "over_request_rate_limit" }),
      false
    );
    assert.equal(isWrongPasswordError(null), false);
  });
});

describe("isRetryableFetchError", () => {
  it("is true when the auth server couldn't be reached", () => {
    assert.equal(isRetryableFetchError({ name: "AuthRetryableFetchError", status: 0 }), true);
    assert.equal(isRetryableFetchError(new TypeError("Network request failed")), true);
  });

  it("is false for an answer from the auth server", () => {
    assert.equal(
      isRetryableFetchError({ name: "AuthApiError", status: 429, code: "over_request_rate_limit" }),
      false
    );
    assert.equal(isRetryableFetchError(null), false);
  });
});
