/**
 * Membership: staff keep a list of members with a plan in the business's own words, a start and an
 * end date. They see who is about to expire or has expired, renew for a number of months, pause or
 * end a membership and start a WhatsApp reminder by hand. Members have no sign-in, nothing here is
 * shown on the website, no payment is taken and nothing is sent by itself.
 */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { pick, ui } from "../../../i18n";
import { emailSchema, phoneSchema } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { roleMay, type ServerModule } from "../../contract";
import { addDays, formatDay, isDate, oneLine, today } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";

const PAGE_SIZE = 25;
const SOON = 7;
const NOTE_MAX = 1000;
const MONTHS = [1, 3, 6, 12];
const STATUSES = ["active", "paused", "ended"] as const;
type Status = (typeof STATUSES)[number];
const NAMES: Record<Status, string> = { active: "Active", paused: "Paused", ended: "Ended" };

interface Member {
  id: number;
  created_at: number;
  updated_at: number;
  name: string;
  phone: string;
  email: string;
  plan: string;
  starts: string;
  ends: string;
  status: Status;
  note: string;
}

type Values = { name: string; phone: string; email: string; plan: string; starts: string; ends: string; note: string };
const FIELDS: (keyof Values)[] = ["name", "phone", "email", "plan", "starts", "ends", "note"];
const LABELS: Record<keyof Values, string> = { name: "Name", phone: "Phone", email: "Email", plan: "Plan", starts: "Starts", ends: "Ends", note: "Staff note" };

const schema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  plan: oneLine(100),
  starts: z.string().refine(isDate),
  ends: z.string().refine(isDate),
  note: z.string().trim().max(NOTE_MAX).refine(noControls),
});

