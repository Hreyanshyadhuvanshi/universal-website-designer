/**
 * Two-step sign-in with an authenticator app. The right password is not enough for an account that turned it on:
 * a code from the phone (or one of the one-time recovery codes written down at setup) is asked next.
 */
import { audit, createSession, endSession, findUser } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { PUBLIC, type Route, SIGNED_IN } from "../../contract";
import { type AppRequest, type AppResponse, cookieName, redirect, setCookie } from "../../http";
import { digest, hit, newToken, PASSWORD_MAX, verifyPassword } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { page } from "./reset";
import { cleanRecoveryCode, matchStep, newRecoveryCode, newSecret } from "./totp";

const WINDOW = 15 * 60_000;
const WAIT = 5 * 60_000;
const COOKIE = "lstep";
const RECOVERY_CODES = 8;

export const usesTwoStep = async (app: AppContext, userId: number) => Boolean(await app.db.get("SELECT 1 FROM two_step WHERE user_id = ? AND confirmed_at IS NOT NULL", userId));

/** The password was right: remember that for five minutes and ask for the code. */
export async function askForCode(app: AppContext, request: AppRequest, userId: number): Promise<AppResponse> {
  const now = app.now();
  const token = newToken();
  await app.db.run("DELETE FROM sign_in_steps WHERE user_id = ? OR expires_at < ?", userId, now);
  await app.db.run("INSERT INTO sign_in_steps (token_hash, user_id, expires_at) VALUES (?, ?, ?)", digest(token), userId, now + WAIT);
  return redirect("/admin/login/code", [setCookie(COOKIE, token, request.secure, WAIT / 1000)]);
}

/** A new session identifier on every sign-in; an identifier planted earlier becomes useless. */
export async function finishSignIn(app: AppContext, request: AppRequest, userId: number, detail = ""): Promise<AppResponse> {
  const now = app.now();
  const previous = request.session?.tokenHash;
  if (previous) await endSession(app.db, previous);
  const lifetime = envNumber(app.config, "SESSION_MAX_HOURS", 1, 24 * 14) * 3_600_000;
  const { token } = await createSession(app.db, userId, lifetime, now);
  await audit(app.db, userId, "sign-in", detail, now);
  return redirect("/admin", [setCookie("sid", token, request.secure, lifetime / 1000), setCookie("lcsrf", "", request.secure, 0), setCookie(COOKIE, "", request.secure, 0)]);
}

const waiting = (app: AppContext, request: AppRequest) => {
  const token = request.cookies[cookieName(COOKIE, request.secure)] ?? "";
  if (!/^[\w-]{43}$/.test(token)) return null;
  return app.db.get<{ user_id: number; token_hash: string; tries: number }>("SELECT user_id, token_hash, tries FROM sign_in_steps WHERE token_hash = ? AND expires_at > ?", digest(token), app.now());
};

function codePage(app: AppContext, request: AppRequest, problem?: string, status = 200) {
  return page(
    app,
    request,
    "Two-step sign-in",
    (csrf) => (
      <>
        {problem ? <Notice kind="error">{problem}</Notice> : null}
        <form method="post" action="/admin/login/code" className="panel narrow">
          <Csrf token={csrf} />
          <label>
            Code from your authenticator app, or a recovery code
            <input name="code" required maxLength={20} autoComplete="one-time-code" inputMode="text" />
          </label>
          <button type="submit">Sign in</button>
        </form>
        <p>
          <a href="/admin/login">Back to sign in</a>
        </p>
      </>
    ),
    status,
  );
}

async function showCodeForm(request: AppRequest, app: AppContext): Promise<AppResponse> {
  return (await waiting(app, request)) ? codePage(app, request) : redirect("/admin/login");
}

