/**
 * Admission enquiries: a parent or adult student asks about a course; staff call back,
 * keep a follow-up date and a short note, and record how it ended. A batch the business
 * limited to a number of seats cannot be admitted beyond it; staff see the seats taken.
 * Nothing is reserved for a visitor, no fees are taken and no documents or marks are collected.
 */
import { z } from "zod";
import { digitsForWhatsApp } from "../../../context";
import { ui } from "../../../i18n";
import { emailSchema, phoneSchema } from "../../../schema";
import { type AdmissionErrors, AdmissionForm, type AdmissionValues, batchChoices, courseChoices, seatedBatches } from "../../../sections/admission";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, roleMay, type ServerModule } from "../../contract";
import { requestParts } from "../../request-notice";
import { formatDay, formatMoment, isDate, oneLine, today } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit, noControls } from "../../security";
import { adminPage, busyPage, Csrf, Notice, visitorPage } from "../../views";

const HOUR = 3_600_000;
const PAGE_SIZE = 25;
const NOTE_MAX = 1000;
const STATUSES = ["new", "contacted", "visit", "admitted", "closed"] as const;
type Status = (typeof STATUSES)[number];
const NAMES: Record<Status, string> = { new: "New", contacted: "Contacted", visit: "Visit planned", admitted: "Admitted", closed: "Closed" };
/** Still being worked on, so a follow-up date matters. */
const OPEN: Status[] = ["new", "contacted", "visit"];
const OPEN_SQL = "status IN ('new', 'contacted', 'visit')";

interface Admission {
  id: number;
  created_at: number;
  updated_at: number;
  student: string;
  guardian: string;
  phone: string;
  email: string;
  course: string;
  batch: string;
  level: string;
  message: string;
  follow_up: string;
  note: string;
  locale: string;
  status: Status;
}

const lines = (max: number) => z.string().trim().max(max).refine(noControls);
const enquirySchema = z.object({
  student: oneLine(100).pipe(z.string().min(1)),
  guardian: oneLine(100),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  course: oneLine(1000),
  batch: oneLine(1000),
  level: oneLine(100),
  message: lines(500),
  consent: z.literal("yes"),
});

function settings(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "ADMISSION_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "ADMISSION_TOTAL_PER_HOUR", 1, 100_000),
  };
}

function formPage(app: AppContext, locale: string, values: AdmissionValues, errors: AdmissionErrors): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className="section admission admission-standard">
        <div className="wrap">
          <h1>{ctx.ui("apptFixTitle")}</h1>
          <div className="box narrow">
            <AdmissionForm ctx={ctx} values={values} errors={errors} />
          </div>
        </div>
      </section>
    ),
    400,
  );
}

