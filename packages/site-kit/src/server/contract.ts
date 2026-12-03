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
 * session — origin plus the token of the signed-in session.
 */
export const CSRF_MODES = ["none", "origin", "preauth", "session"] as const;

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
  handler: (request: AppRequest, app: AppContext) => Promise<AppResponse> | AppResponse;
}

export interface AdminLink {
  path: string;
  label: string;
  permission: string;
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
}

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