async function checkCode(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const now = app.now();
  const step = await waiting(app, request);
  if (!step) return redirect("/admin/login");
  const limits = [await hit(app.db, `step-ip:${digest(request.ip)}`, 30, WINDOW, now), await hit(app.db, `step-user:${step.user_id}`, 10, WINDOW, now)];
  if (limits.some((l) => !l.allowed)) return codePage(app, request, "Too many attempts. Try again later.", 429);
  const input = request.form.get("code") ?? "";
  const row = await app.db.get<{ secret: string; last_step: number }>("SELECT secret, last_step FROM two_step WHERE user_id = ? AND confirmed_at IS NOT NULL", step.user_id);
  const user = await app.db.get<{ active: number }>("SELECT active FROM users WHERE id = ?", step.user_id);
  let used: string | null = null;
  if (row && user?.active) {
    const matched = matchStep(row.secret, input, now, row.last_step);
    // The step is claimed in the same statement that checks it, so two requests cannot both use one code.
    if (matched !== null && (await app.db.run("UPDATE two_step SET last_step = ? WHERE user_id = ? AND last_step < ?", matched, step.user_id, matched)).changes) used = "two-step";
    else if (matched === null) {
      const found = await app.db.run("UPDATE recovery_codes SET used_at = ? WHERE user_id = ? AND used_at IS NULL AND code_hash = ?", now, step.user_id, digest(cleanRecoveryCode(input)));
      if (found.changes) used = "recovery code";
    }
  }
  if (!used) {
    await audit(app.db, step.user_id, "sign-in.refused", "two-step", now);
    // Five wrong codes end this sign-in: the password has to be typed again.
    if (step.tries + 1 >= 5) {
      await app.db.run("DELETE FROM sign_in_steps WHERE token_hash = ?", step.token_hash);
      return redirect("/admin/login");
    }
    await app.db.run("UPDATE sign_in_steps SET tries = tries + 1 WHERE token_hash = ?", step.token_hash);
    return codePage(app, request, "The code is not correct.", 401);
  }
  await app.db.run("DELETE FROM sign_in_steps WHERE token_hash = ?", step.token_hash);
  return finishSignIn(app, request, step.user_id, used);
}

// --- setting it up, in the admin area ---------------------------------------------------------

const groups = (secret: string) => secret.match(/.{1,4}/g)?.join(" ") ?? secret;

async function setupPage(request: AppRequest, app: AppContext, message?: { kind: "ok" | "error"; text: string }, status = 200, codes?: string[]): Promise<AppResponse> {
  const session = request.session!;
  const csrf = session.csrf;
  const row = await app.db.get<{ secret: string; confirmed_at: number | null }>("SELECT secret, confirmed_at FROM two_step WHERE user_id = ?", session.user.id);
  const issuer = app.website.current().business.name;
  const uri = row ? `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(session.user.email)}?secret=${row.secret}&issuer=${encodeURIComponent(issuer)}` : "";
  return adminPage(app, request, {
    title: "Two-step sign-in",
    status,
    main: (
      <>
        {message ? <Notice kind={message.kind}>{message.text}</Notice> : null}
        {codes ? (
          <div className="panel">
            <p>Two-step sign-in is on. Write these recovery codes down and keep them safe. Each works once, if the phone is lost. They are not shown again.</p>
            <ul className="words">
              {codes.map((code) => (
                <li key={code}>
                  <code>{code}</code>
                </li>
              ))}
            </ul>
          </div>
        ) : row?.confirmed_at ? (
          <>
            <p>Two-step sign-in is on for your account.</p>
            <form method="post" action="/admin/two-step/off" className="panel narrow">
              <Csrf token={csrf} />
              <label>
                Your password, to turn it off
                <input type="password" name="password" required maxLength={PASSWORD_MAX} autoComplete="current-password" />
              </label>
              <button type="submit" className="danger">
                Turn off two-step sign-in
              </button>
            </form>
          </>
        ) : row ? (
          <>
            <p>
              In an authenticator app (Google Authenticator, Microsoft Authenticator, Authy or similar) add an account by typing this key. It is for the account {session.user.email}.
            </p>
            <p>
              <code>{groups(row.secret)}</code>
            </p>
            <p className="hint">
              Or open this address in the app: <code>{uri}</code>
            </p>
            <form method="post" action="/admin/two-step/confirm" className="panel narrow">
              <Csrf token={csrf} />
              <label>
                The 6-digit code the app shows now
                <input name="code" required maxLength={10} autoComplete="one-time-code" inputMode="numeric" />
              </label>
              <button type="submit">Turn on</button>
            </form>
          </>
        ) : (
          <>
            <p>With two-step sign-in a code from your phone is asked after the password, so a stolen password alone is not enough.</p>
            <form method="post" action="/admin/two-step/start" className="actions">
              <Csrf token={csrf} />
              <button type="submit">Set up two-step sign-in</button>
            </form>
          </>
        )}
      </>
    ),
  });
}

