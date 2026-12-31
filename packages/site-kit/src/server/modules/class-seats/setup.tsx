/**
 * The owner's screen for class times: the rules, each class with its days, time, seats and
 * price, and the days it is not held. Saved in the database; content/site.json is not rewritten.
 */
import type { ZodError } from "zod";
import { LOCALE_NAMES, pick } from "../../../i18n";
import { type LText, MAX_SEAT_CLASSES, SEAT_MODES, type SeatClass, type Seats, seatsSchema, type SiteConfig } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { payerOf, type Route } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { formatDate, formatTime } from "./clock";
import { classesOn } from "./sessions";
import { clockNow, fingerprint, forgetSetup, loadSetup, outOfPlace, saveSetup } from "./store";

const PERMISSION = "seats.setup";
const FORM_LIMIT = 256 * 1024;
const WEEK = [
  [1, "Mon"],
  [2, "Tue"],
  [3, "Wed"],
  [4, "Thu"],
  [5, "Fri"],
  [6, "Sat"],
  [0, "Sun"],
] as const;
const SPARE_CLOSED = 2;
const RULES = [
  ["noticeHours", "Shortest notice for booking online (hours)", 0, 168],
  ["cancelHours", "Visitors may cancel online until this long before (hours)", 0, 168],
  ["daysAhead", "How many days ahead can be booked", 1, 90],
  ["perBooking", "Most seats one booking may take", 1, 20],
] as const;

/** What the form shows, as typed: either the saved setup or what was just sent. */
type Values = URLSearchParams;

const inLanguage = (value: LText, locale: string, site: SiteConfig) => {
  if (typeof value === "string") return locale === site.locales.default ? value : "";
  return site.locales.list.length === 1 ? value[locale] || Object.values(value).find(Boolean) || "" : (value[locale] ?? "");
};

function valuesOf(setup: Seats, site: SiteConfig): Values {
  const values = new URLSearchParams({ mode: setup.mode, holdMinutes: String(setup.holdMinutes) });
  for (const [key] of RULES) values.set(key, String(setup[key]));
  for (const locale of site.locales.list) values.set(`policy.${locale}`, inLanguage(setup.policy, locale, site));
  setup.classes.forEach((entry, i) => {
    values.set(`c${i}.id`, entry.id);
    for (const locale of site.locales.list) {
      values.set(`c${i}.name.${locale}`, inLanguage(entry.name, locale, site));
      values.set(`c${i}.trainer.${locale}`, inLanguage(entry.trainer, locale, site));
    }
    for (const day of entry.days) values.append(`c${i}.day`, String(day));
    values.set(`c${i}.date`, entry.date);
    values.set(`c${i}.time`, entry.time);
    values.set(`c${i}.minutes`, String(entry.minutes));
    values.set(`c${i}.seats`, String(entry.seats));
    values.set(`c${i}.price`, entry.price ? String(entry.price) : "");
    values.set(`c${i}.advanceFixed`, entry.advanceFixed ? String(entry.advanceFixed) : "");
    values.set(`c${i}.advancePercent`, entry.advancePercent ? String(entry.advancePercent) : "");
  });
  values.set("classes", String(Math.min(setup.classes.length + 1, MAX_SEAT_CLASSES)));
  setup.closed.forEach((closed, i) => {
    values.set(`x${i}.from`, closed.from);
    values.set(`x${i}.to`, closed.to);
    values.set(`x${i}.class`, closed.class);
    values.set(`x${i}.note`, closed.note);
  });
  values.set("closed", String(setup.closed.length + SPARE_CLOSED));
  return values;
}

const count = (values: Values, name: string, most: number) => Math.min(Math.max(Math.trunc(Number(values.get(name))) || 0, 0), most);
const clean = (value: string | null) => (value ?? "").replace(/\r\n/g, "\n").trim();

