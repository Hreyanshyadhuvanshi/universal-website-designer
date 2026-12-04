/**
 * Trades and transport: the service request (a job at an address) and the pick-up request (from
 * one address to another). A dynamic website receives the request itself; every other website
 * offers WhatsApp and a call. Nothing is confirmed, priced or paid here.
 */
import type { RenderContext, SectionDef } from "../context";
import type { UiKey } from "../i18n";
import { pick } from "../i18n";
import { DirectContact, Head, requestCss, sectionClass } from "../parts";
import type { SiteConfig } from "../schema";

export const JOB_KINDS = ["job", "move"] as const;
export type JobKind = (typeof JOB_KINDS)[number];
export const JOB_TIMES = ["any", "morning", "afternoon", "evening"] as const;
export type JobTime = (typeof JOB_TIMES)[number];
export const JOB_TIME_LABELS = { any: "apptAny", morning: "apptMorning", afternoon: "apptAfternoon", evening: "apptEvening" } as const;
export const MAX_ADDRESS = 300;
export const MAX_DETAILS = 1000;

export interface JobValues {
  name: string;
  phone: string;
  email: string;
  service: string;
  area: string;
  address: string;
  destination: string;
  details: string;
  date: string;
  time: string;
  consent: string;
}
export type JobErrors = Partial<Record<keyof JobValues, boolean>>;

const MESSAGES: Record<keyof JobValues, UiKey> = { name: "errName", phone: "errPhone", email: "errEmail", service: "errChoice", area: "errChoice", address: "errAddress", destination: "errAddress", details: "errDetails", date: "errDate", time: "errChoice", consent: "errConsent" };

export const storesJobs = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("service-requests");
/** The kinds of request this website offers, decided by the forms on its pages. */
export const offeredKinds = (site: SiteConfig) => JOB_KINDS.filter((kind) => site.pages.some((p) => p.sections.some((s) => s.type === "servicerequest" && s.variant === kind)));
/** Areas as the business reads them: the value a visitor sends and the office sees. */
export const areaNames = (site: SiteConfig) => site.content.areas.map((a) => pick(a.name, site.locales.default, site.locales.default));

export function ServiceRequestForm({ ctx, kind, values, errors, dates }: { ctx: RenderContext; kind: JobKind; values?: JobValues; errors?: JobErrors; dates?: { min: string; max: string } }) {
  const invalid = (key: keyof JobValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof JobValues) =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(MESSAGES[key])}
      </span>
    ) : null;
  const input = (key: keyof JobValues, label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>
      {ctx.ui(label)}
      <input name={key} defaultValue={values?.[key]} aria-invalid={invalid(key)} {...props} />
      {problem(key)}
    </label>
  );
  const select = (key: keyof JobValues, label: UiKey, fallback: string, options: [string, string][]) => (
    <label>
      {ctx.ui(label)}
      <select name={key} defaultValue={values?.[key] ?? fallback} aria-invalid={invalid(key)}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
      {problem(key)}
    </label>
  );
  const area = (key: keyof JobValues, label: UiKey, rows: number, max: number, autoComplete?: string) => (
    <label>
      {ctx.ui(label)}
      <textarea name={key} rows={rows} maxLength={max} required autoComplete={autoComplete} defaultValue={values?.[key]} aria-invalid={invalid(key)} />
      {problem(key)}
    </label>
  );
  const { services, areas } = ctx.site.content;
  const names = areaNames(ctx.site);
  return (
    <form action={ctx.pathUrl("service-request")} method="post">
      {input("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
      <div className="two">
        {input("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
        {input("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
      </div>
      {services.length ? select("service", "consultService", "", [["", ctx.ui("consultNoService")], ...services.map((s): [string, string] => [s.id, ctx.t(s.name)])]) : null}
      {kind === "job" ? (
        <>
          {areas.length ? select("area", "jobArea", "", [["", ctx.ui("jobAreaOther")], ...areas.map((a, i): [string, string] => [names[i] as string, ctx.t(a.name)])]) : input("area", "jobAreaText", { maxLength: 100 })}
          {area("address", "jobAddress", 2, MAX_ADDRESS, "street-address")}
        </>
      ) : (
        <>
          {area("address", "jobFrom", 2, MAX_ADDRESS)}
          {area("destination", "jobTo", 2, MAX_ADDRESS)}
        </>
      )}
      {area("details", kind === "job" ? "jobDetails" : "jobLoad", 4, MAX_DETAILS)}
      <div className="two">
        {input("date", "apptDate", { type: "date", required: true, min: dates?.min, max: dates?.max })}
        {select("time", "apptTime", "any", JOB_TIMES.map((t): [string, string] => [t, ctx.ui(JOB_TIME_LABELS[t])]))}
      </div>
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
        {ctx.ui(kind === "job" ? "jobSend" : "moveSend")}
      </button>
    </form>
  );
}

const css = requestCss(".jobbox");

export const section: SectionDef = {
  type: "servicerequest",
  version: "1.0.0",
  description: "Service request for a job at an address, or a pick-up request from one address to another.",
  variants: JOB_KINDS,
  css,
  render(ctx, s) {
    const kind = s.variant as JobKind;
    const { hours } = ctx.site.business;
    const tel = ctx.telUrl();
    return (
      <section className={sectionClass("servicerequest", s, "jobbox")}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="cols">
            <div className="notes">
              <p>{ctx.ui(kind === "job" ? "jobNote" : "moveNote")}</p>
              <p className="warning">{ctx.ui("jobDanger")}</p>
              {tel ? (
                <p>
                  {ctx.ui("jobUrgent")} <a href={tel}>{ctx.site.business.phone}</a>
                </p>
              ) : null}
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
            <div className="box">{storesJobs(ctx) ? <ServiceRequestForm ctx={ctx} kind={kind} /> : <DirectContact ctx={ctx} message={ctx.ui(kind === "job" ? "jobWa" : "moveWa")} />}</div>
          </div>
        </div>
      </section>
    );
  },
};