async function start(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const id = request.session!.user.id;
  if (!(await usesTwoStep(app, id))) {
    await app.db.run("INSERT INTO two_step (user_id, secret) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET secret = excluded.secret, last_step = 0", id, newSecret());
  }
  return redirect("/admin/two-step");
}

async function confirm(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const id = request.session!.user.id;
  const now = app.now();
  if (!(await hit(app.db, `two-step:${id}`, 10, WINDOW, now)).allowed) return setupPage(request, app, { kind: "error", text: "Too many attempts. Try again later." }, 429);
  const row = await app.db.get<{ secret: string; confirmed_at: number | null }>("SELECT secret, confirmed_at FROM two_step WHERE user_id = ?", id);
  if (!row || row.confirmed_at) return redirect("/admin/two-step");
  const matched = matchStep(row.secret, request.form.get("code") ?? "", now, 0);
  if (matched === null) return setupPage(request, app, { kind: "error", text: "The code is not correct. Check the key in the app and the clock of the phone." }, 400);
  const codes = Array.from({ length: RECOVERY_CODES }, newRecoveryCode);
  await app.db.run("UPDATE two_step SET confirmed_at = ?, last_step = ? WHERE user_id = ?", now, matched, id);
  await app.db.run("DELETE FROM recovery_codes WHERE user_id = ?", id);
  for (const code of codes) await app.db.run("INSERT INTO recovery_codes (user_id, code_hash) VALUES (?, ?)", id, digest(cleanRecoveryCode(code)));
  await audit(app.db, id, "two-step.on", "", now);
  return setupPage(request, app, undefined, 200, codes);
}

async function turnOff(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const session = request.session!;
  const now = app.now();
  if (!(await hit(app.db, `two-step:${session.user.id}`, 10, WINDOW, now)).allowed) return setupPage(request, app, { kind: "error", text: "Too many attempts. Try again later." }, 429);
  const user = await findUser(app.db, session.user.email);
  if (!user || !(await verifyPassword(request.form.get("password") ?? "", user.password_hash))) return setupPage(request, app, { kind: "error", text: "The current password is not correct." }, 400);
  await clearTwoStep(app, user.id);
  await audit(app.db, user.id, "two-step.off", "", now);
  return redirect("/admin/two-step?off=1");
}

/** Used when the owner has to let a person in who lost the phone and the recovery codes. */
export async function clearTwoStep(app: AppContext, userId: number): Promise<void> {
  await app.db.run("DELETE FROM two_step WHERE user_id = ?", userId);
  await app.db.run("DELETE FROM recovery_codes WHERE user_id = ?", userId);
  await app.db.run("DELETE FROM sign_in_steps WHERE user_id = ?", userId);
}

export const forgetOldSteps = (app: AppContext) => app.db.run("DELETE FROM sign_in_steps WHERE expires_at < ?", app.now());

export const twoStepRoutes: Route[] = [
  { method: "GET", path: "/admin/login/code", access: PUBLIC, csrf: "none", description: "Ask for the code of the authenticator app", handler: showCodeForm },
  { method: "POST", path: "/admin/login/code", access: "public", csrf: "preauth", description: "Finish signing in with a code", handler: checkCode },
  { method: "GET", path: "/admin/two-step", access: SIGNED_IN, csrf: "none", description: "Two-step sign-in of your own account", handler: (request, app) => setupPage(request, app, request.query.has("off") ? { kind: "ok", text: "Two-step sign-in is off." } : undefined) },
  { method: "POST", path: "/admin/two-step/start", access: SIGNED_IN, csrf: "session", description: "Start setting up two-step sign-in", handler: start },
  { method: "POST", path: "/admin/two-step/confirm", access: SIGNED_IN, csrf: "session", description: "Turn two-step sign-in on with a first code", handler: confirm },
  { method: "POST", path: "/admin/two-step/off", access: SIGNED_IN, csrf: "session", description: "Turn two-step sign-in off", handler: turnOff },
];