/** Words in every language of the website; the stored shape is kept when nothing changed. */
function localised(values: Values, prefix: string, original: LText | undefined, site: SiteConfig): LText {
  const entries = site.locales.list.map((l) => [l, clean(values.get(`${prefix}.${l}`))] as const);
  if (original !== undefined && entries.every(([l, v]) => v === inLanguage(original, l, site).trim())) return original;
  const filled = entries.filter(([, v]) => v);
  if (!filled.length) return "";
  if (filled.length === 1 && filled[0]?.[0] === site.locales.default) return filled[0][1];
  return Object.fromEntries(filled);
}

interface Read {
  setup?: Seats;
  errors: string[];
}

function read(values: Values, current: Seats, site: SiteConfig): Read {
  const errors: string[] = [];
  const text = (value: LText, most: number, label: string) => {
    const parts = typeof value === "string" ? [value] : Object.values(value);
    if (parts.some((p) => p.length > most || !noControls(p))) errors.push(`${label} can be up to ${most} characters of plain text`);
    return value;
  };
  const number = (name: string) => (clean(values.get(name)) === "" ? Number.NaN : Number(values.get(name)));
  const rules = Object.fromEntries(RULES.map(([key]) => [key, number(key)]));
  // The money boxes are on the screen only with a payments module; a box that was not sent keeps what was saved.
  const whole = (name: string, kept: number) => (!values.has(name) ? kept : clean(values.get(name)) ? number(name) : 0);

  const taken = new Set(current.classes.map((c) => c.id));
  const classes: unknown[] = [];
  const rows = count(values, "classes", MAX_SEAT_CLASSES);
  for (let i = 0; i < rows; i++) {
    const id = values.get(`c${i}.id`) ?? "";
    const original = current.classes.find((c) => c.id === id);
    if (values.get(`c${i}.remove`) === "yes") continue;
    const name = text(localised(values, `c${i}.name`, original?.name, site), 100, "A class name");
    const trainer = text(localised(values, `c${i}.trainer`, original?.trainer, site), 100, "A trainer");
    const days = values.getAll(`c${i}.day`).map(Number);
    const date = clean(values.get(`c${i}.date`));
    const time = clean(values.get(`c${i}.time`));
    const named = pick(name, site.locales.default, site.locales.default);
    if (!original && !named && !days.length && !date && !time && !clean(values.get(`c${i}.minutes`)) && !clean(values.get(`c${i}.seats`))) continue;
    if (!named) errors.push(`Class ${i + 1}: a name is required`);
    let newId = original?.id;
    for (let n = 1; !newId; n++) if (!taken.has(`class-${n}`)) newId = `class-${n}`;
    taken.add(newId);
    classes.push({
      id: newId,
      name,
      trainer,
      days,
      date,
      time,
      minutes: number(`c${i}.minutes`),
      seats: number(`c${i}.seats`),
      price: whole(`c${i}.price`, original?.price ?? 0),
      advanceFixed: whole(`c${i}.advanceFixed`, original?.advanceFixed ?? 0),
      advancePercent: whole(`c${i}.advancePercent`, original?.advancePercent ?? 0),
    });
  }

  const closed: unknown[] = [];
  const closedRows = count(values, "closed", 200 + SPARE_CLOSED);
  for (let i = 0; i < closedRows; i++) {
    const from = clean(values.get(`x${i}.from`));
    if (!from) {
      if (clean(values.get(`x${i}.to`)) || clean(values.get(`x${i}.note`))) errors.push(`Closed period ${i + 1}: give the first day`);
      continue;
    }
    const note = clean(values.get(`x${i}.note`));
    if (!noControls(note)) errors.push(`Closed period ${i + 1}: the note must be plain text`);
    closed.push({ from, to: clean(values.get(`x${i}.to`)) || from, class: values.get(`x${i}.class`) ?? "", note });
  }

  const policy = text(localised(values, "policy", current.policy, site), 2000, "The cancellation policy");
  const holdMinutes = values.has("holdMinutes") ? number("holdMinutes") : current.holdMinutes;
  const result = seatsSchema.safeParse({ mode: values.get("mode"), ...rules, holdMinutes, policy, classes, closed });
  if (!result.success) errors.push(...explain(result.error, classes as SeatClass[], site));
  return errors.length || !result.success ? { errors: [...new Set(errors)] } : { setup: result.data, errors: [] };
}

