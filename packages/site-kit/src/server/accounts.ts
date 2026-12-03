/** User accounts, server-side sessions and the activity log. */
import { ROLES, type Role } from "./contract";
import type { Database } from "./db";
import type { Session } from "./http";
import { digest, hashPassword, newToken } from "./security";

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
  active: number;
  password_hash: string;
}

export const normalEmail = (email: string) => email.trim().toLowerCase();

export async function audit(db: Database, userId: number | null, action: string, detail: string, now: number): Promise<void> {
  await db.run("INSERT INTO audit_log (at, user_id, action, detail) VALUES (?, ?, ?, ?)", now, userId, action, detail.slice(0, 300));
}

export const findUser = (db: Database, email: string) => db.get<User>("SELECT * FROM users WHERE email = ?", normalEmail(email));

export const listUsers = (db: Database) => db.all<Omit<User, "password_hash">>("SELECT id, email, name, role, active FROM users ORDER BY id");

export async function createUser(db: Database, input: { email: string; name: string; role: string; password: string }, now = Date.now()): Promise<number> {
  const email = normalEmail(input.email);
  if (!/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email) || email.length > 254) throw new Error("Enter a valid email address");
  const name = input.name.trim();
  if (!name || name.length > 100) throw new Error("Enter the person's name (up to 100 characters)");
  if (!ROLES.includes(input.role as Role)) throw new Error(`Role must be one of: ${ROLES.join(", ")}`);
  if (await findUser(db, email)) throw new Error("An account with this email address already exists");
  const hash = await hashPassword(input.password);
  const result = await db.run("INSERT INTO users (email, name, role, password_hash, active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)", email, name, input.role, hash, now, now);
  await audit(db, result.lastId, "account.created", input.role, now);
  return result.lastId;
}

/** Changing a password signs out every other session of that account. */
export async function setPassword(db: Database, userId: number, password: string, now = Date.now(), keepSession = ""): Promise<void> {
  const hash = await hashPassword(password);
  await db.run("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?", hash, now, userId);
  await db.run("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?", userId, keepSession);
  await audit(db, userId, "account.password-changed", "", now);
}

export async function setActive(db: Database, userId: number, active: boolean, now = Date.now()): Promise<void> {
  await db.run("UPDATE users SET active = ?, updated_at = ? WHERE id = ?", active ? 1 : 0, now, userId);
  if (!active) await db.run("DELETE FROM sessions WHERE user_id = ?", userId);
  await audit(db, userId, active ? "account.enabled" : "account.disabled", "", now);
}

/** Only a hash of the session token is stored, so a copied database cannot be used to sign in. */
export async function createSession(db: Database, userId: number, lifetimeMs: number, now: number): Promise<{ token: string }> {
  const token = newToken();
  await db.run("DELETE FROM sessions WHERE expires_at <= ?", now);
  await db.run("INSERT INTO sessions (token_hash, user_id, csrf_token, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)", digest(token), userId, newToken(), now, now, now + lifetimeMs);
  return { token };
}

export async function readSession(db: Database, token: string, idleMs: number, now: number): Promise<Session | null> {
  if (!token) return null;
  const tokenHash = digest(token);
  const row = await db.get<{ csrf_token: string; last_seen_at: number; expires_at: number; id: number; email: string; name: string; role: Role }>(
    "SELECT s.csrf_token, s.last_seen_at, s.expires_at, u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND u.active = 1",
    tokenHash,
  );
  if (!row) return null;
  if (now >= row.expires_at || now - row.last_seen_at >= idleMs) {
    await endSession(db, tokenHash);
    return null;
  }
  if (now - row.last_seen_at > 30_000) await db.run("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?", now, tokenHash);
  return { tokenHash, csrf: row.csrf_token, user: { id: row.id, email: row.email, name: row.name, role: row.role } };
}

export async function endSession(db: Database, tokenHash: string): Promise<void> {
  await db.run("DELETE FROM sessions WHERE token_hash = ?", tokenHash);
}
