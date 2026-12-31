/**
 * The owner's screen for tables: the rules, the opening times, each kind of table with its seats
 * and number, and the days the restaurant takes no bookings. Saved in the database;
 * content/site.json is not rewritten.
 */
import type { ZodError } from "zod";
import { LOCALE_NAMES, pick } from "../../../i18n";
import { type LText, MAX_TABLE_KINDS, type SiteConfig, TABLE_MODES, type TableKind, type Tables, tablesSchema } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { payerOf, type Route } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { formatDate, formatTime } from "./clock";
import { clockNow, fingerprint, forgetSetup, loadSetup, outOfPlace, saveSetup } from "./store";
import { closedOn } from "./tables";

const PERMISSION = "tables.setup";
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
const RANGES = [1, 2] as const;
const SPARE_CLOSED = 2;
const RULES = [
  ["stayMinutes", "How long a party keeps its table (minutes)", 15, 480],
  ["stepMinutes", "Offer a time every (minutes)", 5, 120],
  ["noticeHours", "Shortest notice for booking online (hours)", 0, 168],
  ["cancelHours", "Visitors may cancel online until this long before (hours)", 0, 168],
  ["daysAhead", "How many days ahead can be booked", 1, 90],
  ["maxGuests", "Most guests one online booking may have (bigger parties are asked to call)", 1, 50],
] as const;

type Values = URLSearchParams;

const inLanguage = (value: LText, locale: string, site: SiteConfig) => {
  if (typeof value === "string") return locale === site.locales.default ? value : "";
  return site.locales.list.length === 1 ? value[locale] || Object.values(value).find(Boolean) || "" : (value[locale] ?? "");
};

