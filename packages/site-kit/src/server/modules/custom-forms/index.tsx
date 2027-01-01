/** Forms that the business defined itself (questions in the website's configuration), their answers and the admin list. */
import { dateFormat } from "../../../formats";
import { CustomFormView } from "../../../sections/customform";
import { pick } from "../../../i18n";
import type { CustomForm } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, roleMay, type ServerModule } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { requestParts } from "../../request-notice";
import { digest, hit } from "../../security";
import { adminPage, busyPage, Csrf, Notice, visitorPage } from "../../views";
import { type Answer, checkAnswers } from "./answers";

const HOUR = 3_600_000;
const PAGE_SIZE = 25;
const MAX_ROWS = 10_000;
const STATUSES = ["new", "read", "closed"] as const;
type Status = (typeof STATUSES)[number];

interface Submission {
  id: number;
  created_at: number;
  updated_at: number;
  form_id: string;
  form_title: string;
  who: string;
  phone: string;
  answers: string;
  locale: string;
  status: Status;
}

const limits = (app: AppContext) => ({ perVisitor: envNumber(app.config, "FORM_LIMIT_PER_HOUR", 1, 1000), total: envNumber(app.config, "FORM_TOTAL_PER_HOUR", 1, 100_000) });
const formsOf = (app: AppContext): CustomForm[] => app.website.current().customForms;
const when = (app: AppContext, at: number) => dateFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: app.config.env.DISPLAY_TIME_ZONE }).format(at);
const answersOf = (row: Submission): Answer[] => JSON.parse(row.answers) as Answer[];

function formPage(app: AppContext, form: CustomForm, locale: string, checked: ReturnType<typeof checkAnswers>): AppResponse {
  const site = app.website.current();
  return visitorPage(
    app,
    locale,
    site.business.name,
    (ctx) => (
      <section className="section customform">
        <div className="wrap narrow">
          <h1>{ctx.t(form.title)}</h1>
          <CustomFormView ctx={ctx} form={form} values={checked.values} errors={checked.problems} />
        </div>
      </section>
    ),
    400,
  );
}

