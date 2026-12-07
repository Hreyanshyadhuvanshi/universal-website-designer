/**
 * The visitor's side of room booking: choose check-in, check-out and the number of guests, pick
 * one of the rooms that are free, then see or cancel the booking through a private address.
 * Plain forms and links, no script.
 */
import { z } from "zod";
import { sentenceEnd } from "../../../i18n";
import type { RenderContext } from "../../../context";
import type { UiKey } from "../../../i18n";
import { DirectContact } from "../../../parts";
import { emailSchema, type Rooms, phoneSchema, type SiteConfig } from "../../../schema";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, payerOf, type Route } from "../../contract";
import { addDays, formatMoney, isDate, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit, newToken } from "../../security";
import { busyPage, visitorPage } from "../../views";
import { formatDate, formatTime, nightsBetween, wallClock } from "./clock";
import { SOURCE } from "./notices";
import { describe, holdUntil, payBefore, release } from "./paying";
import { advanceOf, available, closedFor, freeUnits, kindOf, mostGuests, nightsOk, totalOf } from "./rooms";
import { busyBetween, clockNow, loadSetup, namer, OPEN, openForPhone, remember, type RoomRow, setStatus, takeRoom } from "./store";

const HOUR = 3_600_000;
const FIELDS = ["name", "phone", "email", "room", "dates", "guests", "consent"] as const;
type FieldName = (typeof FIELDS)[number];
type Values = Record<FieldName, string> & { whatsapp?: string; note?: string };
type Errors = Partial<Record<FieldName, boolean>>;
const MESSAGES: Record<FieldName, UiKey> = { name: "errName", phone: "errPhone", email: "errEmail", room: "roomsChoose", dates: "roomsBadDates", guests: "roomsBadDates", consent: "errConsent" };

const visitorSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  room: z.string().regex(/^[a-z0-9-]{1,40}$/),
  guests: z.string().regex(/^\d{1,2}$/).transform(Number),
  note: oneLine(200),
  consent: z.literal("yes"),
});

export function limits(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "ROOMS_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "ROOMS_TOTAL_PER_HOUR", 1, 100_000),
    perPhone: envNumber(app.config, "ROOMS_MAX_PER_PHONE", 1, 100),
  };
}

/** The ways of writing to visitors that the business uses; none without the messages module */
export const channelsFor = async (app: AppContext) => (await messengerOf(app.modules)?.offers(app, SOURCE)) ?? { email: false, whatsapp: false };

const language = (site: SiteConfig, asked: string) => (site.locales.list.includes(asked) ? asked : site.locales.default);

/** The first and last check-in day open to booking: the notice days are counted from today. */
export function openPeriod(app: AppContext, setup: Rooms) {
  const now = clockNow(app);
  return { today: now.date, first: addDays(now.date, setup.noticeDays), last: addDays(now.date, setup.daysAhead) };
}

function page(app: AppContext, locale: string, title: UiKey, body: (ctx: RenderContext) => React.ReactNode, status = 200): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className="section rooms roombox">
        <div className="wrap">
          <div className="flow">
            <h1>{ctx.ui(title)}</h1>
            {body(ctx)}
          </div>
        </div>
      </section>
    ),
    status,
  );
}

const closedPage = (app: AppContext, locale: string, text: UiKey, status = 200) =>
  page(
    app,
    locale,
    "roomsTitle",
    (ctx) => (
      <div className="box">
        <p>{ctx.ui(text)}</p>
        <DirectContact ctx={ctx} message={ctx.ui("roomsWa")} />
      </div>
    ),
    status,
  );

/** What a visitor pays in advance for this stay; 0 when nothing is asked or no payment account is set up. */
const advanceNow = (app: AppContext, kind: Parameters<typeof advanceOf>[0], nights: number) => (payerOf(app.modules)?.ready(app) ? advanceOf(kind, nights) : 0);

interface Asked {
  checkIn: string;
  checkOut: string;
  guests: string;
}

interface Problem {
  values?: Values;
  errors?: Errors;
  taken?: boolean;
  status?: number;
}

