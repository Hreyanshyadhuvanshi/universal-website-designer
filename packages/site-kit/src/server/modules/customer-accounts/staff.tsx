/** The owner looks after the staff accounts and reads the activity log, instead of using commands on the server. */
import { dateFormat } from "../../../formats";
import { actionWords } from "./actions";
import { audit, createUser, normalEmail, setActive, setPassword } from "../../accounts";
import type { AppContext } from "../../app";
import { ROLES, type Role, type Route } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { PASSWORD_MAX, PASSWORD_MIN } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { clearTwoStep, usesTwoStep } from "./two-step";

interface Row {
  id: number;
  email: string;
  name: string;
  role: Role;
  active: number;
  last_in: number | null;
}

const when = (app: AppContext, at: number) => dateFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: app.config.env.DISPLAY_TIME_ZONE }).format(at);
const SQL = "SELECT u.id, u.email, u.name, u.role, u.active, (SELECT MAX(at) FROM audit_log WHERE user_id = u.id AND action = 'sign-in') AS last_in FROM users u";

async function find(app: AppContext, id: number): Promise<Row> {
  const row = await app.db.get<Row>(`${SQL} WHERE u.id = ?`, id);
  if (!row) throw new HttpError(404, "That account does not exist");
  return row;
}

/** An owner who is the only active one cannot be switched off or made a manager: nobody could sign in as owner then. */
const lastOwner = async (app: AppContext, row: Row) => row.role === "owner" && row.active === 1 && ((await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE role = 'owner' AND active = 1"))?.n ?? 0) <= 1;

const roleOptions = ROLES.map((r) => (
  <option key={r} value={r}>
    {r}
  </option>
));

async function list(request: AppRequest, app: AppContext, problem?: string, kept?: Record<string, string>): Promise<AppResponse> {
  const rows = await app.db.all<Row>(`${SQL} ORDER BY u.id`);
  const flash = request.query.get("saved") ? "Saved." : request.query.get("created") ? "The account was created. Give the person the temporary password yourself." : "";
  return adminPage(app, request, {
    title: "Staff accounts",
    status: problem ? 400 : 200,
    main: (
      <>
        {flash ? <Notice kind="ok">{flash}</Notice> : null}
        {problem ? <Notice kind="error">{problem}</Notice> : null}
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Last sign-in</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td>
                    <a href={`/admin/staff/${u.id}`}>{u.name}</a>
                  </td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>{u.last_in ? when(app, u.last_in) : "never"}</td>
                  <td>{u.active ? "active" : "switched off"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h2>New account</h2>
        <form method="post" action="/admin/staff/create" className="panel narrow">
          <Csrf token={request.session!.csrf} />
          <label>
            Name
            <input name="name" required maxLength={100} defaultValue={kept?.name} />
          </label>
          <label>
            Email address
            <input type="email" name="email" required maxLength={254} autoComplete="off" defaultValue={kept?.email} />
          </label>
          <label>
            Role
            <select name="role" defaultValue={kept?.role ?? "employee"}>{roleOptions}</select>
          </label>
          <label>
            Temporary password (at least {PASSWORD_MIN} characters; the person changes it after signing in)
            <input type="password" name="password" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" />
          </label>
          <button type="submit">Create account</button>
        </form>
        <p className="hint">Owner: everything. Manager: the day-to-day screens and the message settings. Employee: the daily lists only.</p>
      </>
    ),
  });
}

async function create(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const form = Object.fromEntries(request.form) as Record<string, string>;
  try {
    const id = await createUser(app.db, { email: form.email ?? "", name: form.name ?? "", role: form.role ?? "", password: form.password ?? "" }, app.now());
    await audit(app.db, request.session!.user.id, "staff.created", `${normalEmail(form.email ?? "")} #${id}`, app.now());
  } catch (error) {
    return list(request, app, (error as Error).message, { name: form.name ?? "", email: form.email ?? "", role: form.role ?? "" });
  }
  return redirect("/admin/staff?created=1");
}

async function show(request: AppRequest, app: AppContext, problem?: string): Promise<AppResponse> {
  const row = await find(app, request.id);
  const me = request.session!.user.id === row.id;
  const csrf = request.session!.csrf;
  return adminPage(app, request, {
    title: row.name,
    status: problem ? 400 : 200,
    main: (
      <>
        <p>
          <a href="/admin/staff">← All accounts</a>
        </p>
        {request.query.get("saved") ? <Notice kind="ok">Saved.</Notice> : null}
        {problem ? <Notice kind="error">{problem}</Notice> : null}
        <p>{row.email}</p>
        <p>{row.active ? "Active" : "Switched off"}</p>
        <p>{row.last_in ? `Last sign-in: ${when(app, row.last_in)}` : "Last sign-in: never"}</p>
        <form method="post" action={`/admin/staff/${row.id}/save`} className="panel narrow">
          <Csrf token={csrf} />
          <label>
            Name
            <input name="name" required maxLength={100} defaultValue={row.name} />
          </label>
          <label>
            Role
            <select name="role" defaultValue={row.role}>{roleOptions}</select>
          </label>
          <button type="submit">Save</button>
        </form>
        <form method="post" action={`/admin/staff/${row.id}/password`} className="panel narrow">
          <Csrf token={csrf} />
          <label>
            New temporary password (at least {PASSWORD_MIN} characters; the person is signed out everywhere)
            <input type="password" name="password" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" />
          </label>
          <button type="submit">Set the password</button>
        </form>
        {!me && (await usesTwoStep(app, row.id)) ? (
          <form method="post" action={`/admin/staff/${row.id}/two-step-off`} className="actions">
            <Csrf token={csrf} />
            <button type="submit" className="danger">
              Turn off two-step sign-in for this account
            </button>
          </form>
        ) : null}
        {me ? (
          <p className="hint">You cannot switch off your own account.</p>
        ) : (
          <form method="post" action={`/admin/staff/${row.id}/active`} className="actions">
            <Csrf token={csrf} />
            <input type="hidden" name="active" value={row.active ? "no" : "yes"} />
            <button type="submit" className={row.active ? "danger" : undefined}>
              {row.active ? "Switch off this account" : "Switch this account on again"}
            </button>
          </form>
        )}
      </>
    ),
  });
}

async function save(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const name = (request.form.get("name") ?? "").trim();
  const role = request.form.get("role") ?? "";
  if (!name || name.length > 100) return show(request, app, "Enter the person's name (up to 100 characters).");
  if (!ROLES.includes(role as Role)) return show(request, app, "Choose a role.");
  if (role !== "owner" && (await lastOwner(app, row))) return show(request, app, "This is the only active owner. Make another account an owner first.");
  await app.db.run("UPDATE users SET name = ?, role = ?, updated_at = ? WHERE id = ?", name, role, app.now(), row.id);
  // The role is read on every request, so a lower role applies at once.
  if (role !== row.role) await audit(app.db, request.session!.user.id, "staff.role", `#${row.id} ${row.role} → ${role}`, app.now());
  return redirect(`/admin/staff/${row.id}?saved=1`);
}

async function password(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  try {
    await setPassword(app.db, row.id, request.form.get("password") ?? "", app.now(), row.id === request.session!.user.id ? request.session!.tokenHash : "");
  } catch (error) {
    return show(request, app, (error as Error).message);
  }
  await audit(app.db, request.session!.user.id, "staff.password-set", `#${row.id}`, app.now());
  return redirect(`/admin/staff/${row.id}?saved=1`);
}

async function active(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const on = request.form.get("active") === "yes";
  if (row.id === request.session!.user.id) return show(request, app, "You cannot switch off your own account.");
  if (!on && (await lastOwner(app, row))) return show(request, app, "This is the only active owner and cannot be switched off.");
  await setActive(app.db, row.id, on, app.now());
  return redirect(`/admin/staff/${row.id}?saved=1`);
}

async function twoStepOff(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  await clearTwoStep(app, row.id);
  await audit(app.db, request.session!.user.id, "staff.two-step-off", `#${row.id}`, app.now());
  return redirect(`/admin/staff/${row.id}?saved=1`);
}

const PAGE_SIZE = 50;

function told(action: string) {
  const words = actionWords(action);
  if (!words) return action;
  return words[1] ? (
    <>
      <span>{words[0]}</span> – <span>{words[1]}</span>
    </>
  ) : (
    words[0]
  );
}

async function activity(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const total = (await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM audit_log"))?.n ?? 0;
  const rows = await app.db.all<{ at: number; action: string; detail: string; who: string | null }>(
    "SELECT a.at, a.action, a.detail, u.name AS who FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT ? OFFSET ?",
    PAGE_SIZE,
    (page - 1) * PAGE_SIZE,
  );
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return adminPage(app, request, {
    title: "Activity log",
    main: (
      <>
        <p className="hint">{`${total} entries, newest first. Sign-ins, account changes and the changes staff made to the website.`}</p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.at}-${r.action}-${r.detail}-${r.who}`}>
                  <td>{when(app, r.at)}</td>
                  <td>{r.who ?? "nobody signed in"}</td>
                  <td data-action={r.action}>{told(r.action)}</td>
                  <td>{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="actions">
          {page > 1 ? <a href={`/admin/activity?page=${page - 1}`}>← Newer</a> : null}
          <span className="hint">{`Page ${page} of ${pages}`}</span>
          {page < pages ? <a href={`/admin/activity?page=${page + 1}`}>Older →</a> : null}
        </p>
      </>
    ),
  });
}

export const staffRoutes: Route[] = [
  { method: "GET", path: "/admin/staff", access: "staff.manage", csrf: "none", description: "Staff accounts", handler: (request, app) => list(request, app) },
  { method: "POST", path: "/admin/staff/create", access: "staff.manage", csrf: "session", description: "Create a staff account", handler: create },
  { method: "GET", path: "/admin/staff/:id", access: "staff.manage", csrf: "none", description: "One staff account", handler: (request, app) => show(request, app) },
  { method: "POST", path: "/admin/staff/:id/save", access: "staff.manage", csrf: "session", description: "Change a name or role", handler: save },
  { method: "POST", path: "/admin/staff/:id/password", access: "staff.manage", csrf: "session", description: "Set a new password for an account", handler: password },
  { method: "POST", path: "/admin/staff/:id/active", access: "staff.manage", csrf: "session", description: "Switch an account off or on", handler: active },
  { method: "POST", path: "/admin/staff/:id/two-step-off", access: "staff.manage", csrf: "session", description: "Turn off the two-step sign-in of an account whose phone is lost", handler: twoStepOff },
  { method: "GET", path: "/admin/activity", access: "activity.read", csrf: "none", description: "The activity log", handler: activity },
];
