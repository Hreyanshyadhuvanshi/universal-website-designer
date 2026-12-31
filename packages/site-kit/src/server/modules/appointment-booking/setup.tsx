/**
 * The owner's screen for booking times: rules, how long each service takes, who takes
 * bookings and when, and holidays. Saved in the database; content/site.json is not rewritten.
 */
import type { ZodError } from "zod";
import { LOCALE_NAMES, pick } from "../../../i18n";
import { type Booking, BOOKING_MODES, bookingSchema, type LText, MAX_BOOKING_PEOPLE, MAX_RANGES_PER_DAY, type SiteConfig } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { payerOf, type Route } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { formatDate, formatTime } from "./format";
import { type BookingRow, clockNow, fingerprint, forgetSetup, loadSetup, outOfPlace, saveSetup } from "./store";

const PERMISSION = "bookings.setup";
const FORM_LIMIT = 256 * 1024;
const WEEK = [
  [1, "Monday"],
  [2, "Tuesday"],
  [3, "Wednesday"],
  [4, "Thursday"],
  [5, "Friday"],
  [6, "Saturday"],
  [0, "Sunday"],
] as const;
const RANGES = Array.from({ length: MAX_RANGES_PER_DAY }, (_, i) => i + 1);
const SPARE_CLOSED = 2;
const RULES = [
  ["stepMinutes", "Offer a time every (minutes)", 5, 120],
  ["noticeHours", "Shortest notice for booking online (hours)", 0, 168],
  ["cancelHours", "Visitors may cancel online until this long before (hours)", 0, 168],
  ["daysAhead", "How many days ahead can be booked", 1, 180],
] as const;

/** What the form shows, as typed: either the saved setup or what was just sent. */
type Values = URLSearchParams;

const inLanguage = (value: LText, locale: string, site: SiteConfig) => {
  if (typeof value === "string") return locale === site.locales.default ? value : "";
  return site.locales.list.length === 1 ? value[locale] || Object.values(value).find(Boolean) || "" : (value[locale] ?? "");
};

