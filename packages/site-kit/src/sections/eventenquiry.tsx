/**
 * Creative and event work: an enquiry about a date (a wedding, a shoot, a function) or about a
 * project. A dynamic website receives it; every other website offers WhatsApp and a call.
 * No date is booked, no availability is shown and nothing is paid here.
 */
import type { RenderContext, SectionDef } from "../context";
import type { UiKey } from "../i18n";
import { DirectContact, Head, requestCss, sectionClass } from "../parts";
import type { SiteConfig } from "../schema";

export const ENQUIRY_KINDS = ["event", "project"] as const;
export type EnquiryKind = (typeof ENQUIRY_KINDS)[number];
/** The longest event a form takes, counted in days after the first one. */
export const MAX_EVENT_DAYS = 30;
export const MAX_GUESTS = 100_000;
export const MAX_PLACE = 150;
export const MAX_ABOUT = 1000;

export interface EnquiryValues {
  name: string;
  phone: string;
  email: string;
  service: string;
  date: string;
  endDate: string;
  place: string;
  guests: string;
  details: string;
  consent: string;
}
export type EnquiryErrors = Partial<Record<keyof EnquiryValues, boolean>>;

const MESSAGES: Record<keyof EnquiryValues, UiKey> = { name: "errName", phone: "errPhone", email: "errEmail", service: "errChoice", date: "errDate", endDate: "errEndDate", place: "errShorter", guests: "errCount", details: "errDetails", consent: "errConsent" };

export const storesEnquiries = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("event-enquiries");
/** The kinds of enquiry this website offers, decided by the forms on its pages. */
export const offeredEnquiries = (site: SiteConfig) => ENQUIRY_KINDS.filter((kind) => site.pages.some((p) => p.sections.some((s) => s.type === "eventenquiry" && s.variant === kind)));

export function EventEnquiryForm({ ctx, kind, values, errors, dates }: { ctx: RenderContext; kind: EnquiryKind; values?: EnquiryValues; errors?: EnquiryErrors; dates?: { min: string; max: string } }) {
  const invalid = (key: keyof EnquiryValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof EnquiryValues) =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(key === "details" && kind === "event" ? "errNeedMatter" : MESSAGES[key])}
      </span>
    ) : null;
  const input = (key: keyof EnquiryValues, label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>
      {ctx.ui(label)}
      <input name={key} defaultValue={values?.[key]} aria-invalid={invalid(key)} {...props} />
      {problem(key)}
    </label>
  );
  const { services } = ctx.site.content;
  const event = kind === "event";
  return (
    <form action={ctx.pathUrl("event-enquiry")} method="post">
      {input("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
      <div className="two">
        {input("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
        {input("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
      </div>
      {services.length ? (
        <label>
          {ctx.ui("consultService")}
          <select name="service" defaultValue={values?.service ?? ""} aria-invalid={invalid("service")}>
            <option value="">{ctx.ui("consultNoService")}</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {ctx.t(s.name)}
              </option>
            ))}
          </select>
          {problem("service")}
        </label>
      ) : null}
      {event ? (
        <>
          <div className="two">
            {input("date", "eventDate", { type: "date", required: true, min: dates?.min, max: dates?.max })}
            {input("endDate", "eventEnd", { type: "date", min: dates?.min })}
          </div>
          <div className="two">
            {input("place", "eventPlace", { maxLength: MAX_PLACE })}
            {input("guests", "eventGuests", { type: "number", min: 1, max: MAX_GUESTS, inputMode: "numeric" })}
          </div>
        </>
      ) : (
        input("date", "projectDate", { type: "date", min: dates?.min, max: dates?.max })
      )}
      <label>
        {ctx.ui(event ? "eventDetails" : "projectDetails")}
        <textarea name="details" rows={4} maxLength={MAX_ABOUT} required={!event || !services.length} defaultValue={values?.details} aria-invalid={invalid("details")} />
        {problem("details")}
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
        {ctx.ui(event ? "eventSend" : "projectSend")}
      </button>
    </form>
  );
}

const css = requestCss(".eventbox");

export const section: SectionDef = {
  type: "eventenquiry",
  version: "1.0.0",
  description: "Enquiry about an event date, or about a project.",
  variants: ENQUIRY_KINDS,
  css,
  render(ctx, s) {
    const kind = s.variant as EnquiryKind;
    const { hours } = ctx.site.business;
    return (
      <section className={sectionClass("eventenquiry", s, "eventbox")}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="cols">
            <div className="notes">
              <p>{ctx.ui(kind === "event" ? "eventNote" : "projectNote")}</p>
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
            <div className="box">{storesEnquiries(ctx) ? <EventEnquiryForm ctx={ctx} kind={kind} /> : <DirectContact ctx={ctx} message={ctx.ui(kind === "event" ? "eventWa" : "projectWa")} />}</div>
          </div>
        </div>
      </section>
    );
  },
};
