/** The one-time codes of an authenticator app, checked against the published test values of RFC 6238. */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { base32, cleanRecoveryCode, codeFor, matchStep, newRecoveryCode, newSecret } from "./totp";

// The RFC's shared secret "12345678901234567890"
const RFC = base32(Buffer.from("12345678901234567890"));

describe("authenticator codes", () => {
  test("agree with the published values of RFC 6238", () => {
    assert.equal(codeFor(RFC, Math.floor(59 / 30), 8), "94287082");
    assert.equal(codeFor(RFC, Math.floor(1111111109 / 30), 8), "07081804");
    assert.equal(codeFor(RFC, Math.floor(20000000000 / 30), 8), "65353130");
  });

  test("a code is accepted one step early or late, never twice, and never when wrong", () => {
    const secret = newSecret();
    assert.match(secret, /^[A-Z2-7]{32}$/);
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30_000);
    assert.equal(matchStep(secret, codeFor(secret, step), now, 0), step);
    assert.equal(matchStep(secret, ` ${codeFor(secret, step - 1).slice(0, 3)} ${codeFor(secret, step - 1).slice(3)} `, now, 0), step - 1);
    assert.equal(matchStep(secret, codeFor(secret, step + 1), now, 0), step + 1);
    assert.equal(matchStep(secret, codeFor(secret, step - 2), now, 0), null, "too old");
    assert.equal(matchStep(secret, codeFor(secret, step), now, step), null, "the same step is not used twice");
    assert.equal(matchStep(secret, "12345", now, 0), null);
    assert.equal(matchStep(secret, "abcdef", now, 0), null);
  });

  test("recovery codes are easy to copy and forgive spaces, dashes and case", () => {
    const code = newRecoveryCode();
    assert.match(code, /^[A-Z2-7]{5}-[A-Z2-7]{5}$/);
    assert.equal(cleanRecoveryCode(` ${code.toLowerCase().replace("-", " - ")} `), cleanRecoveryCode(code));
  });
});
