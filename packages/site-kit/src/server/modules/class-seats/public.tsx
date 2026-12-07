/**
 * The visitor's side of class booking: choose a day and a class, take some seats, then see
 * or cancel the booking through a private address. Plain forms and links, no script.
 */
import { z } from "zod";
import type { RenderContext } from "../../../context";
import { pick, sentenceEnd, type UiKey } from "../../../i18n";
import { DirectContact } from "../../../parts";
import { emailSchema, phoneSchema, type SeatClass, type Seats, type SiteConfig } from "../../../schema";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, payerOf, type Route } from "../../contract";
import { addDays, formatMoney, isDate, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit, newToken } from "../../security";
import { busyPage, visitorPage } from "../../views";
import { formatDate, formatTime, moment, shortDate, toMinutes, wallClock } from "./clock";
import { SOURCE } from "./notices";
import { advanceFor, describe, holdUntil, payBefore, release } from "./paying";
import { bookableAt, classesOn, classOf, perSeat } from "./sessions";
import { clockNow, heldBetween, heldKey, loadSetup, OPEN, openForPhone, remember, type SeatRow, setStatus, takeSeats } from "./store";

const HOUR = 3_600_000;
const DAYS_SHOWN = 14;
const FIELDS = ["name", "phone", "email", "class", "count", "consent"] as const;
type FieldName = (typeof FIELDS)[number];
type Values = Record<FieldName, string> & { whatsapp?: string };
type Errors = Partial<Record<FieldName, boolean>>;
const MESSAGES: Record<FieldName, UiKey> = { name: "errName", phone: "errPhone", email: "errEmail", class: "errTimeChoice", count: "errTimeChoice", consent: "errConsent" };

const visitorSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  class: z.string().min(1).max(100),
  count: z.string().regex(/^\d{1,2}$/).transform(Number),
  consent: z.literal("yes"),
});

export function limits(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "SEATS_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "SEATS_TOTAL_PER_HOUR", 1, 100_000),
    perPhone: envNumber(app.config, "SEATS_MAX_PER_PHONE", 1, 100),
  };
}

/** The ways of writing to visitors that the business uses; none without the messages module */
export const channelsFor = async (app: AppContext) => (await messengerOf(app.modules)?.offers(app, SOURCE)) ?? { email: false, whatsapp: false };

const language = (site: SiteConfig, asked: string) => (site.locales.list.includes(asked) ? asked : site.locales.default);

/** The first and last day open to booking, and the earliest moment that still gives enough notice. */
export function openPeriod(app: AppContext, setup: Seats) {
  const now = clockNow(app);
  return { first: now.date, last: addDays(now.date, setup.daysAhead), earliest: moment(now.date, now.minutes) + setup.noticeHours * 60 };
}

function page(app: AppContext, locale: string, title: UiKey, body: (ctx: RenderContext) => React.ReactNode, status = 200): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className="section seats seatbox">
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
    "seatsTitle",
    (ctx) => (
      <div className="box">
        <p>{ctx.ui(text)}</p>
        <DirectContact ctx={ctx} message={ctx.ui("seatsWa")} />
      </div>
    ),
    status,
  );

/** What a visitor pays for one seat, in the business's own currency of the payment service; 0 when nothing is asked. */
const advanceNow = (app: AppContext, entry: SeatClass) => (payerOf(app.modules)?.ready(app) ? perSeat(entry) : 0);

interface Open {
  entry: SeatClass;
  left: number;
}

/** The classes of one day that can still be booked online, with the seats left in each. */
function openOn(setup: Seats, date: string, earliest: number, held: Map<string, number>): Open[] {
  return classesOn(setup, date)
    .filter((entry) => bookableAt(entry, date, earliest))
    .map((entry) => ({ entry, left: Math.max(entry.seats - (held.get(heldKey(entry.id, date)) ?? 0), 0) }));
}

interface Problem {
  values?: Values;
  errors?: Errors;
  taken?: boolean;
  status?: number;
}