function valuesOf(setup: Booking, site: SiteConfig): Values {
  const values = new URLSearchParams({ mode: setup.mode });
  for (const [key] of RULES) values.set(key, String(setup[key]));
  for (const locale of site.locales.list) values.set(`policy.${locale}`, inLanguage(setup.policy, locale, site));
  for (const offer of setup.services) {
    values.set(`s.${offer.service}.on`, "yes");
    values.set(`s.${offer.service}.minutes`, String(offer.minutes));
    values.set(`s.${offer.service}.buffer`, String(offer.buffer));
    values.set(`s.${offer.service}.price`, offer.price ? String(offer.price) : "");
    values.set(`s.${offer.service}.advanceFixed`, offer.advanceFixed ? String(offer.advanceFixed) : "");
    values.set(`s.${offer.service}.advancePercent`, offer.advancePercent ? String(offer.advancePercent) : "");
  }
  values.set("holdMinutes", String(setup.holdMinutes));
  setup.people.forEach((person, i) => {
    values.set(`p${i}.id`, person.id);
    for (const locale of site.locales.list) values.set(`p${i}.name.${locale}`, inLanguage(person.name, locale, site));
    for (const service of person.services) values.append(`p${i}.service`, service);
    for (const [day] of WEEK) {
      person.hours
        .filter((h) => h.day === day)
        .sort((a, b) => a.from.localeCompare(b.from))
        .forEach((h, n) => {
          values.set(`p${i}.h${day}.from${n + 1}`, h.from);
          values.set(`p${i}.h${day}.to${n + 1}`, h.to);
        });
    }
  });
  values.set("people", String(Math.min(setup.people.length + 1, MAX_BOOKING_PEOPLE)));
  setup.closed.forEach((closed, i) => {
    values.set(`c${i}.from`, closed.from);
    values.set(`c${i}.to`, closed.to);
    values.set(`c${i}.person`, closed.person);
    values.set(`c${i}.note`, closed.note);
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
  setup?: Booking;
  errors: string[];
}

function read(values: Values, current: Booking, site: SiteConfig): Read {
  const errors: string[] = [];
  const text = (value: LText, most: number, label: string) => {
    const parts = typeof value === "string" ? [value] : Object.values(value);
    if (parts.some((p) => p.length > most || !noControls(p))) errors.push(`${label} can be up to ${most} characters of plain text`);
    return value;
  };
  const number = (name: string) => (clean(values.get(name)) === "" ? Number.NaN : Number(values.get(name)));
  const rules = Object.fromEntries(RULES.map(([key]) => [key, number(key)]));

  // The advance boxes are on the screen only with a payments module; a box that was not sent keeps what was saved.
  const whole = (name: string, kept: number) => (!values.has(name) ? kept : clean(values.get(name)) ? number(name) : 0);
  const services = site.content.services.flatMap((s) => {
    if (values.get(`s.${s.id}.on`) !== "yes") return [];
    const kept = current.services.find((o) => o.service === s.id);
    const money = { price: whole(`s.${s.id}.price`, kept?.price ?? 0), advanceFixed: whole(`s.${s.id}.advanceFixed`, kept?.advanceFixed ?? 0), advancePercent: whole(`s.${s.id}.advancePercent`, kept?.advancePercent ?? 0) };
    return [{ service: s.id, minutes: number(`s.${s.id}.minutes`), buffer: clean(values.get(`s.${s.id}.buffer`)) ? number(`s.${s.id}.buffer`) : 0, ...money }];
  });
  const known = new Set(site.content.services.map((s) => s.id));

  const taken = new Set(current.people.map((p) => p.id));
  const people: unknown[] = [];
  const rows = count(values, "people", MAX_BOOKING_PEOPLE);
  for (let i = 0; i < rows; i++) {
    const id = values.get(`p${i}.id`) ?? "";
    const original = current.people.find((p) => p.id === id);
    if (values.get(`p${i}.remove`) === "yes") continue;
    const name = text(localised(values, `p${i}.name`, original?.name, site), 100, "A name");
    const hours: Booking["people"][number]["hours"] = [];
    for (const [day, dayName] of WEEK) {
      for (const n of RANGES) {
        const from = clean(values.get(`p${i}.h${day}.from${n}`));
        const to = clean(values.get(`p${i}.h${day}.to${n}`));
        if (from && to) hours.push({ day, from, to });
        else if (from || to) errors.push(`${pick(name, site.locales.default, site.locales.default) || `Person ${i + 1}`}, ${dayName}: give both the start and the end`);
      }
    }
    // Services since removed from the website stay listed, so a limit never silently widens to everything.
    const chosen = [...values.getAll(`p${i}.service`).filter((s) => known.has(s)), ...(original?.services.filter((s) => !known.has(s)) ?? [])];
    const named = pick(name, site.locales.default, site.locales.default);
    if (!original && !named && !hours.length && !chosen.length) continue;
    if (!named) errors.push(`Person ${i + 1}: a name is required`);
    let newId = original?.id;
    for (let n = 1; !newId; n++) if (!taken.has(`person-${n}`)) newId = `person-${n}`;
    taken.add(newId);
    people.push({ id: newId, name, services: chosen, hours });
  }

  const closed: unknown[] = [];
  const closedRows = count(values, "closed", 200 + SPARE_CLOSED);
  for (let i = 0; i < closedRows; i++) {
    const from = clean(values.get(`c${i}.from`));
    if (!from) {
      if (clean(values.get(`c${i}.to`)) || clean(values.get(`c${i}.note`))) errors.push(`Closed period ${i + 1}: give the first day`);
      continue;
    }
    const note = clean(values.get(`c${i}.note`));
    if (!noControls(note)) errors.push(`Closed period ${i + 1}: the note must be plain text`);
    closed.push({ from, to: clean(values.get(`c${i}.to`)) || from, person: values.get(`c${i}.person`) ?? "", note });
  }

  const policy = text(localised(values, "policy", current.policy, site), 2000, "The cancellation policy");
  const holdMinutes = values.has("holdMinutes") ? number("holdMinutes") : current.holdMinutes;
  const result = bookingSchema.safeParse({ mode: values.get("mode"), ...rules, holdMinutes, policy, services, people, closed });
  if (!result.success) errors.push(...explain(result.error, { services, people: people as Booking["people"] }, site));
  return errors.length || !result.success ? { errors: [...new Set(errors)] } : { setup: result.data, errors: [] };
}

/** The schema's complaints in the words of this screen. */
function explain(error: ZodError, sent: { services: { service: string }[]; people: Booking["people"] }, site: SiteConfig): string[] {
  const word = (value: LText | undefined) => pick(value, site.locales.default, site.locales.default);
  const person = (id: string) => word(sent.people.find((p) => p.id === id)?.name) || "a person";
  return error.issues.map((issue) => {
    const [part, index] = issue.path;
    if (part === "services") {
      const name = word(site.content.services.find((s) => s.id === sent.services[Number(index)]?.service)?.name);
      if (/advance|price/.test(issue.message)) return `${name}: ${issue.message}`;
      return `${name}: the length must be 5 to 480 minutes and the gap 0 to 240; price and advance are whole numbers`;
    }
    if (part === "holdMinutes") return "The time a visit is held while the advance is paid: a whole number from 15 to 60";
    if (part === "people") return `${word(sent.people[Number(index)]?.name) || "A person"}: check the working times`;
    if (part === "closed") return "A closed period has a wrong date";
    const rule = RULES.find(([key]) => key === part);
    if (rule) return `${rule[1]}: a whole number from ${rule[2]} to ${rule[3]}`;
    return issue.message.replace(/person-\d+/g, person).replace(/^./, (first) => first.toUpperCase());
  });
}

async function editor(request: AppRequest, app: AppContext, options: { status?: number; errors?: string[]; values?: Values; moved?: BookingRow[] } = {}): Promise<AppResponse> {
  const session = request.session!;
  const site = app.website.current();
  const { setup, saved, fileChanged } = await loadSetup(app);
  const values = options.values ?? valuesOf(setup, site);
  const today = clockNow(app).date;
  const misplaced = await outOfPlace(app, setup, today);
  const locales = site.locales.list;
  const paying = !!payerOf(app.modules);
  const word = (value: LText) => pick(value, site.locales.default, site.locales.default);
  const named = (label: string, locale: string) => (locales.length > 1 ? `${label} (${LOCALE_NAMES[locale] ?? locale})` : label);
  const people = count(values, "people", MAX_BOOKING_PEOPLE);
  const closed = count(values, "closed", 200 + SPARE_CLOSED);
  return adminPage(app, request, {
    title: "Booking times",
    status: options.status,
    main: (
      <>
        {request.query.has("saved") ? <Notice kind="ok">Saved. Free times on the website follow these settings now.</Notice> : null}
        {options.errors?.length ? <Notice kind="error">Not saved. {options.errors.slice(0, 8).join(". ")}.</Notice> : null}
        {fileChanged ? <Notice kind="warn">The website file was updated after booking times were saved here. Your saved version is still used.</Notice> : null}
        {!setup.services.length || !setup.people.some((p) => p.hours.length) ? <Notice kind="warn">Visitors cannot book yet: give at least one service a length and one person working times.</Notice> : null}
        {misplaced.length ? (
          <Notice kind="warn">
            {misplaced.length} booked appointments fall on a closed day or with a person no longer listed. Nothing was cancelled: contact these visitors.{" "}
            {misplaced.slice(0, 10).map((r) => (
              <a key={r.id} href={`/admin/appointment-bookings/${r.id}`}>
                {r.name}, {formatDate(r.date)} {formatTime(r.start)}.{" "}
              </a>
            ))}
          </Notice>
        ) : null}
        <form method="post" action="/admin/booking-setup">
          <Csrf token={session.csrf} />
          <input type="hidden" name="version" value={values.get("version") ?? fingerprint(setup)} />
          <input type="hidden" name="people" value={people} />
          <input type="hidden" name="closed" value={closed} />
          <fieldset>
            <legend>Rules</legend>
            <label>
              When somebody books on the website
              <select name="mode" defaultValue={values.get("mode") ?? BOOKING_MODES[0]}>
                <option value="approval">Hold the time until staff confirm it</option>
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
                Time a visit is held while the advance is paid (minutes)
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
          <fieldset>
            <legend>Services that can be booked</legend>
            {site.content.services.length ? null : <p>Add services under Content first.</p>}
            <div className="week">
              {site.content.services.map((s) => (
                <div key={s.id}>
                  <strong>{word(s.name)}</strong>
                  <label className="check">
                    <input type="checkbox" name={`s.${s.id}.on`} value="yes" defaultChecked={values.get(`s.${s.id}.on`) === "yes"} /> Bookable
                  </label>
                  <label>
                    Length (minutes)
                    <input type="number" name={`s.${s.id}.minutes`} min={5} max={480} defaultValue={values.get(`s.${s.id}.minutes`) ?? ""} />
                  </label>
                  <label>
                    Gap after (minutes)
                    <input type="number" name={`s.${s.id}.buffer`} min={0} max={240} defaultValue={values.get(`s.${s.id}.buffer`) ?? ""} />
                  </label>
                  {paying ? (
                    <div className="money">
                      <label>
                        Price ({site.business.currency}, to work out a percentage)
                        <input type="number" name={`s.${s.id}.price`} min={0} max={10000000} defaultValue={values.get(`s.${s.id}.price`) ?? ""} />
                      </label>
                      <label>
                        Advance online ({site.business.currency})
                        <input type="number" name={`s.${s.id}.advanceFixed`} min={0} max={10000000} defaultValue={values.get(`s.${s.id}.advanceFixed`) ?? ""} />
                      </label>
                      <label>
                        or advance (% of price)
                        <input type="number" name={`s.${s.id}.advancePercent`} min={0} max={100} defaultValue={values.get(`s.${s.id}.advancePercent`) ?? ""} />
                      </label>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </fieldset>
          {Array.from({ length: people }, (_, i) => {
            const original = setup.people.find((p) => p.id === values.get(`p${i}.id`));
            return (
              <fieldset key={i}>
                <legend>{original ? word(original.name) : "Add a person who takes appointments (optional)"}</legend>
                <input type="hidden" name={`p${i}.id`} value={values.get(`p${i}.id`) ?? ""} />
                <div className={locales.length > 1 ? "pair" : undefined}>
                  {locales.map((l) => (
                    <label key={l} lang={l}>
                      {named("Name", l)}
                      <input name={`p${i}.name.${l}`} maxLength={100} defaultValue={values.get(`p${i}.name.${l}`) ?? ""} />
                    </label>
                  ))}
                </div>
                <p>Services this person does (tick none for all of them)</p>
                <div className="checks">
                  {site.content.services.map((s) => (
                    <label key={s.id} className="check">
                      <input type="checkbox" name={`p${i}.service`} value={s.id} defaultChecked={values.getAll(`p${i}.service`).includes(s.id)} /> {word(s.name)}
                    </label>
                  ))}
                </div>
                <p>Working times. Leave a day empty when not working; a break is the gap between the two.</p>
                <div className="week">
                  {WEEK.map(([day, dayName]) => (
                    <div key={day}>
                      <strong>{dayName}</strong>
                      {RANGES.flatMap((n) =>
                        (["from", "to"] as const).map((end) => (
                          <label key={`${end}${n}`}>
                            {end === "from" ? "From" : "To"}
                            <input type="time" name={`p${i}.h${day}.${end}${n}`} aria-label={`${dayName}, ${n === 1 ? "first" : "second"} time, ${end}`} defaultValue={values.get(`p${i}.h${day}.${end}${n}`) ?? ""} />
                          </label>
                        )),
                      )}
                    </div>
                  ))}
                </div>
                {original ? (
                  <label className="check">
                    <input type="checkbox" name={`p${i}.remove`} value="yes" defaultChecked={values.get(`p${i}.remove`) === "yes"} /> Remove this person
                  </label>
                ) : null}
              </fieldset>
            );
          })}
          <fieldset>
            <legend>Holidays and leave</legend>
            <p className="hint">Clear the first day to remove a line. Leave the last day empty for a single day. A new person can be chosen here after saving.</p>
            <div className="week closures">
              {Array.from({ length: closed }, (_, i) => (
                <div key={i}>
                  <strong>{values.get(`c${i}.from`) ? `Closed ${i + 1}` : "Add"}</strong>
                  <label>
                    First day
                    <input type="date" name={`c${i}.from`} defaultValue={values.get(`c${i}.from`) ?? ""} />
                  </label>
                  <label>
                    Last day
                    <input type="date" name={`c${i}.to`} defaultValue={values.get(`c${i}.to`) ?? ""} />
                  </label>
                  <label>
                    Who
                    <select name={`c${i}.person`} defaultValue={values.get(`c${i}.person`) ?? ""}>
                      <option value="">The whole business</option>
                      {setup.people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {word(p.name)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Note (staff only)
                    <input name={`c${i}.note`} maxLength={200} defaultValue={values.get(`c${i}.note`) ?? ""} />
                  </label>
                </div>
              ))}
            </div>
          </fieldset>
          <p className="hint">Enter only real times and your real policy. To add more people or holidays, save and use the new empty line.</p>
          <button type="submit">Save</button>
        </form>
        {saved ? (
          <form method="post" action="/admin/booking-setup/reset" className="panel">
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
    await audit(app.db, request.session!.user.id, "booking.setup", `${result.setup.people.length} people, ${result.setup.services.length} services`, app.now());
  }
  return redirect("/admin/booking-setup?saved=1");
}

export const setupRoutes: Route[] = [
  { method: "GET", path: "/admin/booking-setup", access: PERMISSION, csrf: "none", description: "Booking rules, service lengths, working times and holidays", handler: (request, app) => editor(request, app) },
  { method: "POST", path: "/admin/booking-setup", access: PERMISSION, csrf: "session", maxBody: FORM_LIMIT, description: "Save the booking settings", handler: save },
  {
    method: "POST",
    path: "/admin/booking-setup/reset",
    access: PERMISSION,
    csrf: "session",
    description: "Return to the delivered booking settings",
    async handler(request, app) {
      if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm");
      await forgetSetup(app);
      await audit(app.db, request.session!.user.id, "booking.setup.reset", "", app.now());
      return redirect("/admin/booking-setup?saved=1");
    },
  },
];
