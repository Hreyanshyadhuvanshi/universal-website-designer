/**
 * The visitor's side of booking: choose a service, a day and a free time, then see or
 * cancel the appointment through a private address. Plain forms and links, no script.
 */
import { z } from "zod";
import type { RenderContext } from "../../../context";
import { pick, sentenceEnd, type UiKey } from "../../../i18n";
import { DirectContact } from "../../../parts";
import { type Booking, emailSchema, phoneSchema, type SiteConfig } from "../../../schema";
import { bookable } from "../../../sections/booking";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, payerOf, type Route } from "../../contract";
import { addDays, formatMoney, isDate, isTime, oneLine } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { digest, hit, newToken } from "../../security";
import { busyPage, visitorPage } from "../../views";
import { formatDate, formatTime, shortDate } from "./format";
import { SOURCE } from "./notices";
import { advanceOf, describe, holdUntil, payBefore, release } from "./paying";
import { byLoad, freeTimes, moment, offerOf, type Offer, offers, peopleFor, type Person, toClock, toMinutes, wallClock } from "./slots";
import { type BookingRow, busyBetween, clockNow, loadSetup, OPEN, openForPhone, remember, setStatus, takeTime } from "./store";

const HOUR = 3_600_000;
const DAYS_SHOWN = 14;
const FIELDS = ["name", "phone", "email", "time", "consent"] as const;
type FieldName = (typeof FIELDS)[number];
type Values = Record<FieldName, string> & { whatsapp?: string };
type Errors = Partial<Record<FieldName, boolean>>;
const MESSAGES: Record<FieldName, UiKey> = { name: "errName", phone: "errPhone", email: "errEmail", time: "errTimeChoice", consent: "errConsent" };

const visitorSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  time: z.string().refine(isTime),
  consent: z.literal("yes"),
});

export function limits(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "BOOKING_LIMIT_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "BOOKING_TOTAL_PER_HOUR", 1, 100_000),
    perPhone: envNumber(app.config, "BOOKING_MAX_PER_PHONE", 1, 100),
  };
}

/** The ways of writing to visitors that the business uses; none without the messages module */
export const channelsFor = async (app: AppContext) => (await messengerOf(app.modules)?.offers(app, SOURCE)) ?? { email: false, whatsapp: false };

const language = (site: SiteConfig, asked: string) => (site.locales.list.includes(asked) ? asked : site.locales.default);

/** The first and last day open to booking, and the earliest moment that still gives enough notice. */
export function openPeriod(app: AppContext, setup: Booking) {
  const now = clockNow(app);
  return { first: now.date, last: addDays(now.date, setup.daysAhead), earliest: moment(now.date, now.minutes) + setup.noticeHours * 60 };
}

