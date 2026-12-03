/**
 * Appointment request. A dynamic website receives the request itself; every other
 * website offers WhatsApp and a call. It is always a request, never a confirmed booking.
 */
import type { RenderContext, SectionDef } from "../context";
import { pick } from "../i18n";
import { DirectContact, Head, requestCss, sectionClass } from "../parts";
import type { LText, SiteConfig } from "../schema";

const css = requestCss(".appointment");

export const APPOINTMENT_TIMES = ["any", "morning", "afternoon", "evening"] as const;
export type AppointmentTime = (typeof APPOINTMENT_TIMES)[number];
export const TIME_LABELS = { any: "apptAny", morning: "apptMorning", afternoon: "apptAfternoon", evening: "apptEvening" } as const;

export interface AppointmentValues {
  name: string;
  phone: string;
  email: string;
  service: string;
  person: string;
  date: string;
  time: string;
  consent: string;
}
export type AppointmentErrors = Partial<Record<keyof AppointmentValues, boolean>>;

const MESSAGES = { name: "errName", phone: "errPhone", email: "errEmail", service: "errChoice", person: "errChoice", date: "errDate", time: "errChoice", consent: "errConsent" } as const;

/** What a visitor may ask for: a service or, where the business has them, one of its plans. */
export const askableFor = (site: SiteConfig): { name: LText }[] => [...site.content.services, ...site.content.plans];

/** What a choice sends back: the name in the default language, so staff always read the same one. */
export const choiceValue = (site: SiteConfig, name: LText) => pick(name, site.locales.default, site.locales.default);

export const storesAppointments = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("appointment-requests");

export function AppointmentForm({ ctx, values, errors, dates }: { ctx: RenderContext; values?: AppointmentValues; errors?: AppointmentErrors; dates?: { min: string; max: string } }) {
  const invalid = (key: keyof AppointmentValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof AppointmentValues) =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(MESSAGES[key])}
      </span>
    ) : null;
  const { team, plans } = ctx.site.content;
  // The same name entered twice is offered once.
  const askable = [...new Map(askableFor(ctx.site).map((item) => [choiceValue(ctx.site, item.name), item])).values()];
  const choice = (key: "service" | "person", label: "apptService" | "apptServicePlan" | "apptPerson", list: { name: LText }[]) =>
    list.length ? (
      <label>
        {ctx.ui(label)}
        <select name={key} defaultValue={values?.[key] ?? ""} aria-invalid={invalid(key)}>
          <option value="">{ctx.ui("apptNoChoice")}</option>
          {list.map((item) => (
            <option key={choiceValue(ctx.site, item.name)} value={choiceValue(ctx.site, item.name)}>
              {ctx.t(item.name)}
            </option>
          ))}
        </select>
        {problem(key)}
      </label>
    ) : null;
  return (
    <form action={ctx.pathUrl("appointment-request")} method="post">
      <label>
        {ctx.ui("yourName")}
        <input name="name" required maxLength={100} autoComplete="name" defaultValue={values?.name} aria-invalid={invalid("name")} />
        {problem("name")}
      </label>
      <div className="two">
        <label>
          {ctx.ui("yourPhone")}
          <input name="phone" type="tel" required maxLength={20} autoComplete="tel" defaultValue={values?.phone} aria-invalid={invalid("phone")} />
          {problem("phone")}
        </label>
        <label>
          {ctx.ui("yourEmail")}
          <input name="email" type="email" maxLength={254} autoComplete="email" defaultValue={values?.email} aria-invalid={invalid("email")} />
          {problem("email")}
        </label>
      </div>
      {choice("service", plans.length ? "apptServicePlan" : "apptService", askable)}
      {choice("person", "apptPerson", team)}
      <div className="two">
        <label>
          {ctx.ui("apptDate")}
          <input name="date" type="date" required min={dates?.min} max={dates?.max} defaultValue={values?.date} aria-invalid={invalid("date")} />
          {problem("date")}
        </label>
        <label>
          {ctx.ui("apptTime")}
          <select name="time" defaultValue={values?.time || "any"} aria-invalid={invalid("time")}>
            {APPOINTMENT_TIMES.map((t) => (
              <option key={t} value={t}>
                {ctx.ui(TIME_LABELS[t])}
              </option>
            ))}
          </select>
          {problem("time")}
        </label>
      </div>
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
        {ctx.ui("apptSend")}
      </button>
    </form>
  );
}

export const section: SectionDef = {
  type: "appointment",
  version: "1.0.0",
  description: "Appointment request: a stored form on dynamic websites, otherwise WhatsApp and call buttons.",
  variants: ["clinic", "standard"],
  css,
  render(ctx, s) {
    const { hours } = ctx.site.business;
    return (
      <section className={sectionClass("appointment", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="cols">
            <div className="notes">
              <p>{ctx.ui("apptNotConfirmed")}</p>
              {s.variant === "clinic" ? <p className="warning">{ctx.ui("apptEmergency")}</p> : null}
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
            <div className="box">{storesAppointments(ctx) ? <AppointmentForm ctx={ctx} /> : <DirectContact ctx={ctx} message={ctx.ui("apptWaText")} />}</div>
          </div>
        </div>
      </section>
    );
  },
};