/** The stay as asked, when it is a stay the business accepts: otherwise why not. */
function stayOf(app: AppContext, setup: Rooms, asked: Asked): { checkIn: string; checkOut: string; nights: number } | null {
  const period = openPeriod(app, setup);
  if (!isDate(asked.checkIn) || !isDate(asked.checkOut)) return null;
  if (asked.checkIn < period.first || asked.checkIn > period.last || asked.checkOut <= asked.checkIn) return null;
  if (!nightsOk(setup, asked.checkIn, asked.checkOut)) return null;
  return { checkIn: asked.checkIn, checkOut: asked.checkOut, nights: nightsBetween(asked.checkIn, asked.checkOut) };
}

async function show(app: AppContext, locale: string, asked: Asked, problem: Problem = {}): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const largest = mostGuests(setup);
  if (!largest) return closedPage(app, locale, "roomsNone", problem.status ?? 200);
  const period = openPeriod(app, setup);
  const wantedGuests = Math.trunc(Number(asked.guests)) || Math.min(2, largest);
  const tooMany = wantedGuests > largest || wantedGuests < 1;
  const guests = tooMany ? 0 : wantedGuests;
  const asking = Boolean(asked.checkIn || asked.checkOut);
  const stay = guests ? stayOf(app, setup, asked) : null;
  const rooms = stay ? available(setup, await busyBetween(app, stay.checkIn, stay.checkOut), guests, stay.checkIn, stay.checkOut) : [];
  const channels = await channelsFor(app);
  const payer = payerOf(app.modules);
  const { values, errors } = problem;
  const currency = payer?.currency(app) ?? "INR";

  return page(
    app,
    locale,
    "roomsTitle",
    (ctx) => {
      const field = (name: "name" | "phone" | "email", label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
        <label>
          {ctx.ui(label)}
          <input name={name} defaultValue={values?.[name]} aria-invalid={errors?.[name] ? true : undefined} {...props} />
          {problemOf(ctx, name, errors)}
        </label>
      );
      const chosen = values?.room ?? "";
      const advance = (kind: (typeof rooms)[number]["kind"]) => (stay ? advanceNow(app, kind, stay.nights) : 0);
      return (
        <>
          <p>{ctx.ui("roomsIntro")}</p>
          {problem.taken ? (
            <p className="warning" role="alert">
              {ctx.ui("roomsTaken")}
            </p>
          ) : null}
          <form action={ctx.pathUrl("rooms")} method="get" className="box">
            <input type="hidden" name="lang" value={ctx.locale} />
            <div className="two">
              <label>
                {ctx.ui("travelCheckIn")}
                <input name="checkin" type="date" required min={period.first} max={period.last} defaultValue={asked.checkIn} />
              </label>
              <label>
                {ctx.ui("travelCheckOut")}
                <input name="checkout" type="date" required min={addDays(period.first, setup.minNights)} defaultValue={asked.checkOut} />
              </label>
            </div>
            <label>
              {ctx.ui("roomsGuests")}
              <input name="guests" type="number" min={1} max={largest} required defaultValue={wantedGuests > 0 ? wantedGuests : ""} />
            </label>
            <button className="btn btn-ghost" type="submit">
              {ctx.ui("roomsShow")}
            </button>
          </form>
          {tooMany ? (
            <div className="box">
              <p>{ctx.ui("roomsLarge")}</p>
              <DirectContact ctx={ctx} message={ctx.ui("roomsWa")} />
            </div>
          ) : asking && !stay ? (
            <p role="alert">{ctx.ui("roomsBadDates")}</p>
          ) : stay && !rooms.length ? (
            <p>{ctx.ui("roomsNoRooms")}</p>
          ) : stay ? (
            <div className="box">
              <form action={ctx.pathUrl("rooms/book")} method="post">
                <fieldset>
                  <legend>
                    {ctx.ui("roomsChoose")}: {formatDate(stay.checkIn, ctx.locale)} – {formatDate(stay.checkOut, ctx.locale)} · {stay.nights} {ctx.ui(stay.nights === 1 ? "roomsNight" : "roomsNights")}
                  </legend>
                  <div className="classes rooms-list">
                    {rooms.map(({ kind }) => (
                      <label key={kind.id}>
                        <input type="radio" name="room" value={kind.id} required defaultChecked={chosen === kind.id} />
                        <span className="card">
                          <strong>{ctx.t(kind.name)}</strong>
                          <span>
                            {ctx.ui("roomsUpTo")} {kind.guests} {ctx.ui("roomsGuestsWord")}
                          </span>
                          {kind.price ? (
                            <span>
                              {formatMoney(kind.price * 100, currency, ctx.locale)} {ctx.ui("roomsPerNight")} · {ctx.ui("roomsTotal")}: {formatMoney(totalOf(kind, stay.nights), currency, ctx.locale)}
                            </span>
                          ) : null}
                          {advance(kind) ? (
                            <span>
                              {ctx.ui("bookAdvance")}: {formatMoney(advance(kind), currency, ctx.locale)}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    ))}
                  </div>
                  {problemOf(ctx, "room", errors)}
                </fieldset>
                <input type="hidden" name="guests" value={guests} />
                <input type="hidden" name="checkin" value={stay.checkIn} />
                <input type="hidden" name="checkout" value={stay.checkOut} />
                {field("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
                <div className="two">
                  {field("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
                  {field("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
                </div>
                <label>
                  {ctx.ui("roomsNote")}
                  <input name="note" maxLength={200} defaultValue={values?.note} />
                </label>
                {channels.email ? <p>{ctx.ui("roomsUpdates")}</p> : null}
                {channels.whatsapp ? (
                  <label className="consent">
                    <input type="checkbox" name="whatsapp" value="yes" defaultChecked={values?.whatsapp === "yes"} />
                    <span>{ctx.ui("roomsWaUpdates")}</span>
                  </label>
                ) : null}
                <input type="hidden" name="locale" value={ctx.locale} />
                {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
                <div className="sr-only" aria-hidden="true">
                  <input name="company_url" tabIndex={-1} autoComplete="off" />
                </div>
                <p>{ctx.ui(setup.mode === "instant" ? "roomsInstantNote" : "roomsApprovalNote")}</p>
                {rooms.some(({ kind }) => advance(kind)) ? (
                  <p>
                    {ctx.ui("bookAdvanceNote")} {setup.holdMinutes} {ctx.ui("bookMinutes")}
                    {sentenceEnd(ctx.locale)}
                  </p>
                ) : null}
                <Details ctx={ctx} setup={setup} />
                <Policy ctx={ctx} setup={setup} />
                <label className="consent">
                  <input type="checkbox" name="consent" value="yes" required defaultChecked={values?.consent === "yes"} aria-invalid={errors?.consent ? true : undefined} />
                  <span>{ctx.ui("apptConsent")}</span>
                </label>
                {problemOf(ctx, "consent", errors)}
                <button className="btn btn-solid" type="submit">
                  {ctx.ui("roomsSend")}
                </button>
              </form>
            </div>
          ) : null}
        </>
      );
    },
    problem.status ?? 200,
  );
}

function problemOf(ctx: RenderContext, name: FieldName, errors: Errors | undefined) {
  return errors?.[name] ? (
    <span className="field-error" role="alert">
      {ctx.ui(MESSAGES[name])}
    </span>
  ) : null;
}

function Policy({ ctx, setup }: { ctx: RenderContext; setup: Rooms }) {
  const text = ctx.t(setup.policy);
  return text ? (
    <div>
      <p className="eyebrow">{ctx.ui("bookPolicy")}</p>
      <p className="policy">{text}</p>
    </div>
  ) : null;
}

/** The check-in and check-out times, when the business gave them */
function Details({ ctx, setup }: { ctx: RenderContext; setup: Rooms }) {
  const times = [setup.checkInTime ? `${ctx.ui("roomsCheckInAt")}: ${ctx.t(setup.checkInTime)}` : "", setup.checkOutTime ? `${ctx.ui("roomsCheckOutAt")}: ${ctx.t(setup.checkOutTime)}` : ""].filter(Boolean);
  return times.length ? <p>{times.join(" · ")}</p> : null;
}

async function book(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const site = app.website.current();
  const locale = language(site, request.form.get("locale") ?? "");
  const rules = limits(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `rooms-try:${visitor}`, rules.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return redirect(`/rooms?lang=${locale}`);

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const { setup } = await loadSetup(app);
  const checkIn = read("checkin", 20);
  const checkOut = read("checkout", 20);
  const values: Values = { name: read("name", 200), phone: read("phone", 40), email: read("email", 300), room: read("room", 60), dates: "", guests: read("guests", 5), consent: read("consent", 5), whatsapp: read("whatsapp", 5), note: read("note", 300) };
  const asked: Asked = { checkIn, checkOut, guests: values.guests };
  const parsed = visitorSchema.safeParse(values);
  if (!parsed.success) {
    const errors: Errors = {};
    for (const issue of parsed.error.issues) if ((FIELDS as readonly string[]).includes(String(issue.path[0]))) errors[issue.path[0] as FieldName] = true;
    return show(app, locale, asked, { values, errors, status: 400 });
  }
  const guests = parsed.data.guests;
  if (guests < 1 || guests > mostGuests(setup)) return show(app, locale, asked, { values, errors: { guests: true }, status: 400 });

  const period = openPeriod(app, setup);
  const stay = stayOf(app, setup, asked);
  if (!stay) return show(app, locale, asked, { values, errors: { dates: true }, status: 400 });
  const kind = kindOf(setup, parsed.data.room);
  // A room that does not hold the party, or that is closed for these nights, is not offered.
  if (!kind || kind.guests < guests || closedFor(setup, kind.id, stay.checkIn, stay.checkOut)) return show(app, locale, asked, { values, taken: true, status: 409 });
  if ((await openForPhone(app, parsed.data.phone, period.today)) >= rules.perPhone) return closedPage(app, locale, "roomsMany", 429);

  for (const [bucket, limit] of [[`rooms:${visitor}`, rules.perVisitor], ["rooms-all", rules.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }

  const key = newToken();
  const whatsapp = values.whatsapp === "yes" && (await channelsFor(app)).whatsapp;
  const payer = payerOf(app.modules);
  // Without a payment account on the server, booking stays free.
  const advance = payer?.ready(app) ? advanceOf(kind, stay.nights) : 0;
  const until = holdUntil(now, setup.holdMinutes);
  const busy = await busyBetween(app, stay.checkIn, stay.checkOut);
  const booking = await takeRoom(
    app,
    {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      checkIn: stay.checkIn,
      checkOut: stay.checkOut,
      guests,
      total: totalOf(kind, stay.nights),
      // A room that waits for an advance is never confirmed before it is paid.
      status: advance || setup.mode !== "instant" ? "pending" : "confirmed",
      source: "website",
      key,
      visitorNote: parsed.data.note,
      locale,
      whatsapp,
      ...(advance ? { advance: { amount: advance, holdUntil: until } } : {}),
    },
    freeUnits(kind, busy, stay.checkIn, stay.checkOut).map((unit) => ({ kind, unit })),
    namer(app),
    { most: rules.perPhone, today: period.today },
  );
  if (!booking) {
    if ((await openForPhone(app, parsed.data.phone, period.today)) >= rules.perPhone) return closedPage(app, locale, "roomsMany", 429);
    return show(app, locale, asked, { values, taken: true, status: 409 });
  }
  if (advance && payer) {
    await remember(app, booking, "visitor", "room held while the advance is paid");
    try {
      await payer.request(app, SOURCE, booking, { amount: advance, description: describe(site.business.name, guests, stay.checkIn, stay.checkOut, locale), customer: { name: parsed.data.name, phone: parsed.data.phone }, expiresAt: until });
    } catch (error) {
      app.log(`${new Date().toISOString()} room booking: the payment could not be started: ${(error as Error).message}`);
      const row = await app.db.get<RoomRow>("SELECT * FROM room_bookings WHERE id = ?", booking);
      if (row) await release(app, row, "void", "the payment could not be started; the room was released");
      return closedPage(app, locale, "bookPayFailed", 502);
    }
    await messengerOf(app.modules)?.announce(app, SOURCE, "payment-due", booking);
    return redirect(`/rooms/mine?key=${key}&new=1&lang=${locale}`);
  }
  await remember(app, booking, "visitor", "booked on the website");
  const messenger = messengerOf(app.modules);
  await messenger?.announce(app, SOURCE, setup.mode === "instant" ? "confirmed" : "received", booking);
  await messenger?.announce(app, SOURCE, "new", booking);
  return redirect(`/rooms/mine?key=${key}&new=1&lang=${locale}`);
}

/** Only the holder of the private address reaches a booking; the database keeps a fingerprint of it. */
async function mineOf(app: AppContext, key: string): Promise<RoomRow> {
  const mark = digest(key);
  const row = key.length > 20 && key.length < 100 ? await app.db.get<RoomRow>("SELECT * FROM room_bookings WHERE key_digest = ? OR id = (SELECT booking_id FROM room_links WHERE digest = ?)", mark, mark) : undefined;
  if (!row) throw new HttpError(404, "That booking was not found. Check the address, or contact the business.");
  return row;
}

function standing(app: AppContext, row: RoomRow, setup: Rooms) {
  const now = clockNow(app);
  const over = row.check_out <= now.date;
  const open = OPEN.includes(row.status) && !over;
  const title: UiKey = row.status === "cancelled" ? "roomsCancelledTitle" : row.status === "declined" ? "roomsDeclinedTitle" : !open ? "roomsPastTitle" : row.status === "confirmed" ? "roomsConfirmedTitle" : row.pay === "due" ? "bookDueTitle" : "roomsPendingTitle";
  // A room that is only held for a payment can always be given up; otherwise the stay must not have begun and the notice days must be left.
  return { title, open, mayCancel: open && (row.pay === "due" || (row.check_in > now.date && row.check_in >= addDays(now.date, setup.cancelDays))) };
}

async function mine(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const key = request.query.get("key") ?? "";
  let row = await mineOf(app, key);
  const payer = payerOf(app.modules);
  // The payment service is asked directly; the visitor's own word that they paid is not used.
  if (row.pay === "due" && payer && (await hit(app.db, `room-pay-check:${row.id}`, 20, HOUR, app.now())).allowed) {
    await payer.refresh(app, SOURCE, row.id);
    row = await mineOf(app, key);
  }
  const payment = row.pay === "due" ? await payer?.status(app, SOURCE, row.id) : null;
  const site = app.website.current();
  const locale = language(site, request.query.get("lang") ?? row.locale);
  const { setup } = await loadSetup(app);
  const { title, open, mayCancel } = standing(app, row, setup);
  const currency = payer?.currency(app) ?? "INR";
  return page(app, locale, title, (ctx) => (
    <>
      <div className="box">
        <dl>
          <div>
            <dt>{ctx.ui("travelCheckIn")}</dt>
            <dd>{formatDate(row.check_in, ctx.locale)}</dd>
          </div>
          <div>
            <dt>{ctx.ui("travelCheckOut")}</dt>
            <dd>{formatDate(row.check_out, ctx.locale)}</dd>
          </div>
          <div>
            <dt>{ctx.ui("roomsNights")}</dt>
            <dd>{row.nights}</dd>
          </div>
          <div>
            <dt>{ctx.ui("roomsRoom")}</dt>
            <dd>{listedName(ctx, setup, row)}</dd>
          </div>
          <div>
            <dt>{ctx.ui("roomsGuests")}</dt>
            <dd>{row.guests}</dd>
          </div>
          <div>
            <dt>{ctx.ui("yourName")}</dt>
            <dd>{row.name}</dd>
          </div>
          {row.total ? (
            <div>
              <dt>{ctx.ui("roomsTotal")}</dt>
              <dd>{formatMoney(row.total, currency, ctx.locale)}</dd>
            </div>
          ) : null}
          {row.pay === "paid" && row.pay_amount && payer ? (
            <div>
              <dt>{ctx.ui("bookPayPaid")}</dt>
              <dd>{formatMoney(row.pay_amount, currency, ctx.locale)}</dd>
            </div>
          ) : null}
        </dl>
      </div>
      {row.pay === "due" && row.status === "pending" && payment?.state === "created" ? (
        <div className="box">
          <p>
            <strong>
              {ctx.ui("bookAdvance")}: {formatMoney(row.pay_amount, payment.currency, ctx.locale)}
            </strong>
            <br />
            {ctx.ui("bookPayBefore")} {formatTime(wallClock(app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata", payBefore(row)).minutes, ctx.locale)}
          </p>
          <p>
            <a className="btn btn-solid" href={payment.url} rel="noopener noreferrer">
              {ctx.ui("bookPayNow")}
            </a>
          </p>
          <p>{ctx.ui("bookPayWait")}</p>
        </div>
      ) : null}
      {row.pay === "expired" ? <p>{ctx.ui("bookPayLate")}</p> : null}
      {open ? <Details ctx={ctx} setup={setup} /> : null}
      {open ? <p>{ctx.ui("roomsKeep")}</p> : null}
      <Policy ctx={ctx} setup={setup} />
      {mayCancel ? (
        <form action={ctx.pathUrl("rooms/cancel")} method="post">
          <input type="hidden" name="key" value={key} />
          <input type="hidden" name="lang" value={ctx.locale} />
          <label className="consent">
            <input type="checkbox" name="confirm" value="yes" required />
            <span>{ctx.ui("bookCancelSure")}</span>
          </label>
          <button className="btn btn-ghost" type="submit">
            {ctx.ui("roomsCancel")}
          </button>
        </form>
      ) : open ? (
        <>
          <p>{ctx.ui("roomsCancelLate")}</p>
          <DirectContact ctx={ctx} message={ctx.ui("roomsWa")} />
        </>
      ) : null}
      <p>
        <a href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>{ctx.ui("backHome")}</a>
      </p>
    </>
  ));
}

/** The room as the business names it now, in the visitor's language; the name written at booking if the kind is gone. */
function listedName(ctx: RenderContext, setup: Rooms, row: RoomRow): string {
  const kind = kindOf(setup, row.room_id);
  return kind ? `${ctx.t(kind.name)}${kind.count > 1 ? ` ${row.unit}` : ""}` : row.room_name;
}

async function cancel(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const visitor = digest(request.ip);
  const attempts = await hit(app.db, `rooms-try:${visitor}`, limits(app).perVisitor * 6, HOUR, app.now());
  const locale = language(app.website.current(), request.form.get("lang") ?? "");
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);
  const key = request.form.get("key") ?? "";
  const row = await mineOf(app, key);
  const { setup } = await loadSetup(app);
  if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to cancel");
  const cannot = new HttpError(409, "This booking can no longer be cancelled here. Please contact the business.");
  if (!standing(app, row, setup).mayCancel) throw cannot;
  if (row.pay === "due") {
    // Only held for a payment: nobody was told about it, so nobody is told it ended.
    if (!(await release(app, row, "void", "cancelled by the visitor before paying"))) throw cannot;
    await payerOf(app.modules)?.cancel(app, SOURCE, row.id);
    return redirect(`/rooms/mine?key=${encodeURIComponent(key)}&lang=${locale}`);
  }
  if (!(await setStatus(app, row, "cancelled"))) throw cannot;
  await remember(app, row.id, "visitor", "cancelled by the visitor");
  await messengerOf(app.modules)?.announce(app, SOURCE, "visitor-cancelled", row.id);
  return redirect(`/rooms/mine?key=${encodeURIComponent(key)}&lang=${locale}`);
}

export const publicRoutes: Route[] = [
  {
    method: "GET",
    path: "/rooms",
    access: PUBLIC,
    csrf: "none",
    description: "Choose the dates and the number of guests, then a room",
    handler(request, app) {
      const read = (name: string) => (request.query.get(name) ?? "").slice(0, 200);
      return show(app, language(app.website.current(), read("lang")), { checkIn: read("checkin"), checkOut: read("checkout"), guests: read("guests") });
    },
  },
  { method: "POST", path: "/rooms/book", access: PUBLIC, csrf: "origin", description: "Book a room", handler: book },
  { method: "GET", path: "/rooms/mine", access: PUBLIC, csrf: "none", description: "One booking, through its private address", handler: mine },
  { method: "POST", path: "/rooms/cancel", access: PUBLIC, csrf: "origin", description: "Cancel a booking through its private address", handler: cancel },
];
