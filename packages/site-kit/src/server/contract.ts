/**
 * Module contract for dynamic websites: what a server module may declare, and how its
 * routes are bound to handlers. The engine registry validates against the same schemas.
 * Copied into dynamic exports.
 */
import { z } from "zod";
import type { SiteConfig } from "../schema";
import type { AppContext } from "./app";
import type { Database } from "./db";
import type { AppRequest, AppResponse } from "./http";

export const ROLES = ["owner", "manager", "employee"] as const;
export type Role = (typeof ROLES)[number];

/** "public", any signed-in user, or a permission id such as "enquiries.read". */
export const PUBLIC = "public";
export const SIGNED_IN = "signed-in";
const PERMISSION_ID = /^[a-z][a-z-]*\.[a-z][a-z-]*$/;

export const permissionSpecSchema = z.object({
  id: z.string().regex(PERMISSION_ID, "permission ids look like area.action"),
  description: z.string().min(1),
  roles: z.array(z.enum(ROLES)).min(1),
});
export type PermissionSpec = z.infer<typeof permissionSpecSchema>;

export const envVarSpecSchema = z.object({
  name: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
  description: z.string().min(1),
  default: z.string().default(""),
  requiredInProduction: z.boolean().default(false),
  /** Secrets are never written into a package, not even as an example value. */
  secret: z.boolean().default(false),
});
export type EnvVarSpec = z.infer<typeof envVarSpecSchema>;

/**
 * How a changing request is protected. The router enforces it, so a handler cannot forget:
 * origin — same-site request only (public forms);
 * preauth — origin plus a cookie/field token (the sign-in form);
 * session — origin plus the token of the signed-in session;
 * signed — a public POST from another service (a payment provider): there is no Origin and no
 * form, the handler gets the raw body and must check the sender's signature itself.
 */
export const CSRF_MODES = ["none", "origin", "preauth", "session", "signed"] as const;

export const routeSpecSchema = z
  .object({
    method: z.enum(["GET", "POST"]),
    /** Absolute path; ":id" matches a positive whole number. */
    path: z.string().regex(/^\/([a-z0-9.-]+|:id)(\/([a-z0-9.-]+|:id))*$/),
    access: z.union([z.literal(PUBLIC), z.literal(SIGNED_IN), z.string().regex(PERMISSION_ID)]),
    csrf: z.enum(CSRF_MODES),
    description: z.string().min(1),
  })
  .superRefine((route, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message: `${route.method} ${route.path}: ${message}` });
    if (route.method === "GET" && route.csrf !== "none") fail("a GET route may not change data, so csrf must be none");
    if (route.method === "POST" && route.csrf === "none") fail("a POST route needs CSRF protection");
    if (route.method === "POST" && route.access !== PUBLIC && route.csrf !== "session") fail("a protected POST route needs the session token");
    if (route.access === PUBLIC && route.csrf === "session") fail("a public route has no session token");
    if (route.csrf === "signed" && route.access !== PUBLIC) fail("a signed route is called by another service, so it is public");
  });
export type RouteSpec = z.infer<typeof routeSpecSchema>;

export const migrationFileSchema = z.string().regex(/^\d{4}_[a-z0-9_]+\.sql$/, "migration files look like 0001_name.sql");

export const moduleContractSchema = z.object({
  routes: z.array(routeSpecSchema).default([]),
  permissions: z.array(permissionSpecSchema).default([]),
  envVars: z.array(envVarSpecSchema).default([]),
  migrations: z.array(migrationFileSchema).default([]),
});
export type ModuleContract = z.infer<typeof moduleContractSchema>;

export interface Route extends RouteSpec {
  /** Largest accepted form in bytes, when the default is too small */
  maxBody?: number;
  /** Sending the same form again is meant (one more in the cart), so the double-submit guard leaves it alone */
  again?: boolean;
  handler: (request: AppRequest, app: AppContext) => Promise<AppResponse> | AppResponse;
}

export interface AdminLink {
  path: string;
  label: string;
  permission: string;
}

/** A message that a module can ask to have sent, for example "your appointment is confirmed". */
export interface NoticeKind {
  id: string;
  label: string;
  audience: "visitor" | "business";
  /** Sent by itself a chosen number of hours before the thing it is about */
  reminder?: boolean;
  /** Which channels are switched on until the owner chooses otherwise */
  defaults: { email: boolean; whatsapp: boolean };
  /** The wording to have approved by WhatsApp for automatic sending, with {{1}}, {{2}} … places */
  template: { name: string; body: Record<string, string> };
}

/** One message about one thing, written at the moment of sending so that it is never out of date. */
export interface Notice {
  /** Where a visitor message goes; "" when the person gave no such address or did not ask */
  email: string;
  phone: string;
  locale: string;
  subject: string;
  /** The whole message as plain text */
  text: string;
  /** Values for the places in the WhatsApp template, in order */
  values: string[];
  /** The admin page of the thing the message is about */
  about: { label: string; path: string };
  /** A last paragraph made only when the message is really sent, such as a private address */
  personal?: () => Promise<string>;
}

export interface NoticeSource {
  kinds: NoticeKind[];
  /** null when the message no longer applies, for example because the appointment was cancelled */
  compose: (app: AppContext, kind: string, ref: number, channel: "email" | "whatsapp") => Promise<Notice | null>;
  /** The admin page of a thing, also after its messages no longer apply; null when it is gone */
  about: (app: AppContext, ref: number) => Promise<Notice["about"] | null>;
  /** Things whose reminder is due; `stamp` changes when the time changes, so it is reminded again */
  due?: (app: AppContext, hoursBefore: number) => Promise<{ ref: number; stamp: string }[]>;
}

