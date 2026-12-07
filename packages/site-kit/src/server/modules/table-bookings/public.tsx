/**
 * The visitor's side of table booking: say how many guests, choose a day and a time, then see
 * or cancel the booking through a private address. Plain forms and links, no script.
 */
import { z } from "zod";
import { sentenceEnd } from "../../../i18n";
import type { RenderContext } from "../../../context";
import type { UiKey } from "../../../i18n";
import { DirectContact } from "../../../parts";
import { emailSchema, phoneSchema, type SiteConfig, type Tables } from "../../../schema";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, payerOf, type Route } from "../../contract";
import { addDays, formatMoney, isDate, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit, newToken } from "../../security";
import { busyPage, visitorPage } from "../../views";
import { formatDate, formatTime, moment, shortDate, toClock, toMinutes, wallClock } from "./clock";
import { SOURCE } from "./notices";
import { describe, holdUntil, payBefore, release } from "./paying";
import { advanceOf, freeTables, freeTimes, mostGuests, timesOn } from "./tables";
import { busyBetween, clockNow, loadSetup, namer, OPEN, openForPhone, remember, setStatus, type TableRow, takeTable } from "./store";

const HOUR = 3_600_000;
const DAYS_SHOWN = 14;
const FIELDS = ["name", "phone", "email", "time", "guests", "consent"] as const;
type FieldName = (typeof FIELDS)[number];
type Values = Record<FieldName, string> & { whatsapp?: string; note?: string };
type Errors = Partial<Record<FieldName, boolean>>;
const MESSAGES: Record<FieldName, UiKey> = { name: "errName", phone: "errPhone", email: "errEmail", time: "errTimeChoice", guests: "errTimeChoice", consent: "errConsent" };

const visitorSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  guests: z.string().regex(/^\d{1,2}$/).transform(Number),
  note: oneLine(200),
  consent: z.literal("yes"),
});

export function limits(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "TABLES_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "TABLES_TOTAL_PER_HOUR", 1, 100_000),
    perPhone: envNumber(app.config, "TABLES_MAX_PER_PHONE", 1, 100),
  };
}

/** The ways of writing to visitors that the business uses; none without the messages module */
export const channelsFor = async (app: AppContext) => (await messengerOf(app.modules)?.offers(app, SOURCE)) ?? { email: false, whatsapp: false };

const language = (site: SiteConfig, asked: string) => (site.locales.list.includes(asked) ? asked : site.locales.default);

/** The first and last day open to booking, and the earliest moment that still gives enough notice. */
export function openPeriod(app: AppContext, setup: Tables) {
  const now = clockNow(app);
  return { first: now.date, last: addDays(now.date, setup.daysAhead), earliest: moment(now.date, now.minutes) + setup.noticeHours * 60 };
}

function page(app: AppContext, locale: string, title: UiKey, body: (ctx: RenderContext) => React.ReactNode, status = 200): AppResponse {
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className="section tables tablebox">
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
    "tablesTitle",
    (ctx) => (
      <div className="box">
        <p>{ctx.ui(text)}</p>
        <DirectContact ctx={ctx} message={ctx.ui("tablesWa")} />
      </div>
    ),
    status,
  );

/** What a visitor pays in advance for this many guests; 0 when nothing is asked or no payment account is set up. */
const advanceNow = (app: AppContext, setup: Tables, guests: number) => (payerOf(app.modules)?.ready(app) ? advanceOf(setup, guests) : 0);

interface Asked {
  date: string;
  after: string;
  guests: string;
}

interface Problem {
  values?: Values;
  errors?: Errors;
  taken?: boolean;
  status?: number;
}