async function show(app: AppContext, locale: string, asked: { date: string; after: string }, problem: Problem = {}): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const period = openPeriod(app, setup);
  const held = await heldBetween(app, period.first, period.last);
  const openDay = (date: string) => openOn(setup, date, period.earliest, held);
  const hasRoom = (date: string) => openDay(date).length > 0;

  const from = isDate(asked.after) && asked.after >= period.first && asked.after < period.last ? addDays(asked.after, 1) : period.first;
  const days: string[] = [];
  let more = false;
  for (let date = from; date <= period.last; date = addDays(date, 1)) {
    if (!hasRoom(date)) continue;
    if (days.length === DAYS_SHOWN) {
      more = true;
      break;
    }
    days.push(date);
  }
  const wanted = isDate(asked.date) && asked.date >= period.first && asked.date <= period.last && hasRoom(asked.date) ? asked.date : (days[0] ?? "");
  if (!wanted) return closedPage(app, locale, "seatsNoClasses", problem.status ?? 200);
  const classes = openDay(wanted);
  const channels = await channelsFor(app);
  const payer = payerOf(app.modules);
  const { values, errors } = problem;

  return page(
    app,
    locale,
    "seatsTitle",
    (ctx) => {
      const query = (extra: Record<string, string>) => `${ctx.pathUrl("seats")}?${new URLSearchParams({ lang: ctx.locale, ...extra })}`;
      const field = (name: "name" | "phone" | "email", label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
        <label>
          {ctx.ui(label)}
          <input name={name} defaultValue={values?.[name]} aria-invalid={errors?.[name] ? true : undefined} {...props} />
          {problemOf(ctx, name, errors)}
        </label>
      );
      const advance = classes.some(({ entry }) => advanceNow(app, entry) > 0);
      return (
        <>
          <p>{ctx.ui("seatsIntro")}</p>
          {problem.taken ? (
            <p className="warning" role="alert">
              {ctx.ui("seatsTaken")}
            </p>
          ) : null}
          <nav aria-label={ctx.ui("bookDay")}>
            <p className="eyebrow">{ctx.ui("bookDay")}</p>
            <ul className="daylist">
              {(days.includes(wanted) ? days : [wanted, ...days]).map((date) => (
                <li key={date}>
                  <a href={query({ date, ...(asked.after && { after: asked.after }) })} aria-current={date === wanted ? "date" : undefined}>
                    {shortDate(date, ctx.locale)}
                  </a>
                </li>
              ))}
            </ul>
            <p>
              {from !== period.first ? <a href={query({})}>{ctx.ui("bookFirst")}</a> : null} {more ? <a href={query({ after: days.at(-1) as string })}>{ctx.ui("bookLater")}</a> : null}
            </p>
          </nav>
          <div className="box">
            <form action={ctx.pathUrl("seats/book")} method="post">
              <fieldset>
                <legend>
                  {ctx.ui("seatsClass")}: {formatDate(wanted, ctx.locale)}
                </legend>
                <div className="classes">
                  {classes.map(({ entry, left }) => {
                    const each = advanceNow(app, entry);
                    return (
                      <label key={entry.id}>
                        <input type="radio" name="class" value={entry.id} required disabled={left === 0} defaultChecked={values?.class === entry.id} />
                        <span className="card">
                          <span className="time">
                            {formatTime(toMinutes(entry.time), ctx.locale)} · {entry.minutes} {ctx.ui("bookMinutes")}
                          </span>
                          <span className="name">{ctx.t(entry.name)}</span>
                          {ctx.t(entry.trainer) ? <span className="who">{ctx.t(entry.trainer)}</span> : null}
                          <span className="left">{left === 0 ? ctx.ui("seatsFull") : `${left} ${ctx.ui("seatsLeft")}`}</span>
                          {each && payer ? (
                            <span className="who">
                              {ctx.ui("bookAdvance")}: {formatMoney(each, payer.currency(app), ctx.locale)} {ctx.ui("seatsEach")}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {problemOf(ctx, "class", errors)}
              </fieldset>
              <label>
                {ctx.ui("seatsCount")}
                <input name="count" type="number" min={1} max={setup.perBooking} required defaultValue={values?.count || "1"} aria-invalid={errors?.count ? true : undefined} />
                {problemOf(ctx, "count", errors)}
              </label>
              {field("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
              <div className="two">
                {field("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
                {field("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
              </div>
              {channels.email ? <p>{ctx.ui("seatsUpdates")}</p> : null}
              {channels.whatsapp ? (
                <label className="consent">
                  <input type="checkbox" name="whatsapp" value="yes" defaultChecked={values?.whatsapp === "yes"} />
                  <span>{ctx.ui("seatsWaUpdates")}</span>
                </label>
              ) : null}
              <input type="hidden" name="date" value={wanted} />
              <input type="hidden" name="locale" value={ctx.locale} />
              {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
              <div className="sr-only" aria-hidden="true">
                <input name="company_url" tabIndex={-1} autoComplete="off" />
              </div>
              {advance ? (
                <p>
                  {ctx.ui("bookAdvanceNote")} {setup.holdMinutes} {ctx.ui("bookMinutes")}
                  {sentenceEnd(ctx.locale)}
                </p>
              ) : (
                <p>{ctx.ui(setup.mode === "instant" ? "seatsInstantNote" : "seatsApprovalNote")}</p>
              )}
              <Policy ctx={ctx} setup={setup} />
              <label className="consent">
                <input type="checkbox" name="consent" value="yes" required defaultChecked={values?.consent === "yes"} aria-invalid={errors?.consent ? true : undefined} />
                <span>{ctx.ui("apptConsent")}</span>
              </label>
              {problemOf(ctx, "consent", errors)}
              <button className="btn btn-solid" type="submit">
                {ctx.ui(advance ? "bookPayGo" : "seatsSend")}
              </button>
            </form>
          </div>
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

function Policy({ ctx, setup }: { ctx: RenderContext; setup: Seats }) {
  const text = ctx.t(setup.policy);
  return text ? (
    <div>
      <p className="eyebrow">{ctx.ui("bookPolicy")}</p>
      <p className="policy">{text}</p>
    </div>
  ) : null;
}

async function book(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const site = app.website.current();
  const locale = language(site, request.form.get("locale") ?? "");
  const rules = limits(app);
  const now = app.now();
  const visitor = digest(request.ip);

  // Every attempt is counted, so that invalid submissions cannot be repeated without end.
  const attempts = await hit(app.db, `seats-try:${visitor}`, rules.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return redirect(`/seats?lang=${locale}`);

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const { setup } = await loadSetup(app);
  const date = read("date", 20);
  const values: Values = { name: read("name", 200), phone: read("phone", 40), email: read("email", 300), class: read("class", 200), count: read("count", 5), consent: read("consent", 5), whatsapp: read("whatsapp", 5) };
  const asked = { date, after: "" };
  const parsed = visitorSchema.safeParse(values);
  if (!parsed.success) {
    const errors: Errors = {};
    for (const issue of parsed.error.issues) errors[issue.path[0] as FieldName] = true;
    return show(app, locale, asked, { values, errors, status: 400 });
  }
  const { count } = parsed.data;
  if (count < 1 || count > setup.perBooking) return show(app, locale, asked, { values, errors: { count: true }, status: 400 });

  const period = openPeriod(app, setup);
  const entry = classOf(setup, parsed.data.class);
  const within = isDate(date) && date >= period.first && date <= period.last;
  const session = entry && within && classesOn(setup, date).some((c) => c.id === entry.id) && bookableAt(entry, date, period.earliest) ? entry : undefined;
  if (!session) return show(app, locale, asked, { values, taken: true, status: 409 });
  if ((await openForPhone(app, parsed.data.phone, period.first)) >= rules.perPhone) return closedPage(app, locale, "seatsMany", 429);

  for (const [bucket, limit] of [[`seats:${visitor}`, rules.perVisitor], ["seats-all", rules.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }

  const key = newToken();
  const whatsapp = values.whatsapp === "yes" && (await channelsFor(app)).whatsapp;
  const payer = payerOf(app.modules);
  // Without a payment account on the server, booking stays free.
  const advance = payer?.ready(app) ? advanceFor(session, count) : 0;
  const until = holdUntil(now, setup.holdMinutes);
  const booking = await takeSeats(
    app,
    {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      classId: session.id,
      className: pick(session.name, site.locales.default, site.locales.default),
      date,
      start: toMinutes(session.time),
      minutes: session.minutes,
      seats: count,
      capacity: session.seats,
      // Seats that wait for an advance are never confirmed before it is paid.
      status: advance || setup.mode !== "instant" ? "pending" : "confirmed",
      source: "website",
      key,
      locale,
      whatsapp,
      ...(advance ? { advance: { amount: advance, holdUntil: until } } : {}),
    },
    { most: rules.perPhone, today: period.first },
  );
  if (!booking) {
    if ((await openForPhone(app, parsed.data.phone, period.first)) >= rules.perPhone) return closedPage(app, locale, "seatsMany", 429);
    return show(app, locale, asked, { values, taken: true, status: 409 });
  }
  if (advance && payer) {
    await remember(app, booking, "visitor", "seats held while the advance is paid");
    try {
      await payer.request(app, SOURCE, booking, { amount: advance, description: describe(pick(session.name, locale, site.locales.default), count, date, toMinutes(session.time), locale), customer: { name: parsed.data.name, phone: parsed.data.phone }, expiresAt: until });
    } catch (error) {
      app.log(`${new Date().toISOString()} class seats: the payment could not be started: ${(error as Error).message}`);
      const row = await app.db.get<SeatRow>("SELECT * FROM seat_bookings WHERE id = ?", booking);
      if (row) await release(app, row, "void", "the payment could not be started; the seats were released");
      return closedPage(app, locale, "bookPayFailed", 502);
    }
    await messengerOf(app.modules)?.announce(app, SOURCE, "payment-due", booking);
    return redirect(`/seats/mine?key=${key}&new=1&lang=${locale}`);
  }
  await remember(app, booking, "visitor", "booked on the website");
  const messenger = messengerOf(app.modules);
  await messenger?.announce(app, SOURCE, setup.mode === "instant" ? "confirmed" : "received", booking);
  await messenger?.announce(app, SOURCE, "new", booking);
  return redirect(`/seats/mine?key=${key}&new=1&lang=${locale}`);
}

/** Only the holder of the private address reaches a booking; the database keeps a fingerprint of it. */
async function mineOf(app: AppContext, key: string): Promise<SeatRow> {
  const mark = digest(key);
  const row = key.length > 20 && key.length < 100 ? await app.db.get<SeatRow>("SELECT * FROM seat_bookings WHERE key_digest = ? OR id = (SELECT booking_id FROM seat_links WHERE digest = ?)", mark, mark) : undefined;
  if (!row) throw new HttpError(404, "That booking was not found. Check the address, or contact the business.");
  return row;
}

function standing(app: AppContext, row: SeatRow, setup: Seats) {
  const now = clockNow(app);
  const present = moment(now.date, now.minutes);
  const over = moment(row.date, row.start + row.minutes) <= present;
  const open = OPEN.includes(row.status) && !over;
  const title: UiKey = row.status === "cancelled" ? "seatsCancelledTitle" : row.status === "declined" ? "seatsDeclinedTitle" : !open ? "seatsPastTitle" : row.status === "confirmed" ? "seatsConfirmedTitle" : row.pay === "due" ? "bookDueTitle" : "seatsPendingTitle";
  // Seats that are only held for a payment can always be given up.
  return { title, open, mayCancel: open && (row.pay === "due" || present + setup.cancelHours * 60 < moment(row.date, row.start)) };
}

async function mine(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const key = request.query.get("key") ?? "";
  let row = await mineOf(app, key);
  const payer = payerOf(app.modules);
  // The payment service is asked directly; the visitor's own word that they paid is not used.
  if (row.pay === "due" && payer && (await hit(app.db, `seat-pay-check:${row.id}`, 20, HOUR, app.now())).allowed) {
    await payer.refresh(app, SOURCE, row.id);
    row = await mineOf(app, key);
  }
  const payment = row.pay === "due" ? await payer?.status(app, SOURCE, row.id) : null;
  const site = app.website.current();
  const locale = language(site, request.query.get("lang") ?? row.locale);
  const { setup } = await loadSetup(app);
  const { title, open, mayCancel } = standing(app, row, setup);
  const listed = classOf(setup, row.class_id);
  return page(app, locale, title, (ctx) => (
    <>
      <div className="box">
        <dl>
          <div>
            <dt>{ctx.ui("seatsClass")}</dt>
            <dd>{listed ? ctx.t(listed.name) : row.class_name}</dd>
          </div>
          <div>
            <dt>{ctx.ui("bookWhen")}</dt>
            <dd>
              {formatDate(row.date, ctx.locale)}, {formatTime(row.start, ctx.locale)} · {row.minutes} {ctx.ui("bookMinutes")}
            </dd>
          </div>
          <div>
            <dt>{ctx.ui("seatsCount")}</dt>
            <dd>{row.seats}</dd>
          </div>
          <div>
            <dt>{ctx.ui("yourName")}</dt>
            <dd>{row.name}</dd>
          </div>
          {row.pay === "paid" && row.pay_amount && payer ? (
            <div>
              <dt>{ctx.ui("bookPayPaid")}</dt>
              <dd>{formatMoney(row.pay_amount, payer.currency(app), ctx.locale)}</dd>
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
      {open ? <p>{ctx.ui("seatsKeep")}</p> : null}
      <Policy ctx={ctx} setup={setup} />
      {mayCancel ? (
        <form action={ctx.pathUrl("seats/cancel")} method="post">
          <input type="hidden" name="key" value={key} />
          <input type="hidden" name="lang" value={ctx.locale} />
          <label className="consent">
            <input type="checkbox" name="confirm" value="yes" required />
            <span>{ctx.ui("bookCancelSure")}</span>
          </label>
          <button className="btn btn-ghost" type="submit">
            {ctx.ui("seatsCancel")}
          </button>
        </form>
      ) : open ? (
        <>
          <p>{ctx.ui("seatsCancelLate")}</p>
          <DirectContact ctx={ctx} message={ctx.ui("seatsWa")} />
        </>
      ) : null}
      <p>
        <a href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>{ctx.ui("backHome")}</a>
      </p>
    </>
  ));
}

async function cancel(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const visitor = digest(request.ip);
  const attempts = await hit(app.db, `seats-try:${visitor}`, limits(app).perVisitor * 6, HOUR, app.now());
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
    return redirect(`/seats/mine?key=${encodeURIComponent(key)}&lang=${locale}`);
  }
  if (!(await setStatus(app, row, "cancelled"))) throw cannot;
  await remember(app, row.id, "visitor", "cancelled by the visitor");
  await messengerOf(app.modules)?.announce(app, SOURCE, "visitor-cancelled", row.id);
  return redirect(`/seats/mine?key=${encodeURIComponent(key)}&lang=${locale}`);
}

export const publicRoutes: Route[] = [
  {
    method: "GET",
    path: "/seats",
    access: PUBLIC,
    csrf: "none",
    description: "Choose a day and a class, then take seats",
    handler(request, app) {
      const read = (name: string) => (request.query.get(name) ?? "").slice(0, 200);
      return show(app, language(app.website.current(), read("lang")), { date: read("date"), after: read("after") });
    },
  },
  { method: "POST", path: "/seats/book", access: PUBLIC, csrf: "origin", description: "Book seats in a class", handler: book },
  { method: "GET", path: "/seats/mine", access: PUBLIC, csrf: "none", description: "One booking, through its private address", handler: mine },
  { method: "POST", path: "/seats/cancel", access: PUBLIC, csrf: "origin", description: "Cancel a booking through its private address", handler: cancel },
];