function valuesOf(setup: Tables, site: SiteConfig): Values {
  const values = new URLSearchParams({ mode: setup.mode, holdMinutes: String(setup.holdMinutes), advanceFromGuests: String(setup.advanceFromGuests) });
  for (const [key] of RULES) values.set(key, String(setup[key]));
  values.set("advanceFixed", setup.advanceFixed ? String(setup.advanceFixed) : "");
  values.set("advancePerGuest", setup.advancePerGuest ? String(setup.advancePerGuest) : "");
  for (const locale of site.locales.list) values.set(`policy.${locale}`, inLanguage(setup.policy, locale, site));
  for (const day of WEEK.map(([d]) => d)) {
    setup.hours
      .filter((h) => h.day === day)
      .sort((a, b) => a.from.localeCompare(b.from))
      .forEach((h, n) => {
        values.set(`h${day}.from${n + 1}`, h.from);
        values.set(`h${day}.to${n + 1}`, h.to);
      });
  }
  setup.tables.forEach((kind, i) => {
    values.set(`k${i}.id`, kind.id);
    for (const locale of site.locales.list) values.set(`k${i}.name.${locale}`, inLanguage(kind.name, locale, site));
    values.set(`k${i}.seats`, String(kind.seats));
    values.set(`k${i}.count`, String(kind.count));
  });
  values.set("kinds", String(Math.min(setup.tables.length + 1, MAX_TABLE_KINDS)));
  setup.closed.forEach((closed, i) => {
    values.set(`x${i}.from`, closed.from);
    values.set(`x${i}.to`, closed.to);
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
  setup?: Tables;
  errors: string[];
}

function read(values: Values, current: Tables, site: SiteConfig): Read {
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

  const hours: Tables["hours"] = [];
  for (const [day, dayName] of WEEK) {
    for (const n of RANGES) {
      const from = clean(values.get(`h${day}.from${n}`));
      const to = clean(values.get(`h${day}.to${n}`));
      if (from && to) hours.push({ day, from, to });
      else if (from || to) errors.push(`${dayName}: give both the first and the latest time`);
    }
  }

  const taken = new Set(current.tables.map((k) => k.id));
  const kinds: unknown[] = [];
  const rows = count(values, "kinds", MAX_TABLE_KINDS);
  for (let i = 0; i < rows; i++) {
    const id = values.get(`k${i}.id`) ?? "";
    const original = current.tables.find((k) => k.id === id);
    if (values.get(`k${i}.remove`) === "yes") continue;
    const name = text(localised(values, `k${i}.name`, original?.name, site), 100, "A table name");
    const named = pick(name, site.locales.default, site.locales.default);
    if (!original && !named && !clean(values.get(`k${i}.seats`)) && !clean(values.get(`k${i}.count`))) continue;
    if (!named) errors.push(`Table ${i + 1}: a name is required`);
    let newId = original?.id;
    for (let n = 1; !newId; n++) if (!taken.has(`table-${n}`)) newId = `table-${n}`;
    taken.add(newId);
    kinds.push({ id: newId, name, seats: number(`k${i}.seats`), count: clean(values.get(`k${i}.count`)) ? number(`k${i}.count`) : 1 });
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
    closed.push({ from, to: clean(values.get(`x${i}.to`)) || from, note });
  }

  const policy = text(localised(values, "policy", current.policy, site), 2000, "The cancellation policy");
  const holdMinutes = values.has("holdMinutes") ? number("holdMinutes") : current.holdMinutes;
  const advanceFromGuests = values.has("advanceFromGuests") ? (clean(values.get("advanceFromGuests")) ? number("advanceFromGuests") : 1) : current.advanceFromGuests;
  const result = tablesSchema.safeParse({
    mode: values.get("mode"),
    ...rules,
    holdMinutes,
    advanceFixed: whole("advanceFixed", current.advanceFixed),
    advancePerGuest: whole("advancePerGuest", current.advancePerGuest),
    advanceFromGuests,
    policy,
    hours,
    tables: kinds,
    closed,
  });
  if (!result.success) errors.push(...explain(result.error, kinds as TableKind[], site));
  return errors.length || !result.success ? { errors: [...new Set(errors)] } : { setup: result.data, errors: [] };
}

/** The schema's complaints in the words of this screen. */
function explain(error: ZodError, sent: TableKind[], site: SiteConfig): string[] {
  const word = (value: LText | undefined) => pick(value, site.locales.default, site.locales.default);
  return error.issues.map((issue) => {
    const [part, index, field] = issue.path;
    if (part === "tables") {
      const name = word(sent[Number(index)]?.name) || `Table ${Number(index) + 1}`;
      if (field === "seats") return `${name}: the seats must be a whole number from 1 to 50`;
      if (field === "count") return `${name}: how many there are must be a whole number from 1 to 100`;
      return `${name}: check the seats and the number of tables`;
    }
    if (part === "holdMinutes") return "The time a table is held while the advance is paid: a whole number from 15 to 60";
    if (part === "advanceFixed" || part === "advancePerGuest") return "The advance must be a whole number";
    if (part === "advanceFromGuests") return "The advance is asked from a number of guests between 1 and 50";
    if (part === "hours") return "Booking times: the latest time must not be before the first, and the two times of a day must not overlap";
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
  const misplaced = await outOfPlace(app, setup, today, (date) => !!closedOn(setup, date));
  const locales = site.locales.list;
  const paying = !!payerOf(app.modules);
  const named = (label: string, locale: string) => (locales.length > 1 ? `${label} (${LOCALE_NAMES[locale] ?? locale})` : label);
  const rows = count(values, "kinds", MAX_TABLE_KINDS);
  const closed = count(values, "closed", 200 + SPARE_CLOSED);
  return adminPage(app, request, {
    title: "Table setup",
    status: options.status,
    main: (
      <>
        {request.query.has("saved") ? <Notice kind="ok">Saved. Table booking on the website follows these settings now.</Notice> : null}
        {options.errors?.length ? <Notice kind="error">Not saved. {options.errors.slice(0, 8).join(". ")}.</Notice> : null}
        {fileChanged ? <Notice kind="warn">The website file was updated after the table settings were saved here. Your saved version is still used.</Notice> : null}
        {setup.tables.length && setup.hours.length ? null : <Notice kind="warn">Visitors cannot book yet: add at least one kind of table with its seats, and the times of at least one day.</Notice>}
        {misplaced.length ? (
          <Notice kind="warn">
            {misplaced.length} bookings fall on a closed day, at a table that is no longer listed or too small for the party. Nothing was cancelled: contact these visitors.{" "}
            {misplaced.slice(0, 10).map((r) => (
              <a key={r.id} href={`/admin/table-bookings/${r.id}`}>
                {r.name}, {formatDate(r.date)} {formatTime(r.start)}.{" "}
              </a>
            ))}
          </Notice>
        ) : null}
        <form method="post" action="/admin/table-setup">
          <Csrf token={session.csrf} />
          <input type="hidden" name="version" value={values.get("version") ?? fingerprint(setup)} />
          <input type="hidden" name="kinds" value={rows} />
          <input type="hidden" name="closed" value={closed} />
          <fieldset>
            <legend>Rules</legend>
            <label>
              When somebody books on the website
              <select name="mode" defaultValue={values.get("mode") ?? TABLE_MODES[1]}>
                <option value="approval">Hold the table until staff confirm it</option>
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
              <>
                <label>
                  Time a table is held while the advance is paid (minutes)
                  <input type="number" name="holdMinutes" required min={15} max={60} defaultValue={values.get("holdMinutes") ?? ""} />
                </label>
                <div className="money">
                  <label>
                    Advance online for the booking ({site.business.currency})
                    <input type="number" name="advanceFixed" min={0} max={10000000} defaultValue={values.get("advanceFixed") ?? ""} />
                  </label>
                  <label>
                    or advance for each guest ({site.business.currency})
                    <input type="number" name="advancePerGuest" min={0} max={1000000} defaultValue={values.get("advancePerGuest") ?? ""} />
                  </label>
                  <label>
                    Ask the advance only from this many guests
                    <input type="number" name="advanceFromGuests" min={1} max={50} defaultValue={values.get("advanceFromGuests") ?? ""} />
                  </label>
                </div>
              </>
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
          <fieldset>
            <legend>When tables can be booked</legend>
            <p className="hint">First time and latest time a party may arrive, for each day. Leave a day empty when you take no bookings. A second line is for an evening after a break.</p>
            <div className="week">
              {WEEK.map(([day, dayName]) => (
                <div key={day}>
                  <strong>{dayName}</strong>
                  {RANGES.flatMap((n) =>
                    (["from", "to"] as const).map((end) => (
                      <label key={`${end}${n}`}>
                        {end === "from" ? "First" : "Latest"}
                        <input type="time" name={`h${day}.${end}${n}`} aria-label={`${dayName}, ${n === 1 ? "first" : "second"} time, ${end === "from" ? "first arrival" : "latest arrival"}`} defaultValue={values.get(`h${day}.${end}${n}`) ?? ""} />
                      </label>
                    )),
                  )}
                </div>
              ))}
            </div>
          </fieldset>
          {Array.from({ length: rows }, (_, i) => {
            const original = setup.tables.find((k) => k.id === values.get(`k${i}.id`));
            return (
              <fieldset key={i}>
                <legend>{original ? pick(original.name, site.locales.default, site.locales.default) : "Add a kind of table (optional)"}</legend>
                <input type="hidden" name={`k${i}.id`} value={values.get(`k${i}.id`) ?? ""} />
                <div className={locales.length > 1 ? "pair" : undefined}>
                  {locales.map((l) => (
                    <label key={l} lang={l}>
                      {named("Name, such as Table for two", l)}
                      <input name={`k${i}.name.${l}`} maxLength={100} defaultValue={values.get(`k${i}.name.${l}`) ?? ""} />
                    </label>
                  ))}
                </div>
                <div className="week">
                  <div>
                    <label>
                      Guests at one table
                      <input type="number" name={`k${i}.seats`} min={1} max={50} defaultValue={values.get(`k${i}.seats`) ?? ""} />
                    </label>
                    <label>
                      How many such tables
                      <input type="number" name={`k${i}.count`} min={1} max={100} defaultValue={values.get(`k${i}.count`) ?? ""} />
                    </label>
                  </div>
                </div>
                {original ? (
                  <label className="check">
                    <input type="checkbox" name={`k${i}.remove`} value="yes" defaultChecked={values.get(`k${i}.remove`) === "yes"} /> Remove this kind of table
                  </label>
                ) : null}
              </fieldset>
            );
          })}
          <fieldset>
            <legend>Days with no bookings</legend>
            <p className="hint">Clear the first day to remove a line. Leave the last day empty for a single day.</p>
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
                    Note (staff only)
                    <input name={`x${i}.note`} maxLength={200} defaultValue={values.get(`x${i}.note`) ?? ""} />
                  </label>
                </div>
              ))}
            </div>
          </fieldset>
          <p className="hint">Enter only your real tables, times and policy. To add more kinds of table or closed days, save and use the new empty line.</p>
          <button type="submit">Save</button>
        </form>
        {saved ? (
          <form method="post" action="/admin/table-setup/reset" className="panel">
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
    await audit(app.db, request.session!.user.id, "tables.setup", `${result.setup.tables.length} kinds of table`, app.now());
  }
  return redirect("/admin/table-setup?saved=1");
}

export const setupRoutes: Route[] = [
  { method: "GET", path: "/admin/table-setup", access: PERMISSION, csrf: "none", description: "Tables, opening times, advance and closed days", handler: (request, app) => editor(request, app) },
  { method: "POST", path: "/admin/table-setup", access: PERMISSION, csrf: "session", maxBody: FORM_LIMIT, description: "Save the table settings", handler: save },
  {
    method: "POST",
    path: "/admin/table-setup/reset",
    access: PERMISSION,
    csrf: "session",
    description: "Return to the delivered table settings",
    async handler(request, app) {
      if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm");
      await forgetSetup(app);
      await audit(app.db, request.session!.user.id, "tables.setup.reset", "", app.now());
      return redirect("/admin/table-setup?saved=1");
    },
  },
];
