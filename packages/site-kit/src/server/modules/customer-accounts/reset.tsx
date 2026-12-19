/**
 * "I forgot my password": a one-time link sent by email, which needs the messages module with a mail
 * account and the website's public address. The answer is the same whether or not the address has an account.
 */
import { audit, findUser, setPassword } from "../../accounts";
import type { AppContext } from "../../app";
import { messengerOf, PUBLIC, type NoticeSource, type Route } from "../../contract";
import { type AppRequest, type AppResponse, cookieName, HttpError, redirect, setCookie } from "../../http";
import { digest, hit, newToken, PASSWORD_MAX, PASSWORD_MIN, resetLimit } from "../../security";
import { staffPhrase } from "../../staff";
import { adminPage, Csrf, Notice } from "../../views";

const HOUR = 3_600_000;
const SOURCE = "customer-accounts";
const SAME_ANSWER = "If an account has this email address, we sent it a link to choose a new password. The link works once, for one hour.";

/** Whether a link can really be sent: a mail account, a public address, and the message not switched off */
export async function resetAvailable(app: AppContext): Promise<boolean> {
  const messenger = messengerOf(app.modules);
  return Boolean(messenger && app.config.publicOrigin && (await messenger.offers(app, SOURCE)).email);
}

const line = (locale: string, text: string) => staffPhrase(locale, text) ?? text;

export const resetNotices: NoticeSource = {
  kinds: [
    {
      id: "reset",
      label: "Link to choose a new password",
      audience: "visitor",
      defaults: { email: true, whatsapp: false },
      template: { name: "account_password_reset", body: { en: "Someone asked for a new password for {{1}}. Open the link in our email to choose one.", hi: "{{1}} के लिए नया पासवर्ड माँगा गया है। नया पासवर्ड चुनने के लिए हमारे email का link खोलें।" } },
    },
  ],
  async compose(app, kind, ref) {
    const row = await app.db.get<{ email: string; expires_at: number }>("SELECT u.email, r.expires_at FROM password_resets r JOIN users u ON u.id = r.user_id WHERE r.id = ? AND r.used_at IS NULL AND u.active = 1", ref);
    if (kind !== "reset" || !row || row.expires_at <= app.now() || !app.config.publicOrigin) return null;
    const locale = app.website.current().locales.default;
    return {
      email: row.email,
      phone: "",
      locale,
      subject: line(locale, "Choose a new password"),
      text: [line(locale, "Someone asked for a new password for this account. If it was not you, ignore this email: nothing changes."), line(locale, "The link works once and for one hour.")].join("\n"),
      values: [row.email],
      about: { label: row.email, path: "/admin/login" },
      // The secret exists only in the email that is really sent.
      personal: async () => {
        const token = newToken();
        await app.db.run("UPDATE password_resets SET token_hash = ? WHERE id = ?", digest(token), ref);
        return `${app.config.publicOrigin}/admin/reset?token=${token}`;
      },
    };
  },
  about: async (_app, ref) => (ref ? { label: "Password reset", path: "/admin/login" } : null),
};

function formToken(app: AppContext, request: AppRequest) {
  const existing = request.cookies[cookieName("lcsrf", request.secure)];
  const token = existing && /^[\w-]{43}$/.test(existing) ? existing : newToken();
  return { token, cookie: setCookie("lcsrf", token, request.secure) };
}

function page(app: AppContext, request: AppRequest, title: string, build: (token: string) => React.ReactNode, status = 200): AppResponse {
  const { token, cookie } = formToken(app, request);
  return adminPage(app, { ...request, session: null }, { title, status, headers: { "Set-Cookie": cookie }, main: build(token) });
}

async function forgotForm(request: AppRequest, app: AppContext, sent = false): Promise<AppResponse> {
  if (!(await resetAvailable(app))) throw new HttpError(404, "This page does not exist");
  return page(app, request, "Forgot your password", (token) => (
    <>
      {sent ? <Notice kind="ok">{SAME_ANSWER}</Notice> : null}
      <form method="post" action="/admin/forgot" className="panel narrow">
        <Csrf token={token} />
        <label>
          Email address
          <input type="email" name="email" required maxLength={254} autoComplete="username" />
        </label>
        <button type="submit">Send the link</button>
      </form>
      <p>
        <a href="/admin/login">Back to sign in</a>
      </p>
    </>
  ));
}