async function receive(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const site = app.website.current();
  const requested = request.form.get("locale") ?? "";
  const locale = site.locales.list.includes(requested) ? requested : site.locales.default;
  const done = redirect(`/admission-enquiry/sent?lang=${locale}`);
  const limits = settings(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `admission-try:${visitor}`, limits.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return done;

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const values: AdmissionValues = {
    student: read("student", 200),
    guardian: read("guardian", 200),
    phone: read("phone", 40),
    email: read("email", 300),
    course: read("course", 1200),
    batch: read("batch", 1200),
    level: read("level", 200),
    message: (request.form.get("message") ?? "").replace(/\r\n/g, "\n").slice(0, 1000),
    consent: read("consent", 5),
  };
  const errors: AdmissionErrors = {};
  const parsed = enquirySchema.safeParse(values);
  if (!parsed.success) for (const issue of parsed.error.issues) errors[issue.path[0] as keyof AdmissionValues] = true;
  // Only what the website itself offers can be chosen.
  if (values.course && !courseChoices(site).some((c) => c.value === values.course)) errors.course = true;
  if (values.batch && !batchChoices(site).some((c) => c.value === values.batch)) errors.batch = true;
  if (!parsed.success || Object.keys(errors).length) return formPage(app, locale, values, errors);

  for (const [bucket, limit] of [[`admission:${visitor}`, limits.perVisitor], ["admission-all", limits.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }
  const { student, guardian, phone, email, course, batch, level, message } = parsed.data;
  const made = await app.db.run(
    "INSERT INTO admission_enquiries (created_at, updated_at, student, guardian, phone, email, course, batch, level, message, locale, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')",
    now,
    now,
    student,
    guardian,
    phone,
    email,
    course,
    batch,
    level,
    message,
    locale,
  );
  await messengerOf(app.modules)?.announce(app, "admission-enquiries", "new", made.lastId);
  return done;
}

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const asked = request.query.get("view");
  const status = STATUSES.find((s) => s === asked);
  const due = asked === "due";
  const view = due ? "due" : status;
  const page = Math.min(Math.max(Math.trunc(Number(request.query.get("page"))) || 1, 1), 100_000);
  const dueWhere = `follow_up <> '' AND follow_up <= ? AND ${OPEN_SQL}`;
  const where = due ? `WHERE ${dueWhere}` : status ? "WHERE status = ?" : "";
  const params = due ? [today(app)] : status ? [status] : [];
  const order = due ? "follow_up, id" : "id DESC";
  const total = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM admission_enquiries ${where}`, ...params))?.n ?? 0;
  const waiting = (await app.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM admission_enquiries WHERE ${dueWhere}`, today(app)))?.n ?? 0;
  const rows = await app.db.all<Admission>(`SELECT * FROM admission_enquiries ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, ...params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const seats = await seatsTaken(app);
  const link = (n: number) => `/admin/admissions?${new URLSearchParams({ ...(view && { view }), page: String(n) })}`;
  return adminPage(app, request, {
    title: "Admission enquiries",
    main: (
      <>
        {request.query.has("deleted") ? <Notice kind="ok">The enquiry was deleted.</Notice> : null}
        {seats.length ? (
          <div className="panel">
            <h2>Seats</h2>
            <ul>
              {seats.map((b) => (
                <li key={b.value}>
                  {b.value}: {b.taken} of {b.seats} admitted{b.taken >= b.seats ? ", full" : `, ${b.seats - b.taken} left`}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="actions">
          <a href="/admin/admissions" aria-current={view ? undefined : "page"}>
            All
          </a>
          <a href="/admin/admissions?view=due" aria-current={due ? "page" : undefined}>
            Follow-up due ({waiting})
          </a>
          {STATUSES.map((s) => (
            <a key={s} href={`/admin/admissions?view=${s}`} aria-current={view === s ? "page" : undefined}>
              {NAMES[s]}
            </a>
          ))}
          <span className="hint">{total} found</span>
        </p>
        {rows.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">Received</th>
                  <th scope="col">Student</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Course or batch</th>
                  <th scope="col">Follow-up</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.status === "new" ? "new" : undefined}>
                    <td>{formatMoment(app, r.created_at)}</td>
                    <td>
                      <a href={`/admin/admissions/${r.id}`}>{r.student}</a>
                    </td>
                    <td>{r.phone}</td>
                    <td>{r.course || r.batch || "—"}</td>
                    <td>{r.follow_up ? formatDay(r.follow_up) : "—"}</td>
                    <td>
                      <span className={`badge badge-${r.status}`}>{NAMES[r.status]}</span>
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
            {page > 1 ? <a href={link(page - 1)}>Previous</a> : null}
            <span>
              Page {page} of {pages}
            </span>
            {page < pages ? <a href={link(page + 1)}>Next</a> : null}
          </p>
        ) : null}
      </>
    ),
  });
}

async function find(app: AppContext, id: number): Promise<Admission> {
  const row = await app.db.get<Admission>("SELECT * FROM admission_enquiries WHERE id = ?", id);
  if (!row) throw new HttpError(404, "That enquiry does not exist");
  return row;
}

/** Seats of the batches the business limited, and how many students are admitted to each. */
async function seatsTaken(app: AppContext) {
  const batches = seatedBatches(app.website.current());
  return Promise.all(batches.map(async (b) => ({ ...b, taken: (await app.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM admission_enquiries WHERE batch = ? AND status = 'admitted'", b.value))?.n ?? 0 })));
}

/** Changes whenever the follow-up date or note does, so that one window cannot silently overwrite another. */
const version = (row: Admission) => digest(JSON.stringify([row.follow_up, row.note]));

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

interface Typed {
  status: number;
  error: string;
  follow: string;
  note: string;
}

async function show(request: AppRequest, app: AppContext, typed?: Typed): Promise<AppResponse> {
  const row = await find(app, request.id);
  const session = request.session!;
  const seat = (await seatsTaken(app)).find((b) => b.value === row.batch);
  const mayUpdate = roleMay(app.modules, session.user.role, "admissions.update");
  const message = `${ui(row.locale, "admWaReply")} — ${app.website.current().business.name}`;
  return adminPage(app, request, {
    title: `Admission enquiry for ${row.student}`,
    status: typed?.status,
    main: (
      <>
        <p>
          <a href="/admin/admissions">← All admission enquiries</a>
        </p>
        {typed ? <Notice kind="error">{typed.error}</Notice> : null}
        {request.query.has("saved") ? <Notice kind="ok">Saved.</Notice> : null}
        {request.query.has("full") ? <Notice kind="error">This batch is full, so the student was not admitted. Admit this student only after a seat is free.</Notice> : null}
        <div className="panel">
          <dl>
            <Fact label="Status">
              <span className={`badge badge-${row.status}`}>{NAMES[row.status]}</span>
            </Fact>
            <Fact label="Student">{row.student}</Fact>
            {row.guardian ? <Fact label="Parent or guardian">{row.guardian}</Fact> : null}
            <Fact label="Phone">
              <a href={`tel:${row.phone.replace(/[^\d+]/g, "")}`}>{row.phone}</a>
            </Fact>
            {row.email ? (
              <Fact label="Email">
                <a href={`mailto:${row.email}`}>{row.email}</a>
              </Fact>
            ) : null}
            {row.course ? <Fact label="Course">{row.course}</Fact> : null}
            {row.batch ? <Fact label="Batch">{row.batch}</Fact> : null}
            {seat ? (
              <Fact label="Seats in this batch">
                {seat.taken} of {seat.seats} admitted
              </Fact>
            ) : null}
            {row.level ? <Fact label="Present class or qualification">{row.level}</Fact> : null}
            {row.message ? <Fact label="Question">{row.message}</Fact> : null}
            <Fact label="Received">{formatMoment(app, row.created_at)}</Fact>
          </dl>
        </div>
        <p>
          <a href={`https://wa.me/${digitsForWhatsApp(row.phone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
            Open WhatsApp with a reply started
          </a>{" "}
          <span className="hint">You complete it and press send yourself.</span>
        </p>
        {mayUpdate ? (
          <>
            <form method="post" action={`/admin/admissions/${row.id}/status`} className="actions">
              <Csrf token={session.csrf} />
              {STATUSES.filter((s) => s !== row.status).map((s) => (
                <button key={s} type="submit" name="status" value={s} className="quiet">
                  {NAMES[s]}
                </button>
              ))}
            </form>
            <form method="post" action={`/admin/admissions/${row.id}/followup`} className="panel">
              <Csrf token={session.csrf} />
              <input type="hidden" name="version" value={version(row)} />
              <label>
                Follow up on (optional)
                <input type="date" name="follow_up" defaultValue={typed ? typed.follow : row.follow_up} />
              </label>
              <label>
                Staff note (optional, never shown on the website)
                <textarea name="note" rows={4} maxLength={NOTE_MAX} defaultValue={typed ? typed.note : row.note} />
              </label>
              <button type="submit">Save follow-up</button>
              {row.follow_up && !OPEN.includes(row.status) ? <p className="hint">This enquiry is finished, so it is not listed under follow-up due.</p> : null}
            </form>
          </>
        ) : null}
        {roleMay(app.modules, session.user.role, "admissions.delete") ? (
          <form method="post" action={`/admin/admissions/${row.id}/delete`} className="panel narrow">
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

async function change(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const status = STATUSES.find((s) => s === request.form.get("status"));
  if (!status) throw new HttpError(400, "Unknown status");
  // The seat check and the change are one statement, so two people admitting at once cannot pass the last seat.
  const seats = status === "admitted" && row.status !== "admitted" ? seatedBatches(app.website.current()).find((b) => b.value === row.batch)?.seats : undefined;
  const changed = await app.db.run(
    `UPDATE admission_enquiries SET status = ?, updated_at = ? WHERE id = ?${seats ? " AND (SELECT COUNT(*) FROM admission_enquiries WHERE batch = ? AND status = 'admitted') < ?" : ""}`,
    ...[status, app.now(), row.id, ...(seats ? [row.batch, seats] : [])],
  );
  if (!changed.changes) return redirect(`/admin/admissions/${row.id}?full=1`);
  await audit(app.db, request.session!.user.id, "admission.status", `${row.id} ${status}`, app.now());
  return redirect(`/admin/admissions/${row.id}?saved=1`);
}

async function followUp(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const row = await find(app, request.id);
  const follow = request.form.get("follow_up") ?? "";
  const note = (request.form.get("note") ?? "").replace(/\r\n/g, "\n").trim();
  const refuse = (status: number, error: string) => show(request, app, { status, error, follow, note });
  if (request.form.get("version") !== version(row)) {
    return refuse(409, "The follow-up was changed in another window after you opened this page. Your text is still in the form: copy what you need, then open the page again.");
  }
  if (follow && !isDate(follow)) return refuse(400, "Choose a real date or leave it empty.");
  if (!lines(NOTE_MAX).safeParse(note).success) return refuse(400, `The note may have up to ${NOTE_MAX} characters.`);
  await app.db.run("UPDATE admission_enquiries SET follow_up = ?, note = ?, updated_at = ? WHERE id = ?", follow, note, app.now(), row.id);
  // The note itself is not copied into the activity log.
  await audit(app.db, request.session!.user.id, "admission.followup", `${row.id} ${follow}`.trim(), app.now());
  return redirect(`/admin/admissions/${row.id}?saved=1`);
}

export const admissionEnquiries: ServerModule = {
  id: "admission-enquiries",
  version: "1.1.0",
  tables: ["admission_enquiries"],
  permissions: [
    { id: "admissions.read", description: "See admission enquiries", roles: ["owner", "manager", "employee"] },
    { id: "admissions.update", description: "Change the status, follow-up date and note of admission enquiries", roles: ["owner", "manager", "employee"] },
    { id: "admissions.delete", description: "Delete admission enquiries permanently", roles: ["owner"] },
  ],
  envVars: [
    { name: "ADMISSION_LIMIT_PER_HOUR", description: "Most admission enquiries accepted from one network address in an hour.", default: "5", requiredInProduction: false, secret: false },
    { name: "ADMISSION_TOTAL_PER_HOUR", description: "Most admission enquiries accepted from everyone in an hour (protects the disk).", default: "200", requiredInProduction: false, secret: false },
    { name: "DISPLAY_TIME_ZONE", description: "Time zone used to show dates in the admin area.", default: "Asia/Kolkata", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_admissions.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/admissions", label: "Admissions", permission: "admissions.read" }],
  ...requestParts({ table: "admission_enquiries", who: "student", label: "New admission enquiry from the website", path: "/admin/admissions", done: ["closed", "admitted"] }),
  async maintain(app) {
    settings(app);
    today(app);
    formatMoment(app, app.now());
  },
  routes: [
    { method: "POST", path: "/admission-enquiry", access: PUBLIC, csrf: "origin", description: "Receive an admission enquiry", handler: receive },
    {
      method: "GET",
      path: "/admission-enquiry/sent",
      access: PUBLIC,
      csrf: "none",
      description: "Thank-you page",
      handler(request, app) {
        const locale = request.query.get("lang") ?? "";
        return visitorPage(app, locale, app.website.current().business.name, (ctx) => (
          <section className="section">
            <div className="wrap">
              <h1>{ctx.ui("admSentTitle")}</h1>
              <p className="lead">{ctx.ui("admSentText")}</p>
              <a className="btn btn-solid" href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>
                {ctx.ui("backHome")}
              </a>
            </div>
          </section>
        ));
      },
    },
    { method: "GET", path: "/admin/admissions", access: "admissions.read", csrf: "none", description: "List of admission enquiries", handler: list },
    { method: "GET", path: "/admin/admissions/:id", access: "admissions.read", csrf: "none", description: "One enquiry", handler: (request, app) => show(request, app) },
    { method: "POST", path: "/admin/admissions/:id/status", access: "admissions.update", csrf: "session", description: "Change the status", handler: change },
    { method: "POST", path: "/admin/admissions/:id/followup", access: "admissions.update", csrf: "session", description: "Save the follow-up date and note", handler: followUp },
    {
      method: "POST",
      path: "/admin/admissions/:id/delete",
      access: "admissions.delete",
      csrf: "session",
      description: "Delete an enquiry",
      async handler(request, app) {
        if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm the deletion");
        await find(app, request.id);
        await app.db.run("DELETE FROM admission_enquiries WHERE id = ?", request.id);
        await audit(app.db, request.session!.user.id, "admission.deleted", String(request.id), app.now());
        return redirect("/admin/admissions?deleted=1");
      },
    },
  ],
};
