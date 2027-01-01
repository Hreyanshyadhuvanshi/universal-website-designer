/**
 * Locks files that hold customers' data. Locking needs no password, because it uses the public half of a key
 * pair; opening needs the password of the other half. That half travels, locked, inside every file, so a file
 * and its password are enough on any computer.
 */
import { createCipheriv, createDecipheriv, createPrivateKey, generateKeyPairSync, privateDecrypt, publicEncrypt, randomBytes, scryptSync } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { backupsDir, readJson, writeJson } from "./paths";

export interface LockKey {
  publicKey: string;
  /** The private half, locked with the password. */
  salt: string;
  locked: string;
}

const MAGIC = "UWE-LOCKED-1";
const PASSWORD_MIN = 12;

const seal = (key: Buffer, data: Uint8Array) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
};
/** Throws when the key is wrong or a single bit was changed. */
const unseal = (key: Buffer, data: Buffer) => {
  const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12), { authTagLength: 16 });
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]);
};
/** Slow on purpose (128 MiB for each try): whoever has the file can try passwords for years. */
const fromPassword = (password: string, salt: Buffer) => scryptSync(password.normalize("NFKC"), salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });

export function makeLockKey(password: string): LockKey {
  if (password.length < PASSWORD_MIN) throw new Error(`The password must have at least ${PASSWORD_MIN} characters`);
  const pair = generateKeyPairSync("rsa", { modulusLength: 3072, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "der" } });
  const salt = randomBytes(16);
  return { publicKey: pair.publicKey, salt: salt.toString("base64"), locked: seal(fromPassword(password, salt), pair.privateKey).toString("base64") };
}

const keyFile = () => join(backupsDir(), "lock.json");

/** From now on copies are locked with this password; copies made before still need the one they were made with. */
export const setBackupPassword = (password: string) => writeJson(keyFile(), makeLockKey(password));
export const savedLockKey = () => (existsSync(keyFile()) ? readJson<LockKey>(keyFile()) : undefined);

/** One line of text (what is needed to open it), then the locked data. */
export function lock(data: Uint8Array, { publicKey, salt, locked }: LockKey): Buffer {
  const key = randomBytes(32);
  const wrapped = publicEncrypt({ key: publicKey, oaepHash: "sha256" }, key).toString("base64");
  return Buffer.concat([Buffer.from(`${MAGIC} ${salt} ${locked} ${wrapped}\n`), seal(key, data)]);
}

export function unlock(file: Buffer, password: string): Buffer {
  const end = file.indexOf("\n");
  const [magic, salt, locked, wrapped] = file.subarray(0, Math.max(end, 0)).toString("latin1").split(" ");
  if (magic !== MAGIC || !salt || !locked || !wrapped) throw new Error("This is not a locked file of this software, or its beginning is damaged");
  let privateKey: Buffer;
  try {
    privateKey = unseal(fromPassword(password, Buffer.from(salt, "base64")), Buffer.from(locked, "base64"));
  } catch {
    throw new Error("The password is wrong, or the file is damaged");
  }
  try {
    const key = privateDecrypt({ key: createPrivateKey({ key: privateKey, format: "der", type: "pkcs8" }), oaepHash: "sha256" }, Buffer.from(wrapped, "base64"));
    return unseal(key, file.subarray(end + 1));
  } catch {
    throw new Error("The password is right, but the file is damaged; use another copy");
  }
}