/** The schema's complaints in the words of this screen. */
function explain(error: ZodError, sent: SeatClass[], site: SiteConfig): string[] {
  const word = (value: LText | undefined) => pick(value, site.locales.default, site.locales.default);
  return error.issues.map((issue) => {
    const [part, index, field] = issue.path;
    if (part === "classes") {
      const name = word(sent[Number(index)]?.name) || `Class ${Number(index) + 1}`;
      if (field === "time") return `${name}: give the time it starts`;
      if (field === "minutes") return `${name}: the length must be 5 to 480 minutes`;
      if (field === "seats") return `${name}: the seats must be a whole number from 1 to 500`;
      if (/advance|price|week|once|day/.test(issue.message)) return `${name}: ${issue.message}`;
      return `${name}: check the time, the length, the seats and the price`;
    }
    if (part === "holdMinutes") return "The time seats are held while the advance is paid: a whole number from 15 to 60";
    if (part === "closed") return "A closed period has a wrong date";
    const rule = RULES.find(([key]) => key === part);
    if (rule) return `${rule[1]}: a whole number from ${rule[2]} to ${rule[3]}`;
    return issue.message.replace(/^./, (first) => first.toUpperCase());
  });
}

async function editor(request: AppRequest, app: AppContext, options: { status?: number; errors?: string[]; values?: Values } = {}): Promise<AppResponse> {
  const session = request.session!;
  const site = app.website.current();
  const { setup, saved, fileChanged } = await loadSetup(app);
  const values = options.values ?? valuesOf(setup, site);
  const today = clockNow(app).date;
  const misplaced = await outOfPlace(app, setup, today, (classId, date) => classesOn(setup, date).some((c) => c.id === classId));
  const locales = site.locales.list;
  const paying = !!payerOf(app.modules);
  const named = (label: string, locale: string) => (locales.length > 1 ? `${label} (${LOCALE_NAMES[locale] ?? locale})` : label);
  const rows = count(values, "classes", MAX_SEAT_CLASSES);
  const closed = count(values, "closed", 200 + SPARE_CLOSED);
  return adminPage(app, request, {
    title: "Class times",
    status: options.status,
    main: (
      <>
        {request.query.has("saved") ? <Notice kind="ok">Saved. The classes on the website follow these settings now.</Notice> : null}
        {options.errors?.length ? <Notice kind="error">Not saved. {options.errors.slice(0, 8).join(". ")}.</Notice> : null}
        {fileChanged ? <Notice kind="warn">The website file was updated after class times were saved here. Your saved version is still used.</Notice> : null}
        {setup.classes.length ? null : <Notice kind="warn">Visitors cannot book yet: add at least one class with its time, length and seats.</Notice>}
        {misplaced.length ? (
          <Notice kind="warn">
            {misplaced.length} bookings fall on a day when the class is no longer held, in a class no longer listed, or beyond its seats. Nothing was cancelled: contact these visitors.{" "}
            {misplaced.slice(0, 10).map((r) => (
              <a key={r.id} href={`/admin/class-seats/${r.id}`}>
                {r.name}, {formatDate(r.date)} {formatTime(r.start)}.{" "}
              </a>
            ))}
          </Notice>
        ) : null}
        <form method="post" action="/admin/class-seat-setup">
          <Csrf token={session.csrf} />
          <input type="hidden" name="version" value={values.get("version") ?? fingerprint(setup)} />
          <input type="hidden" name="classes" value={rows} />
          <input type="hidden" name="closed" value={closed} />
          <fieldset>
            <legend>Rules</legend>
            <label>
              When somebody books on the website
              <select name="mode" defaultValue={values.get("mode") ?? SEAT_MODES[1]}>
                <option value="approval">Hold the seats until staff confirm them</option>
                <option value="instant">Confirm at once</option>
              </select>
            </label>
            {RULES.map(([key, label, min, max]) => (
              <label key={key}>
                {label}
                <input type="number" name={key} required min={min} max={max} defaultValue={values.get(key) ?? ""} />
              </label>
            ))}
            {paying ? (
              <label>
                Time seats are held while the advance is paid (minutes)
                <input type="number" name="holdMinutes" required min={15} max={60} defaultValue={values.get("holdMinutes") ?? ""} />
              </label>
            ) : null}
            <div className={locales.length > 1 ? "pair" : undefined}>
              {locales.map((l) => (
                <label key={l} lang={l}>
                  {named("Cancellation policy, in your own words (optional)", l)}
                  <textarea name={`policy.${l}`} rows={3} maxLength={2000} defaultValue={values.get(`policy.${l}`) ?? ""} />
                </label>
              ))}
            </div>
          </fieldset>
          {Array.from({ length: rows }, (_, i) => {
            const original = setup.classes.find((c) => c.id === values.get(`c${i}.id`));
            const chosen = values.getAll(`c${i}.day`);
            return (
              <fieldset key={i}>
                <legend>{original ? pick(original.name, site.locales.default, site.locales.default) : "Add a class (optional)"}</legend>
                <input type="hidden" name={`c${i}.id`} value={values.get(`c${i}.id`) ?? ""} />
                <div className={locales.length > 1 ? "pair" : undefined}>
                  {locales.map((l) => (
                    <label key={`n${l}`} lang={l}>
                      {named("Class name", l)}
                      <input name={`c${i}.name.${l}`} maxLength={100} defaultValue={values.get(`c${i}.name.${l}`) ?? ""} />
                    </label>
                  ))}
                  {locales.map((l) => (
                    <label key={`t${l}`} lang={l}>
                      {named("Taken by (optional)", l)}
                      <input name={`c${i}.trainer.${l}`} maxLength={100} defaultValue={values.get(`c${i}.trainer.${l}`) ?? ""} />
                    </label>
                  ))}
                </div>
                <p>Held every week on (tick the days), or once on one day (leave the days empty)</p>
                <div className="checks">
                  {WEEK.map(([day, label]) => (
                    <label key={day} className="check">
                      <input type="checkbox" name={`c${i}.day`} value={day} defaultChecked={chosen.includes(String(day))} /> {label}
                    </label>
                  ))}
                </div>
                <div className="week">
                  <div>
                    <label>
                      The one day
                      <input type="date" name={`c${i}.date`} defaultValue={values.get(`c${i}.date`) ?? ""} />
                    </label>
                    <label>
                      Starts at
                      <input type="time" name={`c${i}.time`} defaultValue={values.get(`c${i}.time`) ?? ""} />
                    </label>
                    <label>
                      Length (minutes)
                      <input type="number" name={`c${i}.minutes`} min={5} max={480} defaultValue={values.get(`c${i}.minutes`) ?? ""} />
                    </label>
                    <label>
                      Seats
                      <input type="number" name={`c${i}.seats`} min={1} max={500} defaultValue={values.get(`c${i}.seats`) ?? ""} />
                    </label>
                  </div>
                  {paying ? (
                    <div className="money">
                      <label>
                        Price of a seat ({site.business.currency}, to work out a percentage)
                        <input type="number" name={`c${i}.price`} min={0} max={10000000} defaultValue={values.get(`c${i}.price`) ?? ""} />
                      </label>
                      <label>
                        Advance online for a seat ({site.business.currency})
                        <input type="number" name={`c${i}.advanceFixed`} min={0} max={10000000} defaultValue={values.get(`c${i}.advanceFixed`) ?? ""} />
                      </label>
                      <label>
                        or advance (% of the price)
                        <input type="number" name={`c${i}.advancePercent`} min={0} max={100} defaultValue={values.get(`c${i}.advancePercent`) ?? ""} />
                      </label>
                    </div>
                  ) : null}
                </div>
                {original ? (
                  <label className="check">
                    <input type="checkbox" name={`c${i}.remove`} value="yes" defaultChecked={values.get(`c${i}.remove`) === "yes"} /> Remove this class
                  </label>
                ) : null}
              </fieldset>
            );
          })}
          <fieldset>
            <legend>Holidays and days a class is not held</legend>
            <p className="hint">Clear the first day to remove a line. Leave the last day empty for a single day. A new class can be chosen here after saving.</p>
            <div className="week closures">
              {Array.from({ length: closed }, (_, i) => (
                <div key={i}>
                  <strong>{values.get(`x${i}.from`) ? `Closed ${i + 1}` : "Add"}</strong>
                  <label>
                    First day
                    <input type="date" name={`x${i}.from`} defaultValue={values.get(`x${i}.from`) ?? ""} />
                  </label>
                  <label>
                    Last day
                    <input type="date" name={`x${i}.to`} defaultValue={values.get(`x${i}.to`) ?? ""} />
                  </label>
                  <label>
                    Which class
                    <select name={`x${i}.class`} defaultValue={values.get(`x${i}.class`) ?? ""}>
                      <option value="">Every class</option>
                      {setup.classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {pick(c.name, site.locales.default, site.locales.default)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Note (staff only)
                    <input name={`x${i}.note`} maxLength={200} defaultValue={values.get(`x${i}.note`) ?? ""} />
                  </label>
                </div>
              ))}
            </div>
          </fieldset>
          <p className="hint">Enter only real classes and your real policy. To add more classes or holidays, save and use the new empty line.</p>
          <button type="submit">Save</button>
        </form>
        {saved ? (
          <form method="post" action="/admin/class-seat-setup/reset" className="panel">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Discard everything saved on this screen and use the settings delivered with the website
            </label>
            <button type="submit" className="quiet">
              Use the delivered settings
            </button>
          </form>
        ) : null}
      </>
    ),
  });
}

async function save(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const refuse = (status: number, errors: string[]) => editor(request, app, { status, errors, values: request.form });
  if (request.form.get("version") !== fingerprint(setup)) return refuse(409, ["These settings were changed in another window after you opened the form. Copy what you need, then open the page again"]);
  const result = read(request.form, setup, app.website.current());
  if (!result.setup) return refuse(400, result.errors);
  if (fingerprint(result.setup) !== fingerprint(setup)) {
    await saveSetup(app, result.setup, request.session!.user.id);
    await audit(app.db, request.session!.user.id, "seats.setup", `${result.setup.classes.length} classes`, app.now());
  }
  return redirect("/admin/class-seat-setup?saved=1");
}

export const setupRoutes: Route[] = [
  { method: "GET", path: "/admin/class-seat-setup", access: PERMISSION, csrf: "none", description: "Class times, seats, prices and holidays", handler: (request, app) => editor(request, app) },
  { method: "POST", path: "/admin/class-seat-setup", access: PERMISSION, csrf: "session", maxBody: FORM_LIMIT, description: "Save the class settings", handler: save },
  {
    method: "POST",
    path: "/admin/class-seat-setup/reset",
    access: PERMISSION,
    csrf: "session",
    description: "Return to the delivered class settings",
    async handler(request, app) {
      if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm");
      await forgetSetup(app);
      await audit(app.db, request.session!.user.id, "seats.setup.reset", "", app.now());
      return redirect("/admin/class-seat-setup?saved=1");
    },
  },
];

