/**
 * Project enquiries of an agency: the five-step form, a search of the designs, and the admin list
 * with a pipeline status, a private note, search and filters. Nothing is paid or promised here.
 */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { pick } from "../../../i18n";
import { emailSchema, phoneSchema, type SiteConfig, type Work } from "../../../schema";
import { BUDGETS, CATEGORIES, demosOf, FEATURES, LEAD_STEPS, LeadForm, type LeadValues, PAGE_COUNTS, PALETTES, paletteSkin, SITE_TYPES, STEP_FIELDS, TEXT } from "../../../sections/leadform";
import { DemoCards, DemoSearch } from "../../../sections/works";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, roleMay, type ServerModule } from "../../contract";
import { formatMoment, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { requestParts } from "../../request-notice";
import { digest, hit, noControls } from "../../security";
import { adminPage, busyPage, Csrf, Notice, visitorPage } from "../../views";

const HOUR = 3_600_000;
const PAGE_SIZE = 25;
const STATUSES = { new: "New", contacted: "Contacted", discussion: "Discussion", quoted: "Quotation Sent", progress: "In Progress", completed: "Completed", rejected: "Rejected" } as const;
type Status = keyof typeof STATUSES;
const isStatus = (value: string | null): value is Status => !!value && Object.hasOwn(STATUSES, value);

interface Lead {
  id: number;
  created_at: number;
  name: string;
  business: string;
  email: string;
  phone: string;
  whatsapp: string;
  category: string;
  location: string;
  website: string;
  site_type: string;
  pages: string;
  features: string;
  demo_id: string;
  demo_name: string;
  palette: string;
  idea: string;
  budget: string;
  notes: string;
  staff_note: string;
  status: Status;
}

const key = <T extends object>(options: T) => z.string().refine((v) => Object.hasOwn(options, v));
const text = (max: number) => z.string().trim().max(max).refine(noControls);
const shape = {
  name: oneLine(100).pipe(z.string().min(1)),
  business: oneLine(120).pipe(z.string().min(1)),
  email: z.string().trim().min(1).max(254).pipe(emailSchema),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  whatsapp: z.string().trim().pipe(phoneSchema),
  category: key(CATEGORIES),
  location: oneLine(120).pipe(z.string().min(1)),
  website: oneLine(200),
  siteType: key(SITE_TYPES),
  pages: key(PAGE_COUNTS),
  features: z.array(key(FEATURES)).max(20),
  demo: text(100),
  palette: z.string().refine((v) => v === "" || Object.hasOwn(PALETTES, v)),
  idea: text(1500),
  budget: key(BUDGETS),
  notes: text(2000),
  consent: z.literal("yes"),
};

function readValues(form: URLSearchParams): LeadValues {
  const values: LeadValues = { features: form.getAll("features").slice(0, 20) };
  for (const name of STEP_FIELDS.flat()) {
    if (name !== "features") values[name] = (form.get(name) ?? "").replace(/\r\n/g, "\n").slice(0, 4000);
  }
  return values;
}

/** The fields of one step that are not acceptable. */
function problems(app: AppContext, step: number, values: LeadValues): string[] {
  const demos = demosOf(app.website.current().content.works);
  return STEP_FIELDS[step - 1]!.filter((name) => !shape[name].safeParse(values[name] ?? "").success || (name === "demo" && !!values.demo && !demos.some((d) => d.id === values.demo)));
}

const localeOf = (app: AppContext, requested: string | null) => {
  const { locales } = app.website.current();
  return requested && locales.list.includes(requested) ? requested : locales.default;
};

function formPage(app: AppContext, locale: string, step: number, values: LeadValues, errors: string[] = []): AppResponse {
  return visitorPage(
    app,
    locale,
    pick(TEXT.title, locale, "en"),
    (ctx) => (
      <section className="section leadbox">
        <div className="wrap">
          <h1>{ctx.t(TEXT.title)}</h1>
          <LeadForm ctx={ctx} step={step} values={values} errors={errors} />
        </div>
      </section>
    ),
    errors.length ? 400 : 200,
  );
}

async function receive(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const locale = localeOf(app, request.form.get("locale"));
  const done = redirect(`/start/sent?lang=${locale}`);
  const visitor = digest(request.ip);
  const now = app.now();
  const limit = envNumber(app.config, "PROJECT_ENQUIRY_LIMIT_PER_HOUR", 1, 1000);
  // Every step counts, so that the form cannot be hammered without end.
  const attempts = await hit(app.db, `lead-try:${visitor}`, limit * 30, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);
  if (request.form.get("company_url")) return done;

  const values = readValues(request.form);
  const step = Math.min(Math.max(Math.trunc(Number(request.form.get("step"))) || 1, 1), LEAD_STEPS);
  if (request.form.get("go") === "back") return formPage(app, locale, Math.max(step - 1, 1), values);
  const errors = problems(app, step, values);
  if (errors.length) return formPage(app, locale, step, values, errors);
  if (step < LEAD_STEPS) return formPage(app, locale, step + 1, values);
  // Hidden fields can be altered, so every earlier step is checked again before saving.
  for (let earlier = 1; earlier < LEAD_STEPS; earlier++) {
    const found = problems(app, earlier, values);
    if (found.length) return formPage(app, locale, earlier, values, found);
  }

  for (const [bucket, most] of [[`lead:${visitor}`, limit], ["lead-all", envNumber(app.config, "PROJECT_ENQUIRY_TOTAL_PER_HOUR", 1, 100_000)]] as const) {
    const result = await hit(app.db, bucket, most, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const clean = z.object(shape).parse(values);
  const demo = app.website.current().content.works.find((w) => w.id === clean.demo);
  const made = await app.db.run(
    "INSERT INTO project_enquiries (created_at, updated_at, name, business, email, phone, whatsapp, category, location, website, site_type, pages, features, demo_id, demo_name, palette, idea, budget, notes, locale) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    now,
    now,
    clean.name,
    clean.business,
    clean.email,
    clean.phone,
    clean.whatsapp,
    clean.category,
    clean.location,
    clean.website,
    clean.siteType,
    clean.pages,
    clean.features.join(","),
    demo?.id ?? "",
    demo ? pick(demo.name, "en", "en") : "",
    clean.palette,
    clean.idea,
    clean.budget,
    clean.notes,
    locale,
  );
  await messengerOf(app.modules)?.announce(app, "project-enquiries", "new", made.lastId);
  return done;
}

function sent(request: AppRequest, app: AppContext): AppResponse {
  return visitorPage(app, localeOf(app, request.query.get("lang")), app.website.current().business.name, (ctx) => {
    const chat = ctx.whatsappUrl(ctx.t(TEXT.waMessage));
    return (
      <section className="section">
        <div className="wrap">
          <h1>{ctx.t(TEXT.sentTitle)}</h1>
          <p className="lead">{ctx.t(TEXT.sentBody)}</p>
          <div className="actions">
            {chat ? (
              <a className="btn btn-solid" href={chat} target="_blank" rel="noopener noreferrer">
                {ctx.t(TEXT.chat)}
              </a>
            ) : null}
            <a className="btn btn-ghost" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
              {ctx.ui("backHome")}
            </a>
          </div>
        </div>
      </section>
    );
  });
}

/** Search needs the server: the rest of the gallery is a plain page. */
function search(request: AppRequest, app: AppContext): AppResponse {
  const wanted = (request.query.get("q") ?? "").slice(0, 80).trim();
  return visitorPage(app, localeOf(app, request.query.get("lang")), "Demos", (ctx) => {
    const needle = wanted.toLocaleLowerCase();
    const all = (w: Work) => [w.name, w.category, w.summary].flatMap((v) => (typeof v === "string" ? [v] : Object.values(v ?? {}))).join(" ");
    const found = ctx.site.content.works.filter((w) => all(w).toLocaleLowerCase().includes(needle));
    return (
      <section className="section works works-showcase">
        <div className="wrap">
          <DemoSearch ctx={ctx} value={wanted} />
          <p role="status">{`${found.length} / ${ctx.site.content.works.length}`}</p>
          <DemoCards ctx={ctx} works={found} />
        </div>
      </section>
    );
  });
}

/** /demo-in/<palette>/<demo>/… is the demo /demo/<demo>/… with that palette's colours. */
function skin(path: string, site: SiteConfig) {
  const match = /^\/demo-in\/([a-z]+)\/([a-z0-9-]+\/.*)$/.exec(path);
  const css = match ? paletteSkin(match[1]!, site.theme) : "";
  return match && css ? { path: `/demo/${match[2]}`, css } : null;
}

/** Every openable design in one palette, with pictures taken in advance by the agency's build. */
function gallery(request: AppRequest, app: AppContext): AppResponse {
  const asked = request.query.get("palette") ?? "";
  const key = Object.hasOwn(PALETTES, asked) ? (asked as keyof typeof PALETTES) : "ember";
  return visitorPage(app, localeOf(app, request.query.get("lang")), PALETTES[key].name.en, (ctx) => (
    <section className="section works works-showcase">
      <div className="wrap">
        <h1>{ctx.t(TEXT.inColours)}</h1>
        <p className="actions">
          {Object.entries(PALETTES).map(([id, p]) => (
            <a key={id} className={id === key ? "btn btn-solid" : "btn btn-ghost"} aria-current={id === key ? "page" : undefined} href={`/palette-demos?palette=${id}&lang=${ctx.locale}`}>
              {ctx.t(p.name)}
            </a>
          ))}
        </p>
        <p className="muted">{ctx.t(TEXT.sample)}</p>
        <ul className="grid listings">
          {demosOf(ctx.site.content.works)
            .filter((w) => w.url.startsWith("demo/"))
            .map((work) => {
              const folder = work.url.slice("demo/".length);
              return (
                <li key={work.id} className="entry piece">
                  <article className="card">
                    <span className="frame">
                      <img src={`/demo/_shots/${key}/${folder.replace("/", ".jpg")}`} alt={ctx.t(work.name)} width={600} height={850} loading="lazy" />
                    </span>
                    <h2>{ctx.t(work.name)}</h2>
                    <div className="demo-actions">
                      <a className="btn btn-solid" href={`/demo-in/${key}/${folder}`} target="_blank" rel="noopener noreferrer">
                        {ctx.t({ en: "Live preview", hi: "लाइव देखें" })}
                      </a>
                      <a className="btn btn-ghost" href={`/start?demo=${work.id}&palette=${key}&lang=${ctx.locale}`}>
                        {ctx.t({ en: "Request this design", hi: "यह डिज़ाइन चाहिए" })}
                      </a>
                    </div>
                  </article>
                </li>
              );
            })}
        </ul>
      </div>
    </section>
  ));
}

const label = (options: Record<string, { en: string }>, value: string) => options[value]?.en ?? value;

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const status = isStatus(request.query.get("status")) ? (request.query.get("status") as Status) : "";
  const wanted = (request.query.get("q") ?? "").slice(0, 100).trim();
  const category = Object.hasOwn(CATEGORIES, request.query.get("category") ?? "") ? request.query.get("category")! : "";
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const filters: string[] = [];
  const params: string[] = [];
  for (const [column, value] of [["status", status], ["category", category]] as const) {
    if (!value) continue;
    filters.push(`${column} = ?`);
    params.push(value);
  }
  if (wanted) {
    const columns = ["name", "business", "email", "phone", "location", "demo_name", "notes"];
    filters.push(`(${columns.map((c) => `${c} LIKE ? ESCAPE '\\'`).join(" OR ")})`);
    params.push(...columns.map(() => `%${wanted.replace(/[\\%_]/g, "\\$&")}%`));
  }
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM project_enquiries ${where}`, ...params))?.n ?? 0;
  const rows = await app.db.all<Lead>(`SELECT * FROM project_enquiries ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const address = (to: number) => `/admin/leads?${new URLSearchParams({ status, q: wanted, category, page: String(to) })}`;
  return adminPage(app, request, {
    title: "Project enquiries",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The enquiry was deleted.</Notice> : null}
        <form method="get" action="/admin/leads" className="panel">
          <label>
            Search name, business, phone, email, city, design
            <input type="search" name="q" defaultValue={wanted} maxLength={100} />
          </label>
          <label>
            Status
            <select name="status" defaultValue={status}>
              <option value="">All</option>
              {Object.entries(STATUSES).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Category
            <select name="category" defaultValue={category}>
              <option value="">All</option>
              {Object.entries(CATEGORIES).map(([id, name]) => (
                <option key={id} value={id}>
                  {name.en}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Show</button>
        </form>
        <p className="hint">{total} found</p>
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Business</th>
                  <th scope="col">Name</th>
                  <th scope="col">Category</th>
                  <th scope="col">Design</th>
                  <th scope="col">Budget</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>
                      <a href={`/admin/leads/${r.id}`}>{r.business}</a>
                    </td>
                    <td>{r.name}</td>
                    <td>{label(CATEGORIES, r.category)}</td>
                    <td>{r.demo_name || "Custom"}</td>
                    <td>{label(BUDGETS, r.budget)}</td>
                    <td>
                      <span className={`badge badge-${r.status}`}>{STATUSES[r.status]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No enquiries here.</p>
        )}
        {pages > 1 ? (
          <p className="actions">
            {page > 1 ? <a href={address(page - 1)}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={address(page + 1)}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<Lead> {
  const row = await app.db.get<Lead>("SELECT * FROM project_enquiries WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That enquiry does not exist");
  return row;
}

/** Other enquiries with the same email address or phone number (last ten digits), so one person is not contacted twice. */
function sameContact(app: AppContext, row: Lead): Promise<Lead[]> {
  const digits = row.phone.replace(/\D/g, "").slice(-10);
  const stored = "replace(replace(replace(replace(replace(phone, ' ', ''), '-', ''), '(', ''), ')', ''), '+', '')";
  return app.db.all<Lead>(`SELECT * FROM project_enquiries WHERE id <> ? AND (lower(email) = lower(?) OR ${stored} LIKE ?) ORDER BY id DESC LIMIT 10`, row.id, row.email, `%${digits}`);
}

async function show(request: AppRequest, app: AppContext, error?: string): Promise<AppResponse> {
  const row = await find(app, request.id);
  const others = await sameContact(app, row);
  const session = request.session!;
  const facts: [string, React.ReactNode][] = [
    ["Status", <span key="s" className={`badge badge-${row.status}`}>{STATUSES[row.status]}</span>],
    ["Name", row.name],
    ["Business", row.business],
    ["Phone", <a key="p" href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>{row.phone}</a>],
    ["WhatsApp", <a key="w" href={`https://wa.me/${digitsForWhatsApp(row.whatsapp || row.phone)}`} target="_blank" rel="noopener noreferrer">{row.whatsapp || row.phone}</a>],
    ["Email", <a key="e" href={`mailto:${row.email}`}>{row.email}</a>],
    ["Category", label(CATEGORIES, row.category)],
    ["Location", row.location],
    ["Existing website", row.website || "—"],
    ["Website type", label(SITE_TYPES, row.site_type)],
    ["Pages", label(PAGE_COUNTS, row.pages)],
    ["Features", row.features.split(",").filter(Boolean).map((f) => label(FEATURES, f)).join(", ") || "—"],
    ["Selected design", row.demo_id ? `${row.demo_name} (${row.demo_id})` : "Custom design"],
    ["Colour palette", PALETTES[row.palette as keyof typeof PALETTES]?.name.en ?? "No preference"],
    ["Design idea", row.idea || "—"],
    ["Budget", label(BUDGETS, row.budget)],
    ["Additional requirements", row.notes || "—"],
    ["Received", formatMoment(app, row.created_at)],
  ];
  return adminPage(app, request, {
    title: `Enquiry from ${row.business}`,
    status: error ? 400 : undefined,
    main: (
      <>
        <p>
          <a href="/admin/leads">← All enquiries</a>
        </p>
        {error ? <Notice kind="error">{error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved. The customer is not told automatically.</Notice> : null}
        {others.length ? (
          <div className="panel">
            <p>Other enquiries with the same email or phone:</p>
            <ul>
              {others.map((o) => (
                <li key={o.id}>
                  <a href={`/admin/leads/${o.id}`}>{o.business}</a> — {STATUSES[o.status]}, {formatMoment(app, o.created_at)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="panel">
          <dl>
            {facts.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {roleMay(app.modules, session.user.role, "quotations.write") ? (
          <form method="post" action="/admin/quotations/start" className="actions">
            <Csrf token={session.csrf} />
            <input type="hidden" name="customer_name" value={row.business} />
            <input type="hidden" name="customer_address" value={`${row.name}\n${row.location}`} />
            <input type="hidden" name="customer_email" value={row.email} />
            <button type="submit">Write a quotation for this customer</button>
          </form>
        ) : null}
        {roleMay(app.modules, session.user.role, "leads.update") ? (
          <form method="post" action={`/admin/leads/${row.id}/update`} className="panel">
            <Csrf token={session.csrf} />
            <label>
              Status
              <select name="status" defaultValue={row.status}>
                {Object.entries(STATUSES).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Internal note (never shown to the customer)
              <textarea name="note" rows={5} maxLength={2000} defaultValue={row.staff_note} />
            </label>
            <button type="submit">Save</button>
          </form>
        ) : null}
        {roleMay(app.modules, session.user.role, "leads.delete") ? (
          <form method="post" action={`/admin/leads/${row.id}/delete`} className="panel narrow">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Delete this enquiry permanently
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

async function update(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const status = request.form.get("status");
  const note = text(2000).safeParse((request.form.get("note") ?? "").replace(/\r\n/g, "\n"));
  if (!isStatus(status) || !note.success) return show(request, app, "Choose a status; the note can be up to 2000 characters of plain text.");
  await app.db.run("UPDATE project_enquiries SET status = ?, staff_note = ?, updated_at = ? WHERE id = ?", status, note.data, app.now(), row.id);
  // The note itself stays out of the activity log.
  await audit(app.db, request.session!.user.id, "lead.updated", `${row.id} ${status}`, app.now());
  return redirect(`/admin/leads/${row.id}?saved=1`);
}

export const projectEnquiries: ServerModule = {
  id: "project-enquiries",
  version: "1.1.0",
  tables: ["project_enquiries"],
  permissions: [
    { id: "leads.read", description: "See project enquiries", roles: ["owner", "manager", "employee"] },
    { id: "leads.update", description: "Change the status of an enquiry and keep internal notes", roles: ["owner", "manager", "employee"] },
    { id: "leads.delete", description: "Delete enquiries permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "PROJECT_ENQUIRY_LIMIT_PER_HOUR", description: "Most project enquiries accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "PROJECT_ENQUIRY_TOTAL_PER_HOUR", description: "Most project enquiries accepted from everyone in an hour.", default: "200", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_project_enquiries.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/leads", label: "Project enquiries", permission: "leads.read" }],
  ...requestParts({ table: "project_enquiries", label: "New website enquiry", path: "/admin/leads", done: ["completed", "rejected"] }),
  async maintain(app) {
    app.website.skin = skin;
  },
  routes: [
    { method: "GET", path: "/palette-demos", access: PUBLIC, csrf: "none", description: "The designs in one colour palette", handler: gallery },
    {
      method: "GET",
      path: "/start",
      access: PUBLIC,
      csrf: "none",
      description: "First step of the form, with a design already chosen",
      handler(request, app) {
        const demo = request.query.get("demo") ?? "";
        const palette = request.query.get("palette") ?? "";
        const known = demosOf(app.website.current().content.works).some((w) => w.id === demo);
        return formPage(app, localeOf(app, request.query.get("lang")), 1, { ...(known && { demo }), ...(Object.hasOwn(PALETTES, palette) && { palette }) });
      },
    },
    { method: "POST", path: "/start", access: PUBLIC, csrf: "origin", description: "Next step of the form, or save the enquiry", handler: receive },
    { method: "GET", path: "/start/sent", access: PUBLIC, csrf: "none", description: "Thank-you page", handler: sent },
    { method: "GET", path: "/demo-search", access: PUBLIC, csrf: "none", description: "Search the designs", handler: search },
    { method: "GET", path: "/admin/leads", access: "leads.read", csrf: "none", description: "List of project enquiries", handler: list },
    { method: "GET", path: "/admin/leads/:id", access: "leads.read", csrf: "none", description: "One enquiry", handler: (request, app) => show(request, app) },
    { method: "POST", path: "/admin/leads/:id/update", access: "leads.update", csrf: "session", description: "Save status and note", handler: update },
    {
      method: "POST",
      path: "/admin/leads/:id/delete",
      access: "leads.delete",
      csrf: "session",
      description: "Delete an enquiry",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM project_enquiries WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "lead.deleted", String(request.id), app.now());
        return redirect("/admin/leads?deleted=1");
      },
    },
  ],
};
