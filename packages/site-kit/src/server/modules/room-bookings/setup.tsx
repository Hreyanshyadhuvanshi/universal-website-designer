/**
 * The owner's screen for rooms: the rules, each kind of room with its guests, number and price,
 * and the nights with no bookings. Saved in the database; content/site.json is not rewritten.
 */
import type { ZodError } from "zod";
import { LOCALE_NAMES, pick } from "../../../i18n";
import { type LText, MAX_ROOM_TYPES, ROOM_MODES, type RoomType, type Rooms, roomsSchema, type SiteConfig } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { payerOf, type Route } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { formatStay } from "./clock";
import { closedFor } from "./rooms";
import { clockNow, fingerprint, forgetSetup, loadSetup, outOfPlace, saveSetup } from "./store";

const PERMISSION = "rooms.setup";
const FORM_LIMIT = 256 * 1024;
const SPARE_CLOSED = 2;
const RULES = [
  ["noticeDays", "Earliest check-in for an online booking, in days from today (0 is today)", 0, 30],
  ["cancelDays", "Visitors may cancel online until this many days before check-in", 0, 60],
  ["daysAhead", "How many days ahead a check-in can be booked", 1, 365],
  ["minNights", "Fewest nights in one booking", 1, 30],
  ["maxNights", "Most nights in one booking", 1, 60],
] as const;

type Values = URLSearchParams;

const inLanguage = (value: LText, locale: string, site: SiteConfig) => {
  if (typeof value === "string") return locale === site.locales.default ? value : "";
  return site.locales.list.length === 1 ? value[locale] || Object.values(value).find(Boolean) || "" : (value[locale] ?? "");
};