function page(app: AppContext, locale: string, title: UiKey, body: (ctx: RenderContext) => React.ReactNode, status = 200): AppResponse {
  const variant = app.website.current().pages.flatMap((p) => p.sections).find((s) => s.type === "booking")?.variant ?? "standard";
  return visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => (
      <section className={`section booking booking-${variant} bookbox`}>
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
    "bookTitle",
    (ctx) => (
      <div className="box">
        <p>{ctx.ui(text)}</p>
        <DirectContact ctx={ctx} message={ctx.ui("apptWaText")} />
      </div>
    ),
    status,
  );

const lengthOf = (ctx: RenderContext, offer: Offer) => `${offer.minutes} ${ctx.ui("bookMinutes")}`;

async function start(app: AppContext, locale: string, status = 200): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const choices = bookable(app.website.current(), setup);
  if (!choices.length) return closedPage(app, locale, "bookNoDays", status);
  const people = setup.people.filter((p) => p.hours.length && choices.some((c) => offers(p, c.service.id)));
  return page(
    app,
    locale,
    "bookTitle",
    (ctx) => (
      <>
        <p>{ctx.ui("bookIntro")}</p>
        <div className="box">
          <form action={ctx.pathUrl("book/times")} method="get">
            <label>
              {ctx.ui("bookService")}
              <select name="service" required>
                {choices.map(({ service, offer }) => (
                  <option key={service.id} value={service.id}>
                    {[ctx.t(service.name), lengthOf(ctx, offer), ctx.t(service.price)].filter(Boolean).join(" · ")}
                  </option>
                ))}
              </select>
            </label>
            {people.length > 1 ? (
              <label>
                {ctx.ui("bookPerson")}
                <select name="person">
                  <option value="">{ctx.ui("bookAnyone")}</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {ctx.t(p.name)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <input type="hidden" name="lang" value={ctx.locale} />
            <button className="btn btn-solid" type="submit">
              {ctx.ui("bookSee")}
            </button>
          </form>
        </div>
      </>
    ),
    status,
  );
}

interface Choice {
  setup: Booking;
  offer: Offer;
  /** "" means anyone */
  person: string;
  people: Person[];
}

/** What was chosen on the first page, if the business offers it. */
async function choiceOf(app: AppContext, service: string, person: string): Promise<Choice | null> {
  const { setup } = await loadSetup(app);
  const offer = offerOf(setup, service);
  if (!offer || !bookable(app.website.current(), setup).some((c) => c.service.id === service)) return null;
  const all = peopleFor(setup, service);
  const people = person ? all.filter((p) => p.id === person) : all;
  return people.length ? { setup, offer, person, people } : null;
}

async function times(app: AppContext, locale: string, choice: Choice, asked: { date: string; after: string }, problem: { values?: Values; errors?: Errors; taken?: boolean; status?: number } = {}): Promise<AppResponse> {
  const { setup, offer, person, people } = choice;
  const site = app.website.current();
  const period = openPeriod(app, setup);
  const busy = await busyBetween(app, period.first, period.last);
  const freeOn = (date: string) => freeTimes(setup, offer, people, date, busy, period.earliest);

  const from = isDate(asked.after) && asked.after >= period.first && asked.after < period.last ? addDays(asked.after, 1) : period.first;
  const days: string[] = [];
  let more = false;
  for (let date = from; date <= period.last; date = addDays(date, 1)) {
    if (!freeOn(date).size) continue;
    if (days.length === DAYS_SHOWN) {
      more = true;
      break;
    }
    days.push(date);
  }
  const wanted = isDate(asked.date) && asked.date >= period.first && asked.date <= period.last && freeOn(asked.date).size ? asked.date : (days[0] ?? "");
  const free = wanted ? [...freeOn(wanted).keys()] : [];
  const service = site.content.services.find((s) => s.id === offer.service);
  const { values, errors } = problem;
  const channels = await channelsFor(app);
  const payer = payerOf(app.modules);
  const advance = payer?.ready(app) ? advanceOf(offer) : 0;

  return page(
    app,
    locale,
    "bookTitle",
    (ctx) => {
      const query = (extra: Record<string, string>) => `${ctx.pathUrl("book/times")}?${new URLSearchParams({ service: offer.service, ...(person && { person }), lang: ctx.locale, ...extra })}`;
      const chosen = people.find((p) => p.id === person);
      const field = (name: "name" | "phone" | "email", label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
        <label>
          {ctx.ui(label)}
          <input name={name} defaultValue={values?.[name]} aria-invalid={errors?.[name] ? true : undefined} {...props} />
          {problemOf(ctx, name, errors)}
        </label>
      );
      return (
        <>
          <p>
            <strong>{ctx.t(service?.name)}</strong> · {lengthOf(ctx, offer)}
            {chosen ? ` · ${ctx.t(chosen.name)}` : ""} — <a href={`${ctx.pathUrl("book")}?lang=${ctx.locale}`}>{ctx.ui("bookChange")}</a>
          </p>
          {problem.taken ? (
            <p className="warning" role="alert">
              {ctx.ui("bookTaken")}
            </p>
          ) : null}
          {wanted ? (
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
                <form action={ctx.pathUrl("book")} method="post">
                  <fieldset>
                    <legend>
                      {ctx.ui("bookTime")}: {formatDate(wanted, ctx.locale)}
                    </legend>
                    <div className="times">
                      {free.map((minutes) => (
                        <label key={minutes}>
                          <input type="radio" name="time" value={toClock(minutes)} required defaultChecked={values?.time === toClock(minutes)} />
                          <span>{formatTime(minutes, ctx.locale)}</span>
                        </label>
                      ))}
                    </div>
                    {problemOf(ctx, "time", errors)}
                  </fieldset>
                  {field("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
                  <div className="two">
                    {field("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
                    {field("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
                  </div>
                  {channels.email ? <p>{ctx.ui("bookEmailUpdates")}</p> : null}
                  {channels.whatsapp ? (
                    <label className="consent">
                      <input type="checkbox" name="whatsapp" value="yes" defaultChecked={values?.whatsapp === "yes"} />
                      <span>{ctx.ui("bookWaUpdates")}</span>
                    </label>
                  ) : null}
                  <input type="hidden" name="service" value={offer.service} />
                  <input type="hidden" name="person" value={person} />
                  <input type="hidden" name="date" value={wanted} />
                  <input type="hidden" name="locale" value={ctx.locale} />
                  {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
                  <div className="sr-only" aria-hidden="true">
                    <input name="company_url" tabIndex={-1} autoComplete="off" />
                  </div>
                  {advance && payer ? (
                    <p>
                      <strong>
                        {ctx.ui("bookAdvance")}: {formatMoney(advance, payer.currency(app), ctx.locale)}
                      </strong>
                      <br />
                      {ctx.ui("bookAdvanceNote")} {setup.holdMinutes} {ctx.ui("bookMinutes")}{sentenceEnd(ctx.locale)}
                    </p>
                  ) : (
                    <p>{ctx.ui(setup.mode === "instant" ? "bookInstantNote" : "bookApprovalNote")}</p>
                  )}
                  <Policy ctx={ctx} setup={setup} />
                  <label className="consent">
                    <input type="checkbox" name="consent" value="yes" required defaultChecked={values?.consent === "yes"} aria-invalid={errors?.consent ? true : undefined} />
                    <span>{ctx.ui("apptConsent")}</span>
                  </label>
                  {problemOf(ctx, "consent", errors)}
                  <button className="btn btn-solid" type="submit">
                    {ctx.ui(advance ? "bookPayGo" : "bookSend")}
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="box">
              <p>{ctx.ui("bookNoDays")}</p>
              <DirectContact ctx={ctx} message={ctx.ui("apptWaText")} />
            </div>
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

function Policy({ ctx, setup }: { ctx: RenderContext; setup: Booking }) {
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
  const attempts = await hit(app.db, `book-try:${visitor}`, rules.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);

  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return redirect(`/book?lang=${locale}`);

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const choice = await choiceOf(app, read("service", 200), read("person", 200));
  if (!choice) return start(app, locale, 400);
  const { setup, offer, people } = choice;
  const date = read("date", 20);
  const values: Values = { name: read("name", 200), phone: read("phone", 40), email: read("email", 300), time: read("time", 10), consent: read("consent", 5), whatsapp: read("whatsapp", 5) };
  const asked = { date, after: "" };
  const parsed = visitorSchema.safeParse(values);
  if (!parsed.success) {
    const errors: Errors = {};
    for (const issue of parsed.error.issues) errors[issue.path[0] as FieldName] = true;
    return times(app, locale, choice, asked, { values, errors, status: 400 });
  }

  const period = openPeriod(app, setup);
  const at = toMinutes(parsed.data.time);
  const within = isDate(date) && date >= period.first && date <= period.last;
  const busy = within ? await busyBetween(app, date, date) : [];
  const free = within ? freeTimes(setup, offer, people, date, busy, period.earliest).get(at) : undefined;
  if (!free) return times(app, locale, choice, asked, { values, taken: true, status: 409 });
  if ((await openForPhone(app, parsed.data.phone, period.first)) >= rules.perPhone) return closedPage(app, locale, "bookMany", 429);

  for (const [bucket, limit] of [[`book:${visitor}`, rules.perVisitor], ["book-all", rules.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }

  const key = newToken();
  const whatsapp = values.whatsapp === "yes" && (await channelsFor(app)).whatsapp;
  const service = site.content.services.find((s) => s.id === offer.service);
  const payer = payerOf(app.modules);
  // Without a payment account on the server, booking stays free, as it was.
  const advance = payer?.ready(app) ? advanceOf(offer) : 0;
  const until = holdUntil(now, setup.holdMinutes);
  // Where anyone will do, the next person is tried if the first was taken a moment ago.
  for (const id of byLoad(free, date, busy)) {
    const person = people.find((p) => p.id === id) as Person;
    const booking = await takeTime(
      app,
      {
        name: parsed.data.name,
        phone: parsed.data.phone,
        email: parsed.data.email,
        serviceId: offer.service,
        serviceName: pick(service?.name, site.locales.default, site.locales.default),
        personId: person.id,
        personName: pick(person.name, site.locales.default, site.locales.default),
        date,
        start: at,
        minutes: offer.minutes,
        buffer: offer.buffer,
        // A time that waits for an advance is never confirmed before it is paid.
        status: advance || setup.mode !== "instant" ? "pending" : "confirmed",
        source: "website",
        key,
        locale,
        whatsapp,
        ...(advance ? { advance: { amount: advance, holdUntil: until } } : {}),
      },
      { most: rules.perPhone, today: period.first },
    );
    if (booking && advance && payer) {
      await remember(app, booking, "visitor", "time held while the advance is paid");
      try {
        await payer.request(app, SOURCE, booking, { amount: advance, description: describe(pick(service?.name, locale, site.locales.default), date, at, locale), customer: { name: parsed.data.name, phone: parsed.data.phone }, expiresAt: until });
      } catch (error) {
        app.log(`${new Date().toISOString()} booking: the payment could not be started: ${(error as Error).message}`);
        const row = await app.db.get<BookingRow>("SELECT * FROM bookings WHERE id = ?", booking);
        if (row) await release(app, row, "void", "the payment could not be started; the time was released");
        return closedPage(app, locale, "bookPayFailed", 502);
      }
      await messengerOf(app.modules)?.announce(app, SOURCE, "payment-due", booking);
      return redirect(`/book/mine?key=${key}&new=1&lang=${locale}`);
    }
    if (booking) {
      await remember(app, booking, "visitor", "booked on the website");
      const messenger = messengerOf(app.modules);
      await messenger?.announce(app, SOURCE, setup.mode === "instant" ? "confirmed" : "received", booking);
      await messenger?.announce(app, SOURCE, "new", booking);
      return redirect(`/book/mine?key=${key}&new=1&lang=${locale}`);
    }
  }
  if ((await openForPhone(app, parsed.data.phone, period.first)) >= rules.perPhone) return closedPage(app, locale, "bookMany", 429);
  return times(app, locale, choice, asked, { values, taken: true, status: 409 });
}

/** Only the holder of the private address reaches a booking; the database keeps a fingerprint of it. */
async function mineOf(app: AppContext, key: string): Promise<BookingRow> {
  const mark = digest(key);
  const row = key.length > 20 && key.length < 100 ? await app.db.get<BookingRow>("SELECT * FROM bookings WHERE key_digest = ? OR id = (SELECT booking_id FROM booking_links WHERE digest = ?)", mark, mark) : undefined;
  if (!row) throw new HttpError(404, "That appointment was not found. Check the address, or contact the business.");
  return row;
}

function standing(app: AppContext, row: BookingRow, setup: Booking) {
  const now = clockNow(app);
  const present = moment(now.date, now.minutes);
  const over = moment(row.date, row.start + row.minutes) <= present;
  const open = OPEN.includes(row.status) && !over;
  const title: UiKey = row.status === "cancelled" ? "bookCancelledTitle" : row.status === "declined" ? "bookDeclinedTitle" : !open ? "bookPastTitle" : row.status === "confirmed" ? "bookConfirmedTitle" : row.pay === "due" ? "bookDueTitle" : "bookPendingTitle";
  // A time that is only held for a payment can always be given up.
  return { title, open, mayCancel: open && (row.pay === "due" || present + setup.cancelHours * 60 < moment(row.date, row.start)) };
}

async function mine(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const key = request.query.get("key") ?? "";
  let row = await mineOf(app, key);
  const payer = payerOf(app.modules);
  // The payment service is asked directly; the visitor's own word that they paid is not used.
  if (row.pay === "due" && payer && (await hit(app.db, `pay-check:${row.id}`, 20, HOUR, app.now())).allowed) {
    await payer.refresh(app, SOURCE, row.id);
    row = await mineOf(app, key);
  }
  const payment = row.pay === "due" ? await payer?.status(app, SOURCE, row.id) : null;
  const site = app.website.current();
  const locale = language(site, request.query.get("lang") ?? row.locale);
  const { setup } = await loadSetup(app);
  const { title, open, mayCancel } = standing(app, row, setup);
  const service = site.content.services.find((s) => s.id === row.service_id);
  const person = setup.people.find((p) => p.id === row.person_id);
  return page(app, locale, title, (ctx) => (
    <>
      <div className="box">
        <dl>
          <div>
            <dt>{ctx.ui("bookService")}</dt>
            <dd>{service ? ctx.t(service.name) : row.service_name}</dd>
          </div>
          <div>
            <dt>{ctx.ui("bookPerson")}</dt>
            <dd>{person ? ctx.t(person.name) : row.person_name}</dd>
          </div>
          <div>
            <dt>{ctx.ui("bookWhen")}</dt>
            <dd>
              {formatDate(row.date, ctx.locale)}, {formatTime(row.start, ctx.locale)} · {row.minutes} {ctx.ui("bookMinutes")}
            </dd>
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
      {open ? <p>{ctx.ui("bookKeep")}</p> : null}
      <Policy ctx={ctx} setup={setup} />
      {mayCancel ? (
        <form action={ctx.pathUrl("book/cancel")} method="post">
          <input type="hidden" name="key" value={key} />
          <input type="hidden" name="lang" value={ctx.locale} />
          <label className="consent">
            <input type="checkbox" name="confirm" value="yes" required />
            <span>{ctx.ui("bookCancelSure")}</span>
          </label>
          <button className="btn btn-ghost" type="submit">
            {ctx.ui("bookCancel")}
          </button>
        </form>
      ) : open ? (
        <>
          <p>{ctx.ui("bookCancelLate")}</p>
          <DirectContact ctx={ctx} message={ctx.ui("apptWaText")} />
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
  const attempts = await hit(app.db, `book-try:${visitor}`, limits(app).perVisitor * 6, HOUR, app.now());
  const locale = language(app.website.current(), request.form.get("lang") ?? "");
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);
  const key = request.form.get("key") ?? "";
  const row = await mineOf(app, key);
  const { setup } = await loadSetup(app);
  if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to cancel");
  const cannot = new HttpError(409, "This appointment can no longer be cancelled here. Please contact the business.");
  if (!standing(app, row, setup).mayCancel) throw cannot;
  if (row.pay === "due") {
    // Only held for a payment: nobody was told about it, so nobody is told it ended.
    if (!(await release(app, row, "void", "cancelled by the visitor before paying"))) throw cannot;
    await payerOf(app.modules)?.cancel(app, SOURCE, row.id);
    return redirect(`/book/mine?key=${encodeURIComponent(key)}&lang=${locale}`);
  }
  if (!(await setStatus(app, row, "cancelled"))) throw cannot;
  await remember(app, row.id, "visitor", "cancelled by the visitor");
  await messengerOf(app.modules)?.announce(app, SOURCE, "visitor-cancelled", row.id);
  return redirect(`/book/mine?key=${encodeURIComponent(key)}&lang=${locale}`);
}

export const publicRoutes: Route[] = [
  { method: "GET", path: "/book", access: PUBLIC, csrf: "none", description: "Choose a service to book", handler: (request, app) => start(app, language(app.website.current(), request.query.get("lang") ?? "")) },
  {
    method: "GET",
    path: "/book/times",
    access: PUBLIC,
    csrf: "none",
    description: "Free days and times",
    async handler(request, app) {
      const read = (name: string) => (request.query.get(name) ?? "").slice(0, 200);
      const locale = language(app.website.current(), read("lang"));
      const choice = await choiceOf(app, read("service"), read("person"));
      return choice ? times(app, locale, choice, { date: read("date"), after: read("after") }) : start(app, locale, 400);
    },
  },
  { method: "POST", path: "/book", access: PUBLIC, csrf: "origin", description: "Book a free time", handler: book },
  { method: "GET", path: "/book/mine", access: PUBLIC, csrf: "none", description: "One appointment, through its private address", handler: mine },
  { method: "POST", path: "/book/cancel", access: PUBLIC, csrf: "origin", description: "Cancel an appointment through its private address", handler: cancel },
];