/** Implemented by the module that sends messages. */
export interface Messenger {
  /** Something happened. Never throws: a message must not make the thing itself fail. */
  announce: (app: AppContext, source: string, kind: string, ref: number) => Promise<void>;
  /** Which ways of writing to visitors are in use for this source */
  offers: (app: AppContext, source: string) => Promise<{ email: boolean; whatsapp: boolean }>;
}

/** What a module that takes payments tells the payments module about the thing being paid for. */
export interface PaymentSource {
  /** The admin page of the thing, and whether it is over (cancelled, released) so that money still held needs a decision */
  about: (app: AppContext, ref: number) => Promise<{ label: string; path: string; over: boolean } | null>;
  /** The full amount was received. "refused" when the thing can no longer be given (its time was released). */
  paid: (app: AppContext, ref: number) => Promise<"accepted" | "refused">;
  /** The payment link ended without payment */
  lapsed: (app: AppContext, ref: number) => Promise<void>;
  /** Where to send the visitor after paying, as an address of this website */
  visitorPath: (app: AppContext, ref: number) => Promise<string>;
}

export interface PaymentAsk {
  /** Smallest currency unit (paise) */
  amount: number;
  description: string;
  customer: { name: string; phone: string };
  /** The payment link stops working then, ms since 1970 */
  expiresAt: number;
}

/** Implemented by the module that talks to a payment provider. */
export interface Payer {
  /** True when the server has an account of the business set up */
  ready: (app: AppContext) => boolean;
  currency: (app: AppContext) => string;
  /** Ask for a payment. Throws when the provider cannot be reached or refuses. */
  request: (app: AppContext, source: string, ref: number, ask: PaymentAsk) => Promise<void>;
  /** The state of the payment for one thing, or null when there is none */
  status: (app: AppContext, source: string, ref: number) => Promise<{ state: "created" | "paid" | "lapsed" | "attention" | "refunded"; url: string; amount: number; currency: string } | null>;
  /** Ask the provider now and update what is known. Never throws. */
  refresh: (app: AppContext, source: string, ref: number) => Promise<void>;
  /** Ask the provider to stop accepting the payment. Never throws. */
  cancel: (app: AppContext, source: string, ref: number) => Promise<void>;
}

export interface PeopleSource {
  /** Has the columns id, created_at and status; like `who` and `day` fixed in code, never from a visitor */
  table: string;
  /** SQL for the person's name */
  who: string;
  /** The admin list, which is also in the menu; a record is at its path plus "/id" */
  path: string;
  /** The column with the day that matters, such as the day of the booking; the day it was made when left out */
  day?: string;
  /** false when the table has no phone column */
  phone?: boolean;
  /** The column with the email address ("email" when left out); false when there is none */
  email?: string | false;
  /** SQL for the number that customers are given, such as "INV-0012" */
  number?: string;
  /** SQL for the same number without its prefix and zeros */
  shortNumber?: string;
}

export interface ServerModule {
  id: string;
  version: string;
  /** Tables created by this module's migrations. */
  tables: string[];
  permissions: PermissionSpec[];
  envVars: EnvVarSpec[];
  migrations: string[];
  /** Folder holding the files named in `migrations`. */
  migrationsDir: URL;
  routes: Route[];
  adminLinks?: AdminLink[];
  /** For modules that keep website content: the delivered configuration with saved changes applied. */
  currentContent?: (base: SiteConfig, db: Database) => Promise<SiteConfig>;
  /** Runs when the server starts: check settings, clean up, apply saved data. */
  maintain?: (app: AppContext) => Promise<void>;
  /** Runs every minute while the website is being served. */
  work?: (app: AppContext) => Promise<void>;
  /** Messages this module can ask to have sent */
  notices?: NoticeSource;
  /** The table of requests that visitors send, and the statuses that mean a request is over; the owner may have old finished ones deleted */
  requests?: { table: string; done: string[] };
  /** Records about a person, for "Find a customer" in the admin area */
  people?: PeopleSource;
  /** Set by the module that sends messages */
  messenger?: Messenger;
  /** Payments this module asks for: how to treat the result */
  payments?: PaymentSource;
  /** Set by the module that talks to the payment provider */
  payer?: Payer;
}

/** The module that takes payments, if the website has one. */
export const payerOf = (modules: ServerModule[]): Payer | undefined => modules.find((m) => m.payer)?.payer;

/** The module that sends messages, if the website has one. */
export const messengerOf = (modules: ServerModule[]): Messenger | undefined => modules.find((m) => m.messenger)?.messenger;

/** Where a person can be found, for a role: only lists that it may open. */
export const peopleOf = (modules: ServerModule[], role: Role) =>
  modules.flatMap(({ people, adminLinks }) => {
    const link = adminLinks?.find((l) => l.path === people?.path);
    return people && link && roleMay(modules, role, link.permission) ? [{ ...people, label: link.label }] : [];
  });

/** Validate a module and its internal references. Throws on the first mistake. */
export function checkModule(module: ServerModule): ModuleContract {
  const contract = moduleContractSchema.parse(module);
  const permissions = new Set(contract.permissions.map((p) => p.id));
  for (const route of contract.routes) {
    if (route.access !== PUBLIC && route.access !== SIGNED_IN && !permissions.has(route.access)) {
      throw new Error(`Module ${module.id}: route ${route.path} uses undeclared permission "${route.access}"`);
    }
  }
  return contract;
}

export function roleMay(modules: ServerModule[], role: Role, permission: string): boolean {
  return modules.some((m) => m.permissions.some((p) => p.id === permission && p.roles.includes(role)));
}