async function forgot(request: AppRequest, app: AppContext): Promise<AppResponse> {
  if (!(await resetAvailable(app))) throw new HttpError(404, "This page does not exist");
  const now = app.now();
  const email = (request.form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const limits = [await hit(app.db, `forgot-ip:${digest(request.ip)}`, 10, 15 * 60_000, now), await hit(app.db, `forgot-email:${digest(email)}`, 3, HOUR, now)];
  if (limits.some((l) => !l.allowed)) return page(app, request, "Forgot your password", () => <Notice kind="error">Too many attempts. Try again later.</Notice>, 429);
  const user = await findUser(app.db, email);
  if (user?.active) {
    // A newer link replaces the older ones.
    await app.db.run("UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL", now, user.id);
    const made = await app.db.run("INSERT INTO password_resets (user_id, created_at, expires_at) VALUES (?, ?, ?)", user.id, now, now + HOUR);
    await audit(app.db, user.id, "password-reset.asked", "", now);
    await messengerOf(app.modules)?.announce(app, SOURCE, "reset", made.lastId);
  }
  return forgotForm(request, app, true);
}

async function pending(app: AppContext, token: string) {
  if (!/^[\w-]{43}$/.test(token)) return null;
  return (await app.db.get<{ id: number; user_id: number }>("SELECT r.id, r.user_id FROM password_resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > ? AND u.active = 1", digest(token), app.now())) ?? null;
}

function chooseForm(request: AppRequest, app: AppContext, token: string, problem?: string, status = 200): AppResponse {
  return page(
    app,
    request,
    "Choose a new password",
    (csrf) => (
      <>
        {problem ? <Notice kind="error">{problem}</Notice> : null}
        <form method="post" action="/admin/reset" className="panel narrow">
          <Csrf token={csrf} />
          <input type="hidden" name="token" value={token} />
          <label>
            New password (at least {PASSWORD_MIN} characters)
            <input type="password" name="next" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" />
          </label>
          <label>
            New password again
            <input type="password" name="repeat" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" />
          </label>
          <button type="submit">Save the new password</button>
        </form>
      </>
    ),
    status,
  );
}

async function expired(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const again = await resetAvailable(app);
  return page(
    app,
    request,
    "Choose a new password",
    () => (
      <>
        <Notice kind="error">This link does not work any more. It may have been used already or be older than an hour.</Notice>
        {again ? (
          <p>
            <a href="/admin/forgot">Ask for a new link</a>
          </p>
        ) : null}
      </>
    ),
    410,
  );
}

async function choose(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const token = request.query.get("token") ?? "";
  return (await pending(app, token)) ? chooseForm(request, app, token) : expired(request, app);
}

async function save(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const token = request.form.get("token") ?? "";
  const now = app.now();
  if (!(await hit(app.db, `reset-ip:${digest(request.ip)}`, 20, 15 * 60_000, now)).allowed) return chooseForm(request, app, token, "Too many attempts. Try again later.", 429);
  const found = await pending(app, token);
  if (!found) return expired(request, app);
  const next = request.form.get("next") ?? "";
  if (next !== request.form.get("repeat")) return chooseForm(request, app, token, "The two new passwords are different.", 400);
  try {
    await setPassword(app.db, found.user_id, next, now);
  } catch (error) {
    return chooseForm(request, app, token, (error as Error).message, 400);
  }
  await app.db.run("UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL", now, found.user_id);
  await audit(app.db, found.user_id, "password-reset.done", "", now);
  const user = await app.db.get<{ email: string }>("SELECT email FROM users WHERE id = ?", found.user_id);
  if (user) await resetLimit(app.db, `login-email:${digest(user.email)}`);
  return redirect("/admin/login?reset=1", [setCookie("lcsrf", "", request.secure, 0)]);
}

export const resetRoutes: Route[] = [
  { method: "GET", path: "/admin/forgot", access: PUBLIC, csrf: "none", description: "Ask for a link to choose a new password", handler: (request, app) => forgotForm(request, app) },
  { method: "POST", path: "/admin/forgot", access: PUBLIC, csrf: "preauth", description: "Send the link", handler: forgot },
  { method: "GET", path: "/admin/reset", access: PUBLIC, csrf: "none", description: "Choose a new password with the emailed link", handler: choose },
  { method: "POST", path: "/admin/reset", access: PUBLIC, csrf: "preauth", description: "Save the new password", handler: save },
];