function valuesOf(setup: Rooms, site: SiteConfig): Values {
  const values = new URLSearchParams({ mode: setup.mode, holdMinutes: String(setup.holdMinutes) });
  for (const [key] of RULES) values.set(key, String(setup[key]));
  for (const locale of site.locales.list) {
    values.set(`policy.${locale}`, inLanguage(setup.policy, locale, site));
    values.set(`in.${locale}`, inLanguage(setup.checkInTime, locale, site));
    values.set(`out.${locale}`, inLanguage(setup.checkOutTime, locale, site));
  }
  setup.rooms.forEach((kind, i) => {
    values.set(`k${i}.id`, kind.id);
    for (const locale of site.locales.list) values.set(`k${i}.name.${locale}`, inLanguage(kind.name, locale, site));
    values.set(`k${i}.guests`, String(kind.guests));
    values.set(`k${i}.count`, String(kind.count));
    values.set(`k${i}.price`, kind.price ? String(kind.price) : "");
    values.set(`k${i}.advanceFixed`, kind.advanceFixed ? String(kind.advanceFixed) : "");
    values.set(`k${i}.advancePercent`, kind.advancePercent ? String(kind.advancePercent) : "");
  });
  values.set("kinds", String(Math.min(setup.rooms.length + 1, MAX_ROOM_TYPES)));
  setup.closed.forEach((closed, i) => {
    values.set(`x${i}.from`, closed.from);
    values.set(`x${i}.to`, closed.to);
    values.set(`x${i}.room`, closed.room);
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
  setup?: Rooms;
  errors: string[];
}

function read(values: Values, current: Rooms, site: SiteConfig): Read {
  const errors: string[] = [];
  const text = (value: LText, most: number, label: string) => {
    const parts = typeof value === "string" ? [value] : Object.values(value);
    if (parts.some((p) => p.length > most || !noControls(p))) errors.push(`${label} can be up to ${most} characters of plain text`);
    return value;
  };
  const number = (name: string) => (clean(values.get(name)) === "" ? Number.NaN : Number(values.get(name)));
  const rules = Object.fromEntries(RULES.map(([key]) => [key, number(key)]));
  // The money boxes are on the screen only with a payments module; a box that was not sent keeps what was saved.
  const holdMinutes = values.has("holdMinutes") ? number("holdMinutes") : current.holdMinutes;
  const whole = (name: string, kept: number | undefined) => (!values.has(name) ? (kept ?? 0) : clean(values.get(name)) ? number(name) : 0);

  const taken = new Set(current.rooms.map((k) => k.id));
  const kinds: unknown[] = [];
  const rows = count(values, "kinds", MAX_ROOM_TYPES);
  for (let i = 0; i < rows; i++) {
    const id = values.get(`k${i}.id`) ?? "";
    const original = current.rooms.find((k) => k.id === id);
    if (values.get(`k${i}.remove`) === "yes") continue;
    const name = text(localised(values, `k${i}.name`, original?.name, site), 100, "A room name");
    const named = pick(name, site.locales.default, site.locales.default);
    if (!original && !named && !clean(values.get(`k${i}.guests`)) && !clean(values.get(`k${i}.count`)) && !clean(values.get(`k${i}.price`))) continue;
    if (!named) errors.push(`Room ${i + 1}: a name is required`);
    let newId = original?.id;
    for (let n = 1; !newId; n++) if (!taken.has(`room-${n}`)) newId = `room-${n}`;
    taken.add(newId);
    kinds.push({
      id: newId,
      name,
      guests: number(`k${i}.guests`),
      count: clean(values.get(`k${i}.count`)) ? number(`k${i}.count`) : 1,
      price: clean(values.get(`k${i}.price`)) ? number(`k${i}.price`) : 0,
      advanceFixed: whole(`k${i}.advanceFixed`, original?.advanceFixed),
      advancePercent: whole(`k${i}.advancePercent`, original?.advancePercent),
    });
  }

  const closed: unknown[] = [];
  const closedRows = count(values, "closed", 200 + SPARE_CLOSED);
  for (let i = 0; i < closedRows; i++) {
    const from = clean(values.get(`x${i}.from`));
    if (!from) {
      if (clean(values.get(`x${i}.to`)) || clean(values.get(`x${i}.note`))) errors.push(`Closed period ${i + 1}: give the first night`);
      continue;
    }
    const note = clean(values.get(`x${i}.note`));
    if (!noControls(note)) errors.push(`Closed period ${i + 1}: the note must be plain text`);
    closed.push({ from, to: clean(values.get(`x${i}.to`)) || from, room: clean(values.get(`x${i}.room`)), note });
  }

  const policy = text(localised(values, "policy", current.policy, site), 2000, "The cancellation policy");
  const checkInTime = text(localised(values, "in", current.checkInTime, site), 100, "The check-in time");
  const checkOutTime = text(localised(values, "out", current.checkOutTime, site), 100, "The check-out time");
  const result = roomsSchema.safeParse({ mode: values.get("mode"), ...rules, holdMinutes, policy, checkInTime, checkOutTime, rooms: kinds, closed });
  if (!result.success) errors.push(...explain(result.error, kinds as RoomType[], site));
  return errors.length || !result.success ? { errors: [...new Set(errors)] } : { setup: result.data, errors: [] };
}

/** The schema's complaints in the words of this screen. */
function explain(error: ZodError, sent: RoomType[], site: SiteConfig): string[] {
  const word = (value: LText | undefined) => pick(value, site.locales.default, site.locales.default);
  return error.issues.map((issue) => {
    const [part, index, field] = issue.path;
    if (part === "rooms") {
      const name = word(sent[Number(index)]?.name) || `Room ${Number(index) + 1}`;
      if (field === "guests") return `${name}: the guests must be a whole number from 1 to 20`;
      if (field === "count") return `${name}: how many there are must be a whole number from 1 to 200`;
      if (field === "price") return `${name}: the price of a night must be a whole number`;
      if (field === "advanceFixed" || field === "advancePercent") return `${name}: the advance is a whole number or a percentage from 1 to 100, not both, and a percentage needs the price of a night`;
      return `${name}: ${issue.message}`;
    }
    if (part === "holdMinutes") return "The time a room is held while the advance is paid: a whole number from 15 to 60";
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
  const misplaced = await outOfPlace(app, setup, today, (r) => !!closedFor(setup, r.room_id, r.check_in, r.check_out));
  const locales = site.locales.list;
  const paying = !!payerOf(app.modules);
  const named = (label: string, locale: string) => (locales.length > 1 ? `${label} (${LOCALE_NAMES[locale] ?? locale})` : label);
  const rows = count(values, "kinds", MAX_ROOM_TYPES);
  const closed = count(values, "closed", 200 + SPARE_CLOSED);
  return adminPage(app, request, {
    title: "Room setup",
    status: options.status,
    main: (
      <>
        {request.query.has("saved") ? <Notice kind="ok">Saved. Room booking on the website follows these settings now.</Notice> : null}
        {options.errors?.length ? <Notice kind="error">Not saved. {options.errors.slice(0, 8).join(". ")}.</Notice> : null}
        {fileChanged ? <Notice kind="warn">The website file was updated after the room settings were saved here. Your saved version is still used.</Notice> : null}
        {setup.rooms.length ? null : <Notice kind="warn">Visitors cannot book yet: add at least one kind of room with the guests it holds.</Notice>}
        {misplaced.length ? (
          <Notice kind="warn">
            {misplaced.length} bookings are for a room that is no longer listed, too small for the party, or closed on those nights. Nothing was cancelled: contact these visitors.{" "}
            {misplaced.slice(0, 10).map((r) => (
              <a key={r.id} href={`/admin/room-bookings/${r.id}`}>
                {r.name}, {formatStay(r.check_in, r.check_out)}.{" "}
              </a>
            ))}
          </Notice>
        ) : null}
        <form method="post" action="/admin/room-setup">
          <Csrf token={session.csrf} />
          <input type="hidden" name="version" value={values.get("version") ?? fingerprint(setup)} />
          <input type="hidden" name="kinds" value={rows} />
          <input type="hidden" name="closed" value={closed} />
          <fieldset>
            <legend>Rules</legend>
            <label>
              When somebody books on the website
              <select name="mode" defaultValue={values.get("mode") ?? ROOM_MODES[1]}>
                <option value="approval">Hold the room until staff confirm it</option>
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
                Time a room is held while the advance is paid (minutes)
                <input type="number" name="holdMinutes" required min={15} max={60} defaultValue={values.get("holdMinutes") ?? ""} />
              </label>
            ) : null}
            <div className={locales.length > 1 ? "pair" : undefined}>
              {locales.map((l) => (
                <label key={l} lang={l}>
                  {named("Check-in time, in your own words (optional, for example from 2 pm)", l)}
                  <input name={`in.${l}`} maxLength={100} defaultValue={values.get(`in.${l}`) ?? ""} />
                </label>
              ))}
            </div>
            <div className={locales.length > 1 ? "pair" : undefined}>
              {locales.map((l) => (
                <label key={l} lang={l}>
                  {named("Check-out time, in your own words (optional, for example by 11 am)", l)}
                  <input name={`out.${l}`} maxLength={100} defaultValue={values.get(`out.${l}`) ?? ""} />
                </label>
              ))}
            </div>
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
            const original = setup.rooms.find((k) => k.id === values.get(`k${i}.id`));
            return (
              <fieldset key={i}>
                <legend>{original ? pick(original.name, site.locales.default, site.locales.default) : "Add a kind of room (optional)"}</legend>
                <input type="hidden" name={`k${i}.id`} value={values.get(`k${i}.id`) ?? ""} />
                <div className={locales.length > 1 ? "pair" : undefined}>
                  {locales.map((l) => (
                    <label key={l} lang={l}>
                      {named("Name, such as Deluxe room", l)}
                      <input name={`k${i}.name.${l}`} maxLength={100} defaultValue={values.get(`k${i}.name.${l}`) ?? ""} />
                    </label>
                  ))}
                </div>
                <div className="week">
                  <div>
                    <label>
                      Guests one room holds
                      <input type="number" name={`k${i}.guests`} min={1} max={20} defaultValue={values.get(`k${i}.guests`) ?? ""} />
                    </label>
                    <label>
                      How many such rooms
                      <input type="number" name={`k${i}.count`} min={1} max={200} defaultValue={values.get(`k${i}.count`) ?? ""} />
                    </label>
                    <label>
                      Price of one night ({site.business.currency}, optional)
                      <input type="number" name={`k${i}.price`} min={0} max={10000000} defaultValue={values.get(`k${i}.price`) ?? ""} />
                    </label>
                  </div>
                </div>
                {paying ? (
                  <div className="money">
                    <label>
                      Advance online for the booking ({site.business.currency})
                      <input type="number" name={`k${i}.advanceFixed`} min={0} max={10000000} defaultValue={values.get(`k${i}.advanceFixed`) ?? ""} />
                    </label>
                    <label>
                      or advance as a percentage of the price of the stay
                      <input type="number" name={`k${i}.advancePercent`} min={0} max={100} defaultValue={values.get(`k${i}.advancePercent`) ?? ""} />
                    </label>
                  </div>
                ) : null}
                {original ? (
                  <label className="check">
                    <input type="checkbox" name={`k${i}.remove`} value="yes" defaultChecked={values.get(`k${i}.remove`) === "yes"} /> Remove this kind of room
                  </label>
                ) : null}
              </fieldset>
            );
          })}
          <fieldset>
            <legend>Nights with no bookings</legend>
            <p className="hint">The first and the last night that are closed. Clear the first night to remove a line. Leave the last night empty for a single night.</p>
            <div className="week closures">
              {Array.from({ length: closed }, (_, i) => (
                <div key={i}>
                  <strong>{values.get(`x${i}.from`) ? `Closed ${i + 1}` : "Add"}</strong>
                  <label>
                    First night
                    <input type="date" name={`x${i}.from`} defaultValue={values.get(`x${i}.from`) ?? ""} />
                  </label>
                  <label>
                    Last night
                    <input type="date" name={`x${i}.to`} defaultValue={values.get(`x${i}.to`) ?? ""} />
                  </label>
                  <label>
                    Which rooms
                    <select name={`x${i}.room`} defaultValue={values.get(`x${i}.room`) ?? ""}>
                      <option value="">All rooms</option>
                      {setup.rooms.map((k) => (
                        <option key={k.id} value={k.id}>
                          {pick(k.name, site.locales.default, site.locales.default)}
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
          <p className="hint">Enter only your real rooms, prices and policy. To add more kinds of room or closed nights, save and use the new empty line.</p>
          <button type="submit">Save</button>
        </form>
        {saved ? (
          <form method="post" action="/admin/room-setup/reset" className="panel">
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
    await audit(app.db, request.session!.user.id, "rooms.setup", `${result.setup.rooms.length} kinds of room`, app.now());
  }
  return redirect("/admin/room-setup?saved=1");
}

export const setupRoutes: Route[] = [
  { method: "GET", path: "/admin/room-setup", access: PERMISSION, csrf: "none", description: "Rooms, prices, advance, rules and closed nights", handler: (request, app) => editor(request, app) },
  { method: "POST", path: "/admin/room-setup", access: PERMISSION, csrf: "session", maxBody: FORM_LIMIT, description: "Save the room settings", handler: save },
  {
    method: "POST",
    path: "/admin/room-setup/reset",
    access: PERMISSION,
    csrf: "session",
    description: "Return to the delivered room settings",
    async handler(request, app) {
      if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm");
      await forgetSetup(app);
      await audit(app.db, request.session!.user.id, "rooms.setup.reset", "", app.now());
      return redirect("/admin/room-setup?saved=1");
    },
  },
];
