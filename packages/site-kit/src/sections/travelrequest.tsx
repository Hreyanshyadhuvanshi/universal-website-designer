/**
 * Requests with dates: a stay, a trip or a ride. A dynamic website receives the request
 * itself; every other website offers WhatsApp and a call. It is always a request, never a
 * confirmed booking, and nothing is paid here. No identity documents are asked for.
 */
import type { RenderContext, SectionDef } from "../context";
import type { UiKey } from "../i18n";
import { pick } from "../i18n";
import { DirectContact, Head, requestCss, sectionClass } from "../parts";
import type { LText, SiteConfig } from "../schema";

const css = requestCss(".travelrequest");

export const TRAVEL_KINDS = ["stay", "tour", "ride"] as const;
export type TravelKind = (typeof TRAVEL_KINDS)[number];
export const MAX_NIGHTS = 60;
export const LIMITS = {
  stay: { people: 50, children: 30, rooms: 20 },
  tour: { people: 100, children: 0, rooms: 0 },
  ride: { people: 60, children: 0, rooms: 0 },
} as const;

export interface TravelValues {
  name: string;
  phone: string;
  email: string;
  choice: string;
  date: string;
  endDate: string;
  time: string;
  people: string;
  children: string;
  rooms: string;
  from: string;
  to: string;
  note: string;
  consent: string;
}
export type TravelErrors = Partial<Record<keyof TravelValues, boolean>>;

const MESSAGES: Record<keyof TravelValues, UiKey> = {
  name: "errName",
  phone: "errPhone",
  email: "errEmail",
  choice: "errChoice",
  date: "errDate",
  endDate: "errReturn",
  time: "errTime",
  people: "errCount",
  children: "errCount",
  rooms: "errCount",
  from: "errPlace",
  to: "errPlace",
  note: "errShorter",
  consent: "errConsent",
};

const WORDS: Record<TravelKind, { choice: UiKey; date: UiKey; people: UiKey; send: UiKey; note: UiKey; whatsapp: UiKey }> = {
  stay: { choice: "travelRoom", date: "travelCheckIn", people: "travelAdults", send: "travelSendStay", note: "travelStayNote", whatsapp: "travelWaStay" },
  tour: { choice: "travelPackage", date: "travelStart", people: "travelPeople", send: "travelSendTour", note: "travelTourNote", whatsapp: "travelWaTour" },
  ride: { choice: "travelCar", date: "travelRideDate", people: "travelPassengers", send: "travelSendRide", note: "travelRideNote", whatsapp: "travelWaRide" },
};

/** The kinds of request this website offers, decided by the sections on its pages. */
export const travelKinds = (site: SiteConfig): TravelKind[] => TRAVEL_KINDS.filter((kind) => site.pages.some((p) => p.sections.some((s) => s.type === "travelrequest" && s.variant === kind)));

/** The rooms, packages or cars that can be named: the website's services, in the default language. */
export function travelChoices(site: SiteConfig): { value: string; name: LText }[] {
  const all = site.content.services.map((s) => ({ value: pick(s.name, site.locales.default, site.locales.default), name: s.name }));
  return [...new Map(all.map((c) => [c.value, c])).values()];
}

export const storesTravel = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("travel-requests");