async function show(app: AppContext, locale: string, asked: Asked, problem: Problem = {}): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const largest = mostGuests(setup);
  if (!largest || !setup.hours.length) return closedPage(app, locale, "tablesNone", problem.status ?? 200);
  const period = openPeriod(app, setup);
  const busy = await busyBetween(app, period.first, period.last);
  const wantedGuests = Math.trunc(Number(asked.guests)) || Math.min(2, largest);
  const tooMany = wantedGuests > largest || wantedGuests < 1;
  const guests = tooMany ? 0 : wantedGuests;
  const timesOf = (date: string) => (guests ? freeTimes(setup, busy.get(date) ?? [], date, guests, period.earliest) : []);

  const from = isDate(asked.after) && asked.after >= period.first && asked.after < period.last ? addDays(asked.after, 1) : period.first;
  const days: string[] = [];
  let more = false;
  if (guests) {
    for (let date = from; date <= period.last; date = addDays(date, 1)) {
      if (!timesOf(date).length) continue;
      if (days.length === DAYS_SHOWN) {
        more = true;
        break;
      }
      days.push(date);
    }
  }
  const wanted = isDate(asked.date) && asked.date >= period.first && asked.date <= period.last && timesOf(asked.date).length ? asked.date : (days[0] ?? "");
  const times = wanted ? timesOf(wanted) : [];
  const channels = await channelsFor(app);
  const payer = payerOf(app.modules);
  const advance = guests ? advanceNow(app, setup, guests) : 0;
  const { values, errors } = problem;

  return page(
    app,
    locale,
    "tablesTitle",
    (ctx) => {
      const query = (extra: Record<string, string>) => `${ctx.pathUrl("tables")}?${new URLSearchParams({ lang: ctx.locale, ...(guests && { guests: String(guests) }), ...extra })}`;
      const field = (name: "name" | "phone" | "email", label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
        <label>
          {ctx.ui(label)}
          <input name={name} defaultValue={values?.[name]} aria-invalid={errors?.[name] ? true : undefined} {...props} />
          {problemOf(ctx, name, errors)}
        </label>
      );
      return (
        <>
          <p>{ctx.ui("tablesIntro")}</p>
          {problem.taken ? (
            <p className="warning" role="alert">
              {ctx.ui("tablesTaken")}
            </p>
          ) : null}
          <form action={ctx.pathUrl("tables")} method="get" className="box">
            <input type="hidden" name="lang" value={ctx.locale} />
            <label>
              {ctx.ui("tablesGuests")}
              <input name="guests" type="number" min={1} max={largest} required defaultValue={wantedGuests > 0 ? wantedGuests : ""} />
            </label>
            <button className="btn btn-ghost" type="submit">
              {ctx.ui("tablesShow")}
            </button>
          </form>
          {tooMany ? (
            <div className="box">
              <p>{ctx.ui("tablesLarge")}</p>
              <DirectContact ctx={ctx} message={ctx.ui("tablesWa")} />
            </div>
          ) : !wanted ? (
            <p>{ctx.ui("tablesNoTimes")}</p>
          ) : (
            <>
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
                <form action={ctx.pathUrl("tables/book")} method="post">
                  <fieldset>
                    <legend>
                      {ctx.ui("tablesTime")}: {formatDate(wanted, ctx.locale)}
                    </legend>
                    <div className="classes times">
                      {times.map((at) => (
                        <label key={at}>
                          <input type="radio" name="time" value={toClock(at)} required defaultChecked={values?.time === toClock(at)} />
                          <span className="card">
                            <span className="time">{formatTime(at, ctx.locale)}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    {problemOf(ctx, "time", errors)}
                  </fieldset>
                  <input type="hidden" name="guests" value={guests} />
                  {field("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
                  <div className="two">
                    {field("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
                    {field("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
                  </div>
                  <label>
                    {ctx.ui("tablesNote")}
                    <input name="note" maxLength={200} defaultValue={values?.note} />
                  </label>
                  {channels.email ? <p>{ctx.ui("tablesUpdates")}</p> : null}
                  {channels.whatsapp ? (
                    <label className="consent">
                      <input type="checkbox" name="whatsapp" value="yes" defaultChecked={values?.whatsapp === "yes"} />
                      <span>{ctx.ui("tablesWaUpdates")}</span>
                    </label>
                  ) : null}
                  <input type="hidden" name="date" value={wanted} />
                  <input type="hidden" name="locale" value={ctx.locale} />
                  {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
                  <div className="sr-only" aria-hidden="true">
                    <input name="company_url" tabIndex={-1} autoComplete="off" />
                  </div>
                  {advance && payer ? (
                    <p>
                      {ctx.ui("bookAdvance")}: {formatMoney(advance, payer.currency(app), ctx.locale)}. {ctx.ui("bookAdvanceNote")} {setup.holdMinutes} {ctx.ui("bookMinutes")}
                      {sentenceEnd(ctx.locale)}
                    </p>
                  ) : (
                    <p>{ctx.ui(setup.mode === "instant" ? "tablesInstantNote" : "tablesApprovalNote")}</p>
                  )}
                  <Policy ctx={ctx} setup={setup} />
                  <label className="consent">
                    <input type="checkbox" name="consent" value="yes" required defaultChecked={values?.consent === "yes"} aria-invalid={errors?.consent ? true : undefined} />
                    <span>{ctx.ui("apptConsent")}</span>
                  </label>
                  {problemOf(ctx, "consent", errors)}
                  <button className="btn btn-solid" type="submit">
                    {ctx.ui(advance ? "bookPayGo" : "tablesSend")}
                  </button>
                </form>
              </div>
            </>
          )}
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

function Policy({ ctx, setup }: { ctx: RenderContext; setup: Tables }) {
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
  const attempts = await hit(app.db, `tables-try:${visitor}`, rules.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return redirect(`/tables?lang=${locale}`);

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const { setup } = await loadSetup(app);
  const date = read("date", 20);
  const values: Values = { name: read("name", 200), phone: read("phone", 40), email: read("email", 300), time: read("time", 10), guests: read("guests", 5), consent: read("consent", 5), whatsapp: read("whatsapp", 5), note: read("note", 300) };
  const asked: Asked = { date, after: "", guests: values.guests };
  const parsed = visitorSchema.safeParse(values);
  if (!parsed.success) {
    const errors: Errors = {};
    for (const issue of parsed.error.issues) if ((FIELDS as readonly string[]).includes(String(issue.path[0]))) errors[issue.path[0] as FieldName] = true;
    return show(app, locale, asked, { values, errors, status: 400 });
  }
  const guests = parsed.data.guests;
  if (guests < 1 || guests > mostGuests(setup)) return show(app, locale, asked, { values, errors: { guests: true }, status: 400 });

  const period = openPeriod(app, setup);
  const start = toMinutes(parsed.data.time);
  const within = isDate(date) && date >= period.first && date <= period.last;
  const offered = within && timesOn(setup, date).includes(start) && moment(date, start) >= period.earliest;
  if (!offered) return show(app, locale, asked, { values, taken: true, status: 409 });
  if ((await openForPhone(app, parsed.data.phone, period.first)) >= rules.perPhone) return closedPage(app, locale, "tablesMany", 429);

  for (const [bucket, limit] of [[`tables:${visitor}`, rules.perVisitor], ["tables-all", rules.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }

  const key = newToken();
  const whatsapp = values.whatsapp === "yes" && (await channelsFor(app)).whatsapp;
  const payer = payerOf(app.modules);
  // Without a payment account on the server, booking stays free.
  const advance = payer?.ready(app) ? advanceOf(setup, guests) : 0;
  const until = holdUntil(now, setup.holdMinutes);
  const day = (await busyBetween(app, date, date)).get(date) ?? [];
  const booking = await takeTable(
    app,
    {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      date,
      start,
      minutes: setup.stayMinutes,
      guests,
      // A table that waits for an advance is never confirmed before it is paid.
      status: advance || setup.mode !== "instant" ? "pending" : "confirmed",
      source: "website",
      key,
      visitorNote: parsed.data.note,
      locale,
      whatsapp,
      ...(advance ? { advance: { amount: advance, holdUntil: until } } : {}),
    },
    freeTables(setup, day, guests, start),
    namer(app),
    { most: rules.perPhone, today: period.first },
  );
  if (!booking) {
    if ((await openForPhone(app, parsed.data.phone, period.first)) >= rules.perPhone) return closedPage(app, locale, "tablesMany", 429);
    return show(app, locale, asked, { values, taken: true, status: 409 });
  }
  if (advance && payer) {
    await remember(app, booking, "visitor", "table held while the advance is paid");
    try {
      await payer.request(app, SOURCE, booking, { amount: advance, description: describe(site.business.name, guests, date, start, locale), customer: { name: parsed.data.name, phone: parsed.data.phone }, expiresAt: until });
    } catch (error) {
      app.log(`${new Date().toISOString()} table booking: the payment could not be started: ${(error as Error).message}`);
      const row = await app.db.get<TableRow>("SELECT * FROM table_bookings WHERE id = ?", booking);
      if (row) await release(app, row, "void", "the payment could not be started; the table was released");
      return closedPage(app, locale, "bookPayFailed", 502);
    }
    await messengerOf(app.modules)?.announce(app, SOURCE, "payment-due", booking);
    return redirect(`/tables/mine?key=${key}&new=1&lang=${locale}`);
  }
  await remember(app, booking, "visitor", "booked on the website");
  const messenger = messengerOf(app.modules);
  await messenger?.announce(app, SOURCE, setup.mode === "instant" ? "confirmed" : "received", booking);
  await messenger?.announce(app, SOURCE, "new", booking);
  return redirect(`/tables/mine?key=${key}&new=1&lang=${locale}`);
}

/** Only the holder of the private address reaches a booking; the database keeps a fingerprint of it. */
async function mineOf(app: AppContext, key: string): Promise<TableRow> {
  const mark = digest(key);
  const row = key.length > 20 && key.length < 100 ? await app.db.get<TableRow>("SELECT * FROM table_bookings WHERE key_digest = ? OR id = (SELECT booking_id FROM table_links WHERE digest = ?)", mark, mark) : undefined;
  if (!row) throw new HttpError(404, "That booking was not found. Check the address, or contact the business.");
  return row;
}

function standing(app: AppContext, row: TableRow, setup: Tables) {
  const now = clockNow(app);
  const present = moment(now.date, now.minutes);
  const over = moment(row.date, row.until) <= present;
  const open = OPEN.includes(row.status) && !over;
  const title: UiKey = row.status === "cancelled" ? "tablesCancelledTitle" : row.status === "declined" ? "tablesDeclinedTitle" : !open ? "tablesPastTitle" : row.status === "confirmed" ? "tablesConfirmedTitle" : row.pay === "due" ? "bookDueTitle" : "tablesPendingTitle";
  // A table that is only held for a payment can always be given up.
  return { title, open, mayCancel: open && (row.pay === "due" || present + setup.cancelHours * 60 < moment(row.date, row.start)) };
}

async function mine(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const key = request.query.get("key") ?? "";
  let row = await mineOf(app, key);
  const payer = payerOf(app.modules);
  // The payment service is asked directly; the visitor's own word that they paid is not used.
  if (row.pay === "due" && payer && (await hit(app.db, `table-pay-check:${row.id}`, 20, HOUR, app.now())).allowed) {
    await payer.refresh(app, SOURCE, row.id);
    row = await mineOf(app, key);
  }
  const payment = row.pay === "due" ? await payer?.status(app, SOURCE, row.id) : null;
  const site = app.website.current();
  const locale = language(site, request.query.get("lang") ?? row.locale);
  const { setup } = await loadSetup(app);
  const { title, open, mayCancel } = standing(app, row, setup);
  return page(app, locale, title, (ctx) => (
    <>
      <div className="box">
        <dl>
          <div>
            <dt>{ctx.ui("bookWhen")}</dt>
            <dd>
              {formatDate(row.date, ctx.locale)}, {formatTime(row.start, ctx.locale)}
            </dd>
          </div>
          <div>
            <dt>{ctx.ui("tablesGuests")}</dt>
            <dd>{row.guests}</dd>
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
      {open ? <p>{ctx.ui("tablesKeep")}</p> : null}
      <Policy ctx={ctx} setup={setup} />
      {mayCancel ? (
        <form action={ctx.pathUrl("tables/cancel")} method="post">
          <input type="hidden" name="key" value={key} />
          <input type="hidden" name="lang" value={ctx.locale} />
          <label className="consent">
            <input type="checkbox" name="confirm" value="yes" required />
            <span>{ctx.ui("bookCancelSure")}</span>
          </label>
          <button className="btn btn-ghost" type="submit">
            {ctx.ui("tablesCancel")}
          </button>
        </form>
      ) : open ? (
        <>
          <p>{ctx.ui("tablesCancelLate")}</p>
          <DirectContact ctx={ctx} message={ctx.ui("tablesWa")} />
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
  const attempts = await hit(app.db, `tables-try:${visitor}`, limits(app).perVisitor * 6, HOUR, app.now());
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
    return redirect(`/tables/mine?key=${encodeURIComponent(key)}&lang=${locale}`);
  }
  if (!(await setStatus(app, row, "cancelled"))) throw cannot;
  await remember(app, row.id, "visitor", "cancelled by the visitor");
  await messengerOf(app.modules)?.announce(app, SOURCE, "visitor-cancelled", row.id);
  return redirect(`/tables/mine?key=${encodeURIComponent(key)}&lang=${locale}`);
}

export const publicRoutes: Route[] = [
  {
    method: "GET",
    path: "/tables",
    access: PUBLIC,
    csrf: "none",
    description: "Say how many guests, choose a day and a time",
    handler(request, app) {
      const read = (name: string) => (request.query.get(name) ?? "").slice(0, 200);
      return show(app, language(app.website.current(), read("lang")), { date: read("date"), after: read("after"), guests: read("guests") });
    },
  },
  { method: "POST", path: "/tables/book", access: PUBLIC, csrf: "origin", description: "Book a table", handler: book },
  { method: "GET", path: "/tables/mine", access: PUBLIC, csrf: "none", description: "One booking, through its private address", handler: mine },
  { method: "POST", path: "/tables/cancel", access: PUBLIC, csrf: "origin", description: "Cancel a booking through its private address", handler: cancel },
];