/** The same day some months later; a 31st becomes the last day of a shorter month. */
export function addMonths(date: string, months: number): string {
  const [y = 0, m = 1, d = 1] = date.split("-").map(Number);
  const at = m - 1 + months;
  const year = y + Math.floor(at / 12);
  const month = ((at % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** What staff should act on: an active membership that has run out, or will within a week. */
function condition(row: Member, now: string): "expired" | "expiring" | Status {
  if (row.status !== "active") return row.status;
  if (row.ends < now) return "expired";
  return row.ends <= addDays(now, SOON) ? "expiring" : "active";
}
const BADGE: Record<string, string> = { expired: "Expired", expiring: "Ends soon", ...NAMES };

const version = (row: Member) => digest(JSON.stringify([row.name, row.phone, row.email, row.plan, row.starts, row.ends, row.note, row.status]));

async function find(app: AppContext, id: number): Promise<Member> {
  const row = await app.db.get<Member>("SELECT * FROM members WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That member does not exist");
  return row;
}

const VIEWS = ["expiring", "expired", "active", "paused", "ended"] as const;
type View = (typeof VIEWS)[number];

function where(view: View | undefined, q: string, now: string): { clause: string; params: string[] } {
  const parts: string[] = [];
  const params: string[] = [];
  if (view === "expiring") {
    parts.push("status = 'active' AND ends >= ? AND ends <= ?");
    params.push(now, addDays(now, SOON));
  } else if (view === "expired") {
    parts.push("status = 'active' AND ends < ?");
    params.push(now);
  } else if (view) {
    parts.push("status = ?");
    params.push(view);
  }
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    parts.push("(name LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }
  return { clause: parts.length ? `WHERE ${parts.join(" AND ")}` : "", params };
}

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const now = today(app);
  const view = VIEWS.find((v) => v === request.query.get("view"));
  const q = (request.query.get("q") ?? "").trim().slice(0, 100);
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const { clause, params } = where(view, q, now);
  const count = async (c: string, p: string[]) => (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM members ${c}`, ...p))?.n ?? 0;
  const total = await count(clause, params);
  const soon = where("expiring", "", now);
  const late = where("expired", "", now);
  const [soonCount, lateCount] = [await count(soon.clause, soon.params), await count(late.clause, late.params)];
  const order = view === "expiring" || view === "expired" ? "ends, id" : "id DESC";
  const rows = await app.db.all<Member>(`SELECT * FROM members ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (query: Record<string, string>) => `/admin/members?${new URLSearchParams({ ...(view && { view }), ...(q && { q }), ...query })}`;
  const mayWrite = roleMay(app.modules, request.session!.user.role, "members.write");
  return adminPage(app, request, {
    title: "Members",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The member was deleted.</Notice> : null}
        <p className="actions">
          <a href="/admin/members" aria-current={view ? undefined : "page"}>
            All
          </a>
          <a href="/admin/members?view=expiring" aria-current={view === "expiring" ? "page" : undefined}>
            Ends soon ({soonCount})
          </a>
          <a href="/admin/members?view=expired" aria-current={view === "expired" ? "page" : undefined}>
            Expired ({lateCount})
          </a>
          {(["active", "paused", "ended"] as const).map((v) => (
            <a key={v} href={`/admin/members?view=${v}`} aria-current={view === v ? "page" : undefined}>
              {NAMES[v]}
            </a>
          ))}
          {mayWrite ? <a href="/admin/members/new">Add a member</a> : null}
          <span className="hint">{`${total} found`}</span>
        </p>
        <form method="get" action="/admin/members" className="actions">
          {view ? <input type="hidden" name="view" value={view} /> : null}
          <label>
            Search by name or phone
            <input type="search" name="q" defaultValue={q} maxLength={100} />
          </label>
          <button type="submit">Search</button>
        </form>
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Plan</th>
                  <th scope="col">Ends</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const state = condition(r, now);
                  return (
                    <tr key={r.id} className={state === "expiring" || state === "expired" ? "new" : undefined}>
                      <td>
                        <a href={`/admin/members/${r.id}`}>{r.name}</a>
                      </td>
                      <td>{r.phone}</td>
                      <td>{r.plan || "—"}</td>
                      <td>{formatDay(r.ends)}</td>
                      <td>
                        <span className={`badge badge-${state}`}>{BADGE[state]}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No members here.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={link({ page: String(page - 1) })}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={link({ page: String(page + 1) })}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

interface Typed {
  status: number;
  error: string;
  values: Values;
}

function Form({ app, csrf, action, values, extra, submit }: { app: AppContext; csrf: string; action: string; values: Values; extra?: React.ReactNode; submit: string }) {
  const site = app.website.current();
  // The plans the website lists are offered as suggestions; any wording may be typed.
  const plans = [...new Set(site.content.plans.map((p) => pick(p.name, site.locales.default, site.locales.default)).filter(Boolean))];
  const input = (key: keyof Values, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>
      {LABELS[key]}
      <input name={key} defaultValue={values[key]} {...props} />
    </label>
  );
  return (
    <form method="post" action={action} className="panel">
      <Csrf token={csrf} />
      {extra}
      {input("name", { required: true, maxLength: 100 })}
      {input("phone", { required: true, maxLength: 40, type: "tel" })}
      {input("email", { maxLength: 254, type: "email" })}
      {input("plan", { maxLength: 100, list: "member-plans" })}
      <datalist id="member-plans">
        {plans.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      {input("starts", { required: true, type: "date" })}
      {input("ends", { required: true, type: "date" })}
      <label>
        Staff note (optional, never shown on the website)
        <textarea name="note" rows={3} maxLength={NOTE_MAX} defaultValue={values.note} />
      </label>
      <button type="submit">{submit}</button>
    </form>
  );
}

function read(form: URLSearchParams): Values {
  const get = (key: keyof Values) => (form.get(key) ?? "").replace(/\r\n/g, "\n").trim();
  return Object.fromEntries(FIELDS.map((key) => [key, get(key)])) as Values;
}

/** The values as stored, or what is wrong with them in the words staff read. */
function check(values: Values): { data: Values } | { error: string } {
  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    const bad = [...new Set(parsed.error.issues.map((i) => LABELS[i.path[0] as keyof Values]))];
    return { error: `Please check: ${bad.join(", ")}.` };
  }
  if (parsed.data.ends < parsed.data.starts) return { error: "The membership cannot end before it starts." };
  return { data: parsed.data };
}

async function add(request: AppRequest, app: AppContext, typed?: Typed): Promise<AppResponse> {
  const now = today(app);
  const values = typed?.values ?? { name: "", phone: "", email: "", plan: "", starts: now, ends: addMonths(now, 1), note: "" };
  return adminPage(app, request, {
    title: "Add a member",
    status: typed?.status,
    main: (
      <>
        <p>
          <a href="/admin/members">← All members</a>
        </p>
        {typed ? <Notice kind="error">{typed.error}</Notice> : null}
        <Form app={app} csrf={request.session!.csrf} action="/admin/members" values={values} submit="Add member" />
      </>
    ),
  });
}

async function create(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const values = read(request.form);
  const result = check(values);
  if ("error" in result) return add(request, app, { status: 400, error: result.error, values });
  const d = result.data;
  const now = app.now();
  const made = await app.db.run("INSERT INTO members (created_at, updated_at, name, phone, email, plan, starts, ends, status, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)", now, now, d.name, d.phone, d.email, d.plan, d.starts, d.ends, d.note);
  await audit(app.db, request.session!.user.id, "members.created", String(made.lastId), now);
  return redirect(`/admin/members/${made.lastId}?saved=1`);
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

async function show(request: AppRequest, app: AppContext, typed?: Typed): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  const now = today(app);
  const state = condition(row, now);
  const mayWrite = roleMay(app.modules, session.user.role, "members.write");
  const site = app.website.current();
  const reminder = `${ui(site.locales.default, "memWaReminder")} — ${site.business.name}`;
  return adminPage(app, request, {
    title: `Member ${row.name}`,
    status: typed?.status,
    main: (
      <>
        <p>
          <a href="/admin/members">← All members</a>
        </p>
        {typed ? <Notice kind="error">{typed.error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <span className={`badge badge-${state}`}>{BADGE[state]}</span>
            </Fact>
            <Fact label="Name">{row.name}</Fact>
            <Fact label="Phone">
              <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>{row.phone}</a>
            </Fact>
            {row.email ? (
              <Fact label="Email">
                <a href={`mailto:${row.email}`}>{row.email}</a>
              </Fact>
            ) : null}
            {row.plan ? <Fact label="Plan">{row.plan}</Fact> : null}
            <Fact label="Starts">{formatDay(row.starts)}</Fact>
            <Fact label="Ends">{formatDay(row.ends)}</Fact>
            {row.note ? <Fact label="Staff note">{row.note}</Fact> : null}
          </dl>
        </div>
        {row.status === "active" ? (
          <p>
            <a href={`https://wa.me/${digitsForWhatsApp(row.phone)}?text=${encodeURIComponent(reminder)}`} target="_blank" rel="noopener noreferrer">
              Open WhatsApp with a reminder started
            </a>{" "}
            <span className="hint">You complete it and press send yourself.</span>
          </p>
        ) : null}
        {mayWrite ? (
          <>
            <form method="post" action={`/admin/members/${row.id}/renew`} className="actions">
              <Csrf token={session.csrf} />
              <span>Renew for</span>
              {MONTHS.map((m) => (
                <button key={m} type="submit" name="months" value={m} className="quiet">
                  {m === 1 ? "1 month" : `${m} months`}
                </button>
              ))}
            </form>
            <p className="hint">Renewing counts from the end date, or from today if the membership has already run out.</p>
            <form method="post" action={`/admin/members/${row.id}/status`} className="actions">
              <Csrf token={session.csrf} />
              {STATUSES.filter((s) => s !== row.status).map((s) => (
                <button key={s} type="submit" name="status" value={s} className="quiet">
                  {s === "active" ? "Make active" : s === "paused" ? "Pause" : "End membership"}
                </button>
              ))}
            </form>
            <h2>Change the details</h2>
            <Form
              app={app}
              csrf={session.csrf}
              action={`/admin/members/${row.id}/edit`}
              values={typed?.values ?? row}
              extra={<input type="hidden" name="version" value={version(row)} />}
              submit="Save details"
            />
          </>
        ) : null}
        {roleMay(app.modules, session.user.role, "members.delete") ? (
          <form method="post" action={`/admin/members/${row.id}/delete`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Delete this member permanently
            </label>
            <button type="submit" className="danger">
              Delete
            </button>
          </form>
        ) : null}
      </>
    ),
  });
}

async function edit(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const values = read(request.form);
  const refuse = (status: number, error: string) => show(request, app, { status, error, values });
  if (request.form.get("version") !== version(row)) {
    return refuse(409, "These details were changed in another window after you opened this page. Your text is still in the form: copy what you need, then open the page again.");
  }
  const result = check(values);
  if ("error" in result) return refuse(400, result.error);
  const d = result.data;
  await app.db.run("UPDATE members SET name = ?, phone = ?, email = ?, plan = ?, starts = ?, ends = ?, note = ?, updated_at = ? WHERE id = ?", d.name, d.phone, d.email, d.plan, d.starts, d.ends, d.note, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "members.edited", String(row.id), app.now());
  return redirect(`/admin/members/${row.id}?saved=1`);
}

async function renew(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const months = Number(request.form.get("months"));
  if (!MONTHS.includes(months)) throw new HttpError(400, "Choose 1, 3, 6 or 12 months");
  const now = today(app);
  const ends = addMonths([row.ends, now].sort().pop() ?? now, months);
  await app.db.run("UPDATE members SET ends = ?, status = 'active', updated_at = ? WHERE id = ?", ends, app.now(), row.id);
  await audit(app.db, request.session!.user.id, "members.renewed", `${row.id} ${months}`, app.now());
  return redirect(`/admin/members/${row.id}?saved=1`);
}

export const membership: ServerModule = {
  id: "membership",
  version: "1.0.0",
  tables: ["members"],
  permissions: [
    { id: "members.read", description: "See the members and when their memberships end", roles: ["owner", "manager", "employee"] },
    { id: "members.write", description: "Add members, renew, pause or end a membership and change the details", roles: ["owner", "manager", "employee"] },
    { id: "members.delete", description: "Delete members permanently", roles: ["owner"] },
  ],
  envVars: [{ name: "DISPLAY_TIME_ZONE", description: "Time zone used to decide what day it is at the business.", default: "Asia/Kolkata", requiredInProduction: false, secret: false }],
  migrations: ["0001_members.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  people: { table: "members", who: "name", path: "/admin/members", day: "ends" },
  adminLinks: [{ path: "/admin/members", label: "Members", permission: "members.read" }],
  async maintain(app) {
    today(app);
  },
  routes: [
    { method: "GET", path: "/admin/members", access: "members.read", csrf: "none", description: "List of members, with those ending soon", handler: list },
    { method: "GET", path: "/admin/members/new", access: "members.write", csrf: "none", description: "Form to add a member", handler: (request, app) => add(request, app) },
    { method: "POST", path: "/admin/members", access: "members.write", csrf: "session", description: "Add a member", handler: create },
    { method: "GET", path: "/admin/members/:id", access: "members.read", csrf: "none", description: "One member", handler: (request, app) => show(request, app) },
    { method: "POST", path: "/admin/members/:id/edit", access: "members.write", csrf: "session", description: "Change the details of a member", handler: edit },
    { method: "POST", path: "/admin/members/:id/renew", access: "members.write", csrf: "session", description: "Renew a membership for some months", handler: renew },
    {
      method: "POST",
      path: "/admin/members/:id/status",
      access: "members.write",
      csrf: "session",
      description: "Make a membership active, pause it or end it",
      async handler(request, app) {
        const status = STATUSES.find((s) => s === request.form.get("status"));
        if (!status) throw new HttpError(400, "Unknown status");
        await find(app, request.id);
        await app.db.run("UPDATE members SET status = ?, updated_at = ? WHERE id = ?", status, app.now(), request.id);
        await audit(app.db, request.session!.user.id, "members.status", `${request.id} ${status}`, app.now());
        return redirect(`/admin/members/${request.id}?saved=1`);
      },
    },
    {
      method: "POST",
      path: "/admin/members/:id/delete",
      access: "members.delete",
      csrf: "session",
      description: "Delete a member",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM members WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "members.deleted", String(request.id), app.now());
        return redirect("/admin/members?deleted=1");
      },
    },
  ],
};
