/** Password hashing, random tokens and database-backed rate limits. */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Database } from "./db";

/** Line breaks and tabs are fine; other control characters are not text a person typed. */
export const noControls = (value: string) => Array.from(value, (c) => c.charCodeAt(0)).every((c) => c === 9 || c === 10 || (c >= 32 && c !== 127));

/** One of the scrypt parameter sets recommended by OWASP (32 MiB per attempt). */
const SCRYPT = { N: 2 ** 15, r: 8, p: 3 };
const KEY_BYTES = 64;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 200;

let running = 0;
const waiting: (() => void)[] = [];

/** At most two hashes at a time, so that a burst of sign-in attempts cannot exhaust memory. */
async function limited<T>(work: () => Promise<T>): Promise<T> {
  if (running >= 2) await new Promise<void>((next) => waiting.push(next));
  else running++;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

function derive(password: string, salt: Buffer, options: { N: number; r: number; p: number }): Promise<Buffer> {
  return limited(
    () =>
      new Promise((done, fail) => {
        scrypt(password.normalize("NFKC"), salt, KEY_BYTES, { ...options, maxmem: 256 * 1024 * 1024 }, (error, key) => (error ? fail(error) : done(key)));
      }),
  );
}

export async function hashPassword(password: string): Promise<string> {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) throw new Error(`The password must have ${PASSWORD_MIN} to ${PASSWORD_MAX} characters`);
  const salt = randomBytes(16);
  const key = await derive(password, salt, SCRYPT);
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, N, r, p, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !key || password.length > PASSWORD_MAX) return false;
  const options = { N: Number(N), r: Number(r), p: Number(p) };
  if (!(options.N <= 2 ** 20 && options.r <= 32 && options.p <= 16)) return false;
  const actual = await derive(password, Buffer.from(salt, "base64url"), options);
  const expected = Buffer.from(key, "base64url");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const newToken = () => randomBytes(32).toString("base64url");

export const digest = (value: string) => createHash("sha256").update(value).digest("base64url");

export function sameToken(a: string, b: string): boolean {
  if (!a || !b) return false;
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

/** Count one attempt in a fixed time window. Survives restarts because it lives in the database. */
export async function hit(db: Database, bucket: string, limit: number, windowMs: number, now: number): Promise<{ allowed: boolean; retryAfter: number }> {
  const expired = now - windowMs;
  const row = await db.get<{ hits: number; window_start: number }>(
    `INSERT INTO rate_limits (bucket, window_start, hits) VALUES (?, ?, 1)
     ON CONFLICT (bucket) DO UPDATE SET
       hits = CASE WHEN rate_limits.window_start <= ? THEN 1 ELSE rate_limits.hits + 1 END,
       window_start = CASE WHEN rate_limits.window_start <= ? THEN excluded.window_start ELSE rate_limits.window_start END
     RETURNING hits, window_start`,
    bucket,
    now,
    expired,
    expired,
  );
  const hits = row?.hits ?? limit + 1;
  return { allowed: hits <= limit, retryAfter: Math.max(1, Math.ceil(((row?.window_start ?? now) + windowMs - now) / 1000)) };
}

export async function resetLimit(db: Database, bucket: string): Promise<void> {
  await db.run("DELETE FROM rate_limits WHERE bucket = ?", bucket);
}
