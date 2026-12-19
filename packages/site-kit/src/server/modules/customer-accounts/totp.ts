/** One-time codes of an authenticator app (RFC 6238: HMAC-SHA1, 30 seconds, 6 digits), with nothing but node:crypto. */
import { createHmac, randomBytes } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const STEP_MS = 30_000;

export function base32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return bits ? out + ALPHABET[(value << (5 - bits)) & 31] : out;
}

function unbase32(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of text) {
    value = (value << 5) | ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const newSecret = () => base32(randomBytes(20));

export function codeFor(secret: string, step: number, digits = 6): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", unbase32(secret)).update(counter).digest();
  const at = mac[mac.length - 1]! & 15;
  const number = ((mac[at]! & 127) << 24) | (mac[at + 1]! << 16) | (mac[at + 2]! << 8) | mac[at + 3]!;
  return String(number % 10 ** digits).padStart(digits, "0");
}

/** The step that the code belongs to (one step either side is accepted for a slow clock), or null. A step that was used before is refused. */
export function matchStep(secret: string, input: string, now: number, lastUsed: number): number | null {
  const code = input.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / STEP_MS);
  for (const step of [current, current - 1, current + 1]) if (step > lastUsed && codeFor(secret, step) === code) return step;
  return null;
}

/** Ten characters in two groups, easy to copy from paper. */
export const newRecoveryCode = () => `${base32(randomBytes(4)).slice(0, 5)}-${base32(randomBytes(4)).slice(0, 5)}`;
export const cleanRecoveryCode = (text: string) => text.toUpperCase().replace(/[^A-Z2-7]/g, "");
