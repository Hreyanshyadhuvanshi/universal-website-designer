/** Sign-in, sign-out and password change for the website owner and staff. */
import { audit, createSession, endSession, findUser, setPassword } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { peopleOf, PUBLIC, roleMay, type ServerModule, SIGNED_IN } from "../../contract";
import { type AppRequest, type AppResponse, cookieName, redirect, setCookie } from "../../http";
import { STAFF_COOKIE, STAFF_LANGUAGES } from "../../staff";
import { digest, hashPassword, hit, newToken, PASSWORD_MAX, PASSWORD_MIN, resetLimit, verifyPassword } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { FindForm, findPage } from "./find";
import { adminCss } from "./admin-css";
import { resetAvailable, resetNotices, resetRoutes } from "./reset";
import { clearOldRequests, keepMonths } from "./retention";
import { staffRoutes } from "./staff";
import { askForCode, finishSignIn, forgetOldSteps, twoStepRoutes, usesTwoStep } from "./two-step";

const WINDOW = 15 * 60_000;
const BAD_SIGN_IN = "Email address or password is not correct.";

/** Used when no account exists, so that the answer takes the same time either way. */
let decoy: Promise<string> | undefined;

async function loginPage(app: AppContext, request: AppRequest, options: { status?: number; error?: string; notice?: string; email?: string; retryAfter?: number } = {}): Promise<AppResponse> {
  const existing = request.cookies[cookieName("lcsrf", request.secure)];
  const token = existing && /^[\w-]{43}$/.test(existing) ? existing : newToken();
  const forgot = await resetAvailable(app);
  return adminPage(app, { ...request, session: null }, {
    title: "Sign in",
    status: options.status,
    headers: { "Set-Cookie": setCookie("lcsrf", token, request.secure), ...(options.retryAfter && { "Retry-After": String(options.retryAfter) }) },
    main: (
      <>
        {options.error ? <Notice kind="error">{options.error}</Notice> : null}
        {options.notice ? <Notice kind="ok">{options.notice}</Notice> : null}
        <form method="post" action="/admin/login" className="panel narrow">
          <Csrf token={token} />
          <label>
            Email address
            <input type="email" name="email" required maxLength={254} autoComplete="username" defaultValue={options.email} />
          </label>
          <label>
            Password
            <input type="password" name="password" required maxLength={PASSWORD_MAX} autoComplete="current-password" />
          </label>
          <button type="submit">Sign in</button>
        </form>
        {forgot ? (
          <p>
            <a href="/admin/forgot">Forgot your password?</a>
          </p>
        ) : null}
      </>
    ),
  });
}