export function TravelForm({ ctx, kind, values, errors, dates }: { ctx: RenderContext; kind: TravelKind; values?: TravelValues; errors?: TravelErrors; dates?: { min: string; max: string } }) {
  const words = WORDS[kind];
  const invalid = (key: keyof TravelValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof TravelValues) =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(key === "endDate" && kind === "stay" ? "errCheckOut" : MESSAGES[key])}
      </span>
    ) : null;
  const input = (key: keyof TravelValues, label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>
      {ctx.ui(label)}
      <input name={key} defaultValue={values?.[key]} aria-invalid={invalid(key)} {...props} />
      {problem(key)}
    </label>
  );
  const count = (key: "people" | "children" | "rooms", label: UiKey, min: number, start: string) => (
    <label>
      {ctx.ui(label)}
      <input name={key} type="number" inputMode="numeric" required min={min} max={LIMITS[kind][key]} defaultValue={values?.[key] ?? start} aria-invalid={invalid(key)} />
      {problem(key)}
    </label>
  );
  const day = (key: "date" | "endDate", label: UiKey, required: boolean) => input(key, label, { type: "date", required, min: dates?.min, max: dates?.max });
  const choices = travelChoices(ctx.site);
  return (
    <form action={ctx.pathUrl("travel-request")} method="post">
      {input("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
      <div className="two">
        {input("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
        {input("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
      </div>
      {choices.length ? (
        <label>
          {ctx.ui(words.choice)}
          <select name="choice" defaultValue={values?.choice ?? ""} aria-invalid={invalid("choice")}>
            <option value="">{ctx.ui("apptNoChoice")}</option>
            {choices.map((c) => (
              <option key={c.value} value={c.value}>
                {ctx.t(c.name)}
              </option>
            ))}
          </select>
          {problem("choice")}
        </label>
      ) : null}
      {kind === "ride" ? (
        <>
          {input("from", "travelPickup", { required: true, maxLength: 200 })}
          {input("to", "travelDrop", { required: true, maxLength: 200 })}
          <div className="two">
            {day("date", words.date, true)}
            {input("time", "travelRideTime", { type: "time", required: true })}
          </div>
          <div className="two">
            {day("endDate", "travelReturn", false)}
            {count("people", words.people, 1, "1")}
          </div>
        </>
      ) : kind === "stay" ? (
        <>
          <div className="two">
            {day("date", words.date, true)}
            {day("endDate", "travelCheckOut", true)}
          </div>
          <div className="two">
            {count("people", words.people, 1, "2")}
            {count("children", "travelChildren", 0, "0")}
          </div>
          {count("rooms", "travelRooms", 1, "1")}
        </>
      ) : (
        <>
          <div className="two">
            {day("date", words.date, true)}
            {day("endDate", "travelReturn", false)}
          </div>
          <div className="two">
            {count("people", words.people, 1, "2")}
            {input("from", "travelFrom", { maxLength: 100 })}
          </div>
        </>
      )}
      <label>
        {ctx.ui("travelNote")}
        <textarea name="note" rows={3} maxLength={kind === "tour" ? 1000 : 500} defaultValue={values?.note} aria-invalid={invalid("note")} />
        {problem("note")}
      </label>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="locale" value={ctx.locale} />
      {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
      <div className="sr-only" aria-hidden="true">
        <input name="company_url" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="consent">
        <input type="checkbox" name="consent" value="yes" required defaultChecked={values?.consent === "yes"} aria-invalid={invalid("consent")} />
        <span>{ctx.ui("apptConsent")}</span>
      </label>
      {problem("consent")}
      <button className="btn btn-solid" type="submit">
        {ctx.ui(words.send)}
      </button>
    </form>
  );
}

export const section: SectionDef = {
  type: "travelrequest",
  version: "1.0.0",
  description: "Booking, trip or ride request with dates: a stored form on dynamic websites, otherwise WhatsApp and call buttons.",
  variants: TRAVEL_KINDS,
  css,
  render(ctx, s) {
    const kind = TRAVEL_KINDS.find((k) => k === s.variant) ?? "stay";
    const { hours } = ctx.site.business;
    return (
      <section className={sectionClass("travelrequest", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="cols">
            <div className="notes">
              <p>{ctx.ui(WORDS[kind].note)}</p>
              {hours.length ? (
                <div>
                  <p className="eyebrow">{ctx.ui("hours")}</p>
                  {hours.map((h) => (
                    <p key={ctx.t(h.days)}>
                      {ctx.t(h.days)}: {ctx.t(h.time)}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="box">{storesTravel(ctx) ? <TravelForm ctx={ctx} kind={kind} /> : <DirectContact ctx={ctx} message={ctx.ui(WORDS[kind].whatsapp)} />}</div>
          </div>
        </div>
      </section>
    );
  },
};
