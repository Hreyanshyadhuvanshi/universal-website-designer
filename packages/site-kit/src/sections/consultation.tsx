/**
 * Professional services: the consultation request, and the papers a client should keep ready
 * for each service, exactly as the business lists them. A dynamic website receives the request
 * itself; every other website offers WhatsApp and a call. Nothing is confirmed, advised or paid
 * here, and no documents are uploaded.
 */
import type { RenderContext, SectionDef } from "../context";
import type { UiKey } from "../i18n";
import { Actions, DirectContact, Head, Included, requestCss, sectionClass } from "../parts";
import type { Service, SiteConfig } from "../schema";

export const MEETINGS = ["", "office", "phone", "online"] as const;
export const MEETING_LABELS = { office: "meetOffice", phone: "meetPhone", online: "meetOnline" } as const;
export const CONSULT_TIMES = ["any", "morning", "afternoon", "evening"] as const;
export type ConsultTime = (typeof CONSULT_TIMES)[number];
export const CONSULT_TIME_LABELS = { any: "apptAny", morning: "apptMorning", afternoon: "apptAfternoon", evening: "apptEvening" } as const;
export const MAX_MATTER = 500;

export interface ConsultValues {
  name: string;
  phone: string;
  email: string;
  organisation: string;
  service: string;
  meeting: string;
  date: string;
  time: string;
  matter: string;
  consent: string;
}
export type ConsultErrors = Partial<Record<keyof ConsultValues, boolean>>;

const MESSAGES: Record<keyof ConsultValues, UiKey> = { name: "errName", phone: "errPhone", email: "errEmail", organisation: "errShorter", service: "errChoice", meeting: "errChoice", date: "errDate", time: "errChoice", matter: "errShorter", consent: "errConsent" };

export const storesConsultations = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("consultation-requests");

const filled = (text: Service["documents"]) => (typeof text === "string" ? [text] : Object.values(text)).some((v) => v?.trim());
/** Services for which the business has listed papers. */
export const withDocuments = (site: SiteConfig) => site.content.services.filter((s) => filled(s.documents));

/** `empty` means that neither a service was chosen nor anything written. */
export function ConsultationForm({ ctx, values, errors, empty, dates }: { ctx: RenderContext; values?: ConsultValues; errors?: ConsultErrors; empty?: boolean; dates?: { min: string; max: string } }) {
  const invalid = (key: keyof ConsultValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof ConsultValues) =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(key === "matter" && empty ? "errNeedMatter" : MESSAGES[key])}
      </span>
    ) : null;
  const input = (key: keyof ConsultValues, label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>
      {ctx.ui(label)}
      <input name={key} defaultValue={values?.[key]} aria-invalid={invalid(key)} {...props} />
      {problem(key)}
    </label>
  );
  const select = (key: keyof ConsultValues, label: UiKey, fallback: string, options: [string, string][]) => (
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
  const services = ctx.site.content.services;
  return (
    <form action={ctx.pathUrl("consultation-request")} method="post">
      {input("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
      <div className="two">
        {input("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
        {input("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
      </div>
      {input("organisation", "consultOrg", { maxLength: 100, autoComplete: "organization" })}
      <div className="two">
        {services.length ? select("service", "consultService", "", [["", ctx.ui("consultNoService")], ...services.map((s): [string, string] => [s.id, ctx.t(s.name)])]) : null}
        {select("meeting", "consultMeet", "", MEETINGS.map((m): [string, string] => [m, ctx.ui(m ? MEETING_LABELS[m] : "apptNoChoice")]))}
      </div>
      <div className="two">
        {input("date", "apptDate", { type: "date", required: true, min: dates?.min, max: dates?.max })}
        {select("time", "apptTime", "any", CONSULT_TIMES.map((t): [string, string] => [t, ctx.ui(CONSULT_TIME_LABELS[t])]))}
      </div>
      <label>
        {ctx.ui("consultMatter")}
        <textarea name="matter" rows={4} maxLength={MAX_MATTER} defaultValue={values?.matter} aria-invalid={invalid("matter")} />
        {problem("matter")}
      </label>
      <p className="muted small">{ctx.ui("consultPrivacy")}</p>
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
        {ctx.ui("consultSend")}
      </button>
    </form>
  );
}

const css = `${requestCss(".consultbox")}
.consultbox .small{margin:0;font-size:.92rem}
.consultation-checklist .papers{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));gap:1.25rem;align-items:start}
.consultation-checklist .paper{background:var(--bg);color:var(--text);border:1px solid var(--border);border-top:3px solid var(--primary);border-radius:calc(var(--radius) * 1.2);padding:clamp(1.25rem,2.5vw,1.75rem);overflow-wrap:anywhere}
.consultation-checklist h3{margin:0 0 .75rem;font-size:1.25rem}
.consultation-checklist .included{margin:0}
.consultation-checklist .included li{display:block;position:relative;padding:.2rem 0 .2rem 1.4rem;margin:0;background:none;border:0}
.consultation-checklist .after{margin:1.5rem 0 0}
`;

export const section: SectionDef = {
  type: "consultation",
  version: "1.0.0",
  description: "Consultation request, and the documents to keep ready for each service.",
  variants: ["request", "checklist"],
  css,
  hasContent: (site, s) => s.variant !== "checklist" || withDocuments(site).length > 0,
  render(ctx, s) {
    if (s.variant === "checklist") {
      return (
        <section className={sectionClass("consultation", s)}>
          <div className="wrap">
            <Head ctx={ctx} section={s} />
            <div className="papers">
              {withDocuments(ctx.site).map((service) => (
                <article className="paper" key={service.id}>
                  <h3>{ctx.t(service.name)}</h3>
                  <Included text={ctx.t(service.documents)} />
                </article>
              ))}
            </div>
            <p className="muted after">{ctx.ui("docsNote")}</p>
            <Actions ctx={ctx} section={s} />
          </div>
        </section>
      );
    }
    const { hours } = ctx.site.business;
    const list = ctx.site.pages.find((p) => p.sections.some((x) => x.type === "consultation" && x.variant === "checklist"));
    const checklist = list?.sections.find((x) => x.type === "consultation" && x.variant === "checklist");
    return (
      <section className={sectionClass("consultation", s, "consultbox")}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="cols">
            <div className="notes">
              <p>{ctx.ui("consultNote")}</p>
              {list && checklist && withDocuments(ctx.site).length ? (
                <p>
                  <a href={`${ctx.page?.id === list.id ? "" : ctx.pageUrl(list.id)}#${checklist.id}`}>{ctx.ui("docsTitle")} →</a>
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
            <div className="box">{storesConsultations(ctx) ? <ConsultationForm ctx={ctx} /> : <DirectContact ctx={ctx} message={ctx.ui("consultWa")} />}</div>
          </div>
        </div>
      </section>
    );
  },
};