async function signIn(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { db } = app;
  const now = app.now();
  const email = (request.form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = request.form.get("password") ?? "";
  const pair = `login:${digest(`${request.ip}|${email}`)}`;
  const limits = [
    await hit(db, `login-ip:${digest(request.ip)}`, 30, WINDOW, now),
    await hit(db, pair, 5, WINDOW, now),
    await hit(db, `login-email:${digest(email)}`, 50, WINDOW, now),
  ];
  const blocked = limits.find((l) => !l.allowed);
  if (blocked) return await loginPage(app, request, { status: 429, email, retryAfter: blocked.retryAfter, error: `Too many attempts. Try again in ${Math.ceil(blocked.retryAfter / 60)} minutes.` });

  const user = await findUser(db, email);
  decoy ??= hashPassword(newToken());
  const correct = await verifyPassword(password, user?.password_hash ?? (await decoy));
  if (!user?.active || !correct) {
    await audit(db, user?.id ?? null, "sign-in.refused", "", now);
    return await loginPage(app, request, { status: 401, email, error: BAD_SIGN_IN });
  }
  await resetLimit(db, pair);
  // An account with two-step sign-in is not let in yet: the code is asked next.
  if (await usesTwoStep(app, user.id)) return await askForCode(app, request, user.id);
  return await finishSignIn(app, request, user.id);
}

function passwordPage(app: AppContext, request: AppRequest, message?: { kind: "ok" | "error"; text: string }, status = 200): AppResponse {
  return adminPage(app, request, {
    title: "Change password",
    status,
    main: (
      <>
        {message ? <Notice kind={message.kind}>{message.text}</Notice> : null}
        <form method="post" action="/admin/password" className="panel narrow">
          <Csrf token={request.session?.csrf ?? ""} />
          <label>
            Current password
            <input type="password" name="current" required maxLength={PASSWORD_MAX} autoComplete="current-password" />
          </label>
          <label>
            New password (at least {PASSWORD_MIN} characters)
            <input type="password" name="next" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" />
          </label>
          <label>
            New password again
            <input type="password" name="repeat" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" />
          </label>
          <button type="submit">Change password</button>
        </form>
      </>
    ),
  });
}

async function changePassword(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const session = request.session!;
  const now = app.now();
  const refuse = (text: string, status = 400) => passwordPage(app, request, { kind: "error", text }, status);
  if (!(await hit(app.db, `password:${session.user.id}`, 5, WINDOW, now)).allowed) return refuse("Too many attempts. Try again later.", 429);
  const user = await findUser(app.db, session.user.email);
  if (!user || !(await verifyPassword(request.form.get("current") ?? "", user.password_hash))) return refuse("The current password is not correct.");
  const next = request.form.get("next") ?? "";
  if (next !== request.form.get("repeat")) return refuse("The two new passwords are different.");
  try {
    await setPassword(app.db, user.id, next, now, session.tokenHash);
  } catch (error) {
    return refuse((error as Error).message);
  }
  // The current sign-in gets a new identifier too.
  await endSession(app.db, session.tokenHash);
  const lifetime = envNumber(app.config, "SESSION_MAX_HOURS", 1, 24 * 14) * 3_600_000;
  const { token } = await createSession(app.db, user.id, lifetime, now);
  await resetLimit(app.db, `password:${user.id}`);
  return redirect("/admin/password?changed=1", [setCookie("sid", token, request.secure, lifetime / 1000)]);
}

export const customerAccounts: ServerModule = {
  id: "customer-accounts",
  version: "1.0.0",
  tables: ["users", "sessions", "audit_log", "password_resets", "two_step", "recovery_codes", "sign_in_steps"],
  notices: resetNotices,
  permissions: [
    { id: "staff.manage", description: "Create staff accounts, change roles and passwords, switch accounts off", roles: ["owner"] },
    { id: "activity.read", description: "Read the activity log", roles: ["owner"] },
  ],
  adminLinks: [
    { path: "/admin/staff", label: "Staff", permission: "staff.manage" },
    { path: "/admin/activity", label: "Activity log", permission: "activity.read" },
  ],
  envVars: [
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
    { name: "KEEP_REQUESTS_MONTHS", description: "Delete finished enquiries and requests this many months after their last change. 0 keeps everything. Open requests are never deleted.", default: "0", requiredInProduction: false, secret: false },
    { name: "SESSION_IDLE_MINUTES", description: "Sign out after this many minutes without activity.", default: "60", requiredInProduction: false, secret: false },
    { name: "SESSION_MAX_HOURS", description: "Longest duration of one sign-in.", default: "12", requiredInProduction: false, secret: false },
    { name: "ADMIN_PASSWORD", description: "Read only by the account commands when there is no keyboard to type on. Never store it in a file.", default: "", requiredInProduction: false, secret: true },
  ],
  migrations: ["0001_accounts.sql", "0002_password_reset.sql", "0003_two_step.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  async maintain(app) {
    envNumber(app.config, "SESSION_MAX_HOURS", 1, 24 * 14);
    keepMonths(app);
    await app.db.run("DELETE FROM sessions WHERE expires_at <= ?", app.now());
    await app.db.run("DELETE FROM rate_limits WHERE window_start < ?", app.now() - 24 * 3_600_000);
  },
  async work(app) {
    await forgetOldSteps(app);
    await clearOldRequests(app);
  },
  routes: [
    ...twoStepRoutes,
    ...staffRoutes,
    ...resetRoutes,
    {
      method: "GET",
      path: "/admin/admin.css",
      access: PUBLIC,
      csrf: "none",
      description: "Style sheet of the admin pages",
      handler: () => ({ status: 200, headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "no-cache" }, body: adminCss }),
    },
    { method: "GET", path: "/admin/login", access: PUBLIC, csrf: "none", description: "Sign-in form", handler: (request, app) => (request.session ? redirect("/admin") : loginPage(app, request, request.query.has("reset") ? { notice: "Your password was changed. Sign in with the new one." } : {})) },
    { method: "POST", path: "/admin/login", access: PUBLIC, csrf: "preauth", description: "Sign in", handler: signIn },
    {
      method: "POST",
      path: "/admin/logout",
      access: SIGNED_IN,
      csrf: "session",
      description: "Sign out",
      async handler(request, app) {
        await endSession(app.db, request.session!.tokenHash);
        await audit(app.db, request.session!.user.id, "sign-out", "", app.now());
        return redirect("/admin/login", [setCookie("sid", "", request.secure, 0)]);
      },
    },
    {
      method: "GET",
      path: "/admin",
      access: SIGNED_IN,
      csrf: "none",
      description: "Admin start page",
      handler(request, app) {
        const links = app.modules.flatMap((m) => m.adminLinks ?? []).filter((l) => roleMay(app.modules, request.session!.user.role, l.permission));
        return adminPage(app, request, {
          title: "Admin",
          main: links.length ? (
            <>
              {peopleOf(app.modules, request.session!.user.role).length ? <FindForm /> : null}
              <ul className="tiles">
                {links.map((l) => (
                  <li key={l.path}>
                    <a href={l.path}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>Your account has no admin tasks yet.</p>
          ),
        });
      },
    },
    { method: "GET", path: "/admin/find", access: SIGNED_IN, csrf: "none", description: "Find a person in all lists the role may see", handler: findPage },
    {
      method: "GET",
      path: "/admin/password",
      access: SIGNED_IN,
      csrf: "none",
      description: "Password form",
      handler: (request, app) => passwordPage(app, request, request.query.has("changed") ? { kind: "ok", text: "Password changed. Other sign-ins of this account were ended." } : undefined),
    },
    { method: "POST", path: "/admin/password", access: SIGNED_IN, csrf: "session", description: "Change own password", handler: changePassword },
    {
      method: "POST",
      path: "/admin/language",
      access: SIGNED_IN,
      csrf: "session",
      description: "Choose the language of the admin screens (kept in a cookie of this browser)",
      handler(request) {
        const chosen = request.form.get("lang") ?? "";
        const back = request.form.get("back") ?? "";
        const where = /^\/admin(\/[\w./-]*)?$/.test(back) ? back : "/admin";
        return redirect(where, STAFF_LANGUAGES.includes(chosen) ? [setCookie(STAFF_COOKIE, chosen, request.secure, 365 * 86_400)] : []);
      },
    },
  ],
};