async function receive(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const site = app.website.current();
  const form = formsOf(app).find((f) => f.id === request.form.get("form"));
  if (!form) throw new HttpError(404, "This form does not exist");
  const requested = request.form.get("locale") ?? "";
  const locale = site.locales.list.includes(requested) ? requested : site.locales.default;
  const done = redirect(`/custom-form/sent?form=${form.id}&lang=${locale}`);
  const allowed = limits(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `form-try:${visitor}`, allowed.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);
  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const checked = checkAnswers(form, (name) => request.form.getAll(name), site.locales.default);
  if (Object.keys(checked.problems).length) return formPage(app, form, locale, checked);

  for (const [bucket, limit] of [[`form:${visitor}`, allowed.perVisitor], ["form-all", allowed.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const given = (kind: string) => form.fields.map((f, i) => (f.kind === kind ? (checked.answers[i]?.value ?? "") : "")).find(Boolean) ?? "";
  const title = pick(form.title, site.locales.default, site.locales.default);
  const who = given("text") || given("email") || given("phone") || title;
  const made = await app.db.run(
    "INSERT INTO form_submissions (created_at, updated_at, form_id, form_title, who, phone, answers, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new')",
    now, now, form.id, title, who.slice(0, 200), given("phone"), JSON.stringify(checked.answers), locale,
  );
  await messengerOf(app.modules)?.announce(app, "custom-forms", "new", made.lastId);
  return done;
}

// --- staff ---------------------------------------------------------------------------------

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const status = STATUSES.find((s) => s === request.query.get("status"));
  const form = request.query.get("form") ?? "";
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const where = [status ? "status = ?" : "", form ? "form_id = ?" : ""].filter(Boolean).join(" AND ");
  const params = [...(status ? [status] : []), ...(form ? [form] : [])];
  const clause = where ? `WHERE ${where}` : "";
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM form_submissions ${clause}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Submission>(`SELECT * FROM form_submissions ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (query: Record<string, string>) => `/admin/forms?${new URLSearchParams({ ...(form && { form }), ...(status && { status }), ...query })}`;
  const main = app.website.current().locales.default;
  return adminPage(app, request, {
    title: "Form answers",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The answer was deleted.</Notice> : null}
        <p className="actions">
          <a href={`/admin/forms${form ? `?form=${form}` : ""}`} aria-current={status ? undefined : "page"}>
            All
          </a>
          {STATUSES.map((s) => (
            <a key={s} href={link({ status: s })} aria-current={status === s ? "page" : undefined}>
              {s}
            </a>
          ))}
          <span className="hint">{`${total} found`}</span>
        </p>
        <p className="actions">
          <a href={`/admin/forms${status ? `?status=${status}` : ""}`} aria-current={form ? undefined : "page"}>
            Every form
          </a>
          {formsOf(app).map((f) => (
            <a key={f.id} href={`/admin/forms?${new URLSearchParams({ form: f.id, ...(status && { status }) })}`} aria-current={form === f.id ? "page" : undefined}>
              {pick(f.title, main, main)}
            </a>
          ))}
          {form && formsOf(app).some((f) => f.id === form) ? (
            <a href={`/admin/forms/export?form=${form}`} download>
              Download as a spreadsheet (CSV)
            </a>
          ) : null}
        </p>
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Received</th>
                  <th scope="col">Form</th>
                  <th scope="col">Who</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>{when(app, r.created_at)}</td>
                    <td>{r.form_title}</td>
                    <td>
                      <a href={`/admin/forms/${r.id}`}>{r.who}</a>
                    </td>
                    <td>
                      <span className={`badge badge-${r.status}`}>{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No answers here yet.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={link({ page: String(page - 1) })}>Newer</a> : null}
            <span className="hint">{`Page ${page} of ${pages}`}</span>
            {page < pages ? <a href={link({ page: String(page + 1) })}>Older</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<Submission> {
  const row = await app.db.get<Submission>("SELECT * FROM form_submissions WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That answer does not exist");
  return row;
}

async function show(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  return adminPage(app, request, {
    title: `${row.form_title}: ${row.who}`,
    main: (
      <>
        <p>
          <a href="/admin/forms">← All answers</a>
        </p>
        <div className="panel">
          <dl>
            <div>
              <dt>Received</dt>
              <dd>{when(app, row.created_at)}</dd>
            </div>
            {answersOf(row).map((a) => (
              <div key={a.id}>
                <dt className="words">{a.label}</dt>
                <dd className="words">{a.value || "—"}</dd>
              </div>
            ))}
            <div>
              <dt>Status</dt>
              <dd>
                <span className={`badge badge-${row.status}`}>{row.status}</span>
              </dd>
            </div>
          </dl>
        </div>
        {roleMay(app.modules, session.user.role, "forms.update") ? (
          <form method="post" action={`/admin/forms/${row.id}/status`} className="actions">
            <Csrf token={session.csrf} />
            {STATUSES.filter((s) => s !== row.status).map((s) => (
              <button key={s} type="submit" name="status" value={s} className="quiet">
                Mark as {s}
              </button>
            ))}
          </form>
        ) : null}
        {roleMay(app.modules, session.user.role, "forms.delete") ? (
          <form method="post" action={`/admin/forms/${row.id}/delete`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Delete this answer permanently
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

/** Plain numbers and phone numbers such as "+91 98765 43210" cannot be formulas and are left as they are. */
const harmless = /^(-?\d+(\.\d+)?|\+[\d\s()]+)$/;
/** A spreadsheet cell. A text that a spreadsheet could take for a formula gets a quote in front, so opening the file cannot run anything. */
const cell = (text: string) => `"${(/^[=+\-@\t\r]/.test(text) && !harmless.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;

async function exportCsv(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const form = formsOf(app).find((f) => f.id === request.query.get("form"));
  if (!form) throw new HttpError(404, "This form does not exist");
  const main = app.website.current().locales.default;
  const rows = await app.db.all<Submission>("SELECT * FROM form_submissions WHERE form_id = ? ORDER BY id LIMIT ?", form.id, MAX_ROWS);
  const head = ["Received", "Status", ...form.fields.map((f) => pick(f.label, main, main))];
  const lines = [head, ...rows.map((r) => {
    const by = new Map(answersOf(r).map((a) => [a.id, a.value]));
    return [new Date(r.created_at).toISOString(), r.status, ...form.fields.map((f) => by.get(f.id) ?? "")];
  })];
  await audit(app.db, request.session!.user.id, "forms.export", form.id, app.now());
  return { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${form.id}.csv"`, "Cache-Control": "no-store" }, body: `﻿${lines.map((l) => l.map(cell).join(",")).join("\r\n")}\r\n` };
}

export const customForms: ServerModule = {
  id: "custom-forms",
  version: "1.0.0",
  tables: ["form_submissions"],
  permissions: [
    { id: "forms.read", description: "See the answers to the website's forms and download them", roles: ["owner", "manager", "employee"] },
    { id: "forms.update", description: "Mark answers as new, read or closed", roles: ["owner", "manager", "employee"] },
    { id: "forms.delete", description: "Delete answers permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "FORM_LIMIT_PER_HOUR", description: "Most form answers accepted from one network address in an hour.", default: "10", requiredInProduction: false, secret: false },
    { name: "FORM_TOTAL_PER_HOUR", description: "Most form answers accepted from everyone in an hour (protects the disk).", default: "200", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_custom_forms.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/forms", label: "Form answers", permission: "forms.read" }],
  ...requestParts({ table: "form_submissions", who: "who", email: false, label: "New form answer from the website", path: "/admin/forms", done: ["closed"] }),
  async maintain(app) {
    limits(app);
    when(app, app.now());
  },
  routes: [
    { method: "POST", path: "/custom-form", access: PUBLIC, csrf: "origin", maxBody: 64 * 1024, description: "Receive an answered form", handler: receive },
    {
      method: "GET",
      path: "/custom-form/sent",
      access: PUBLIC,
      csrf: "none",
      description: "Thank-you page of a form",
      handler(request, app) {
        const form = formsOf(app).find((f) => f.id === request.query.get("form"));
        return visitorPage(app, request.query.get("lang") ?? "", app.website.current().business.name, (ctx) => (
          <section className="section">
            <div className="wrap">
              <h1>{ctx.ui("enquirySentTitle")}</h1>
              <p className="lead">{(form && ctx.t(form.thanks)) || ctx.ui("enquirySentText")}</p>
              <a className="btn btn-solid" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
                {ctx.ui("backHome")}
              </a>
            </div>
          </section>
        ));
      },
    },
    { method: "GET", path: "/admin/forms", access: "forms.read", csrf: "none", description: "Answers to the website's forms", handler: list },
    { method: "GET", path: "/admin/forms/export", access: "forms.read", csrf: "none", description: "Download the answers of one form as a spreadsheet", handler: exportCsv },
    { method: "GET", path: "/admin/forms/:id", access: "forms.read", csrf: "none", description: "One answered form", handler: show },
    {
      method: "POST",
      path: "/admin/forms/:id/status",
      access: "forms.update",
      csrf: "session",
      description: "Change the status of an answer",
      async handler(request, app) {
        const status = STATUSES.find((s) => s === request.form.get("status"));
        if (!status) throw new HttpError(400, "Unknown status");
        await find(app, request.id);
        await app.db.run("UPDATE form_submissions SET status = ?, updated_at = ? WHERE id = ?", status, app.now(), request.id);
        await audit(app.db, request.session!.user.id, "forms.status", `${request.id} ${status}`, app.now());
        return redirect(`/admin/forms/${request.id}`);
      },
    },
    {
      method: "POST",
      path: "/admin/forms/:id/delete",
      access: "forms.delete",
      csrf: "session",
      description: "Delete an answer",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM form_submissions WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "forms.deleted", String(request.id), app.now());
        return redirect("/admin/forms?deleted=1");
      },
    },
  ],
};
