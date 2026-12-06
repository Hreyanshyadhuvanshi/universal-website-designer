/** Request and response shapes of the dynamic server, plus cookie and body helpers. */
import type { IncomingMessage } from "node:http";
import type { Role } from "./contract";

export interface Session {
  tokenHash: string;
  /** Token that every changing request of this session must repeat. */
  csrf: string;
  user: { id: number; email: string; name: string; role: Role };
}

export interface AppRequest {
  method: "GET" | "POST";
  path: string;
  /** Value of ":id" in the route path */
  id: number;
  query: URLSearchParams;
  form: URLSearchParams;
  /** The body as sent, only on routes declared "signed" (for checking the sender's signature) */
  raw: string;
  /** Request headers, names in lower case */
  headers: Record<string, string>;
  cookies: Record<string, string>;
  ip: string;
  /** True when visitors reach the site over https */
  secure: boolean;
  session: Session | null;
}

export interface AppResponse {
  status: number;
  headers?: Record<string, string | string[]>;
  body?: string;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const redirect = (location: string, cookies: string[] = []): AppResponse => ({ status: 303, headers: { Location: location, ...(cookies.length && { "Set-Cookie": cookies }) } });

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at < 1) continue;
    const name = part.slice(0, at).trim();
    // The first value wins, so a second cookie of the same name cannot replace it.
    out[name] ??= part.slice(at + 1).trim();
  }
  return out;
}

/** The "__Host-" prefix makes browsers refuse the cookie unless it is Secure and bound to this host. */
export const cookieName = (name: string, secure: boolean) => (secure ? `__Host-${name}` : name);

export function setCookie(name: string, value: string, secure: boolean, maxAgeSeconds?: number): string {
  return [`${cookieName(name, secure)}=${value}`, "Path=/", "HttpOnly", "SameSite=Strict", ...(secure ? ["Secure"] : []), ...(maxAgeSeconds === undefined ? [] : [`Max-Age=${maxAgeSeconds}`])].join("; ");
}

/** The body exactly as sent, for a signature to be checked over it. */
export async function readRaw(request: IncomingMessage, limit: number): Promise<string> {
  if (Number(request.headers["content-length"] ?? 0) > limit) throw new HttpError(413, "The request is too large");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new HttpError(413, "The request is too large");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function readForm(request: IncomingMessage, limit: number): Promise<URLSearchParams> {
  const type = (request.headers["content-type"] ?? "").split(";")[0]?.trim().toLowerCase();
  if (type !== "application/x-www-form-urlencoded") throw new HttpError(415, "Only normal web forms are accepted");
  if (Number(request.headers["content-length"] ?? 0) > limit) throw new HttpError(413, "The form is too large");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new HttpError(413, "The form is too large");
    chunks.push(chunk as Buffer);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
}
