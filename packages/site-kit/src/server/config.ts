/** Server settings from environment variables. Unsafe combinations are refused at start. */
import { resolve, sep } from "node:path";
import type { EnvVarSpec, ServerModule } from "./contract";

export const CORE_ENV: EnvVarSpec[] = [
  { name: "PUBLIC_ORIGIN", description: "The address visitors use, for example https://www.your-domain.example (no path). Empty means local use on this computer only.", default: "", requiredInProduction: true, secret: false },
  { name: "HOST", description: "Network address the server listens on. Keep 127.0.0.1 behind a reverse proxy on the same machine.", default: "127.0.0.1", requiredInProduction: false, secret: false },
  { name: "PORT", description: "Port the server listens on.", default: "4321", requiredInProduction: false, secret: false },
  { name: "DATABASE_FILE", description: "SQLite database file. It must be on a local disk that survives restarts and is outside the public folders.", default: "data/site.db", requiredInProduction: false, secret: false },
  { name: "STAFF_LANGUAGE", description: "Language of the admin screens for people who have not chosen one: en, hi, es or fr. Empty means the website's main language when the screens exist in it, otherwise English.", default: "", requiredInProduction: false, secret: false },
  { name: "DUPLICATE_SECONDS", description: "A public form sent again unchanged within this many seconds (a double click) is answered like the first one and not stored again. 0 switches this off.", default: "15", requiredInProduction: false, secret: false },
  { name: "TRUST_PROXY", description: "Set to 1 only behind your own reverse proxy that appends X-Forwarded-For; used for rate limits.", default: "0", requiredInProduction: false, secret: false },
];

export interface Config {
  host: string;
  port: number;
  databaseFile: string;
  /** "" in local mode */
  publicOrigin: string;
  trustProxy: boolean;
  /** Module settings with defaults applied */
  env: Record<string, string>;
  /** Passwords and tokens, kept apart so that they are never listed or shown by accident */
  secrets: Record<string, string>;
}

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

function checkOrigin(value: string): string {
  if (!value) return "";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("PUBLIC_ORIGIN is not a valid address");
  }
  if (value.replace(/\/$/, "") !== url.origin) throw new Error("PUBLIC_ORIGIN must be only the address, for example https://www.your-domain.example");
  if (url.protocol !== "https:" && !LOOPBACK.has(url.hostname)) throw new Error("PUBLIC_ORIGIN must use https:// so that passwords are never sent unprotected");
  return url.origin;
}

function wholeNumber(name: string, value: string, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${name} must be a whole number from ${min} to ${max}`);
  return n;
}

export function loadConfig(env: Record<string, string | undefined>, modules: ServerModule[], root: string): Config {
  const specs = [...CORE_ENV, ...modules.flatMap((m) => m.envVars)];
  const values = Object.fromEntries(specs.filter((s) => !s.secret).map((s) => [s.name, env[s.name]?.trim() || s.default]));
  const secrets = Object.fromEntries(specs.filter((s) => s.secret).map((s) => [s.name, env[s.name]?.trim() ?? ""]));
  const host = values.HOST as string;
  const publicOrigin = checkOrigin(values.PUBLIC_ORIGIN as string);
  if (!publicOrigin && !LOOPBACK.has(host)) throw new Error("Set PUBLIC_ORIGIN before listening on a public network address");
  const databaseFile = resolve(root, values.DATABASE_FILE as string);
  for (const folder of ["dist", "public"]) {
    if (databaseFile.startsWith(resolve(root, folder) + sep)) throw new Error(`DATABASE_FILE must not be inside ${folder}/, which is served to visitors`);
  }
  return { host, port: wholeNumber("PORT", values.PORT as string, 0, 65535), databaseFile, publicOrigin, trustProxy: values.TRUST_PROXY === "1", env: values, secrets };
}

export const envNumber = (config: Config, name: string, min: number, max: number): number => wholeNumber(name, config.env[name] ?? "", min, max);
