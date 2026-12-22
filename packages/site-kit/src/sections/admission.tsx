/**
 * Admission enquiry. A dynamic website receives the enquiry itself; every other website
 * offers WhatsApp and a call. It never reserves a seat. Only what is needed to call back
 * is asked for: no date of birth, marks, documents or identity numbers.
 */
import type { RenderContext, SectionDef } from "../context";
import { pick, type UiKey } from "../i18n";
import { DirectContact, Head, requestCss, sectionClass } from "../parts";
import type { LText, SiteConfig } from "../schema";

const css = requestCss(".admission");

export interface AdmissionValues {
  student: string;
  guardian: string;
  phone: string;
  email: string;
  course: string;
  batch: string;
  level: string;
  message: string;
  consent: string;
}
export type AdmissionErrors = Partial<Record<keyof AdmissionValues, boolean>>;

const MESSAGES: Record<keyof AdmissionValues, UiKey> = {
  student: "errStudent",
  guardian: "errShorter",
  phone: "errPhone",
  email: "errEmail",
  course: "errChoice",
  batch: "errChoice",
  level: "errShorter",
  message: "errShorter",
  consent: "errConsent",
};

export interface Choice {
  /** What is sent and stored: the text in the default language, so staff always read the same one */
  value: string;
  parts: LText[];
}

const joined = (site: SiteConfig, parts: LText[]) => parts.map((text) => pick(text, site.locales.default, site.locales.default)).filter(Boolean).join(" · ");

function choices(site: SiteConfig, lists: LText[][]): Choice[] {
  const all = lists.map((parts) => ({ value: joined(site, parts), parts }));
  // The same entry typed twice is offered once.
  return [...new Map(all.map((choice) => [choice.value, choice])).values()];
}

/** What can be chosen: the website's courses and its batches. */
export const courseChoices = (site: SiteConfig) => choices(site, site.content.services.map((s) => [s.name]));
const batchParts = (b: SiteConfig["content"]["batches"][number]) => [b.name, b.course, b.starts];
export const batchChoices = (site: SiteConfig) => choices(site, site.content.batches.map(batchParts));
/** Batches whose seats the business limited, with the same text that is stored for an enquiry. */
export const seatedBatches = (site: SiteConfig) => site.content.batches.filter((b) => b.seats).map((b) => ({ value: joined(site, batchParts(b)), seats: Number(b.seats) }));

export const storesAdmissions = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("admission-enquiries");

export function AdmissionForm({ ctx, values, errors }: { ctx: RenderContext; values?: AdmissionValues; errors?: AdmissionErrors }) {
  const invalid = (key: keyof AdmissionValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof AdmissionValues) =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(MESSAGES[key])}
      </span>
    ) : null;
  const input = (key: keyof AdmissionValues, label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>
      {ctx.ui(label)}
      <input name={key} defaultValue={values?.[key]} aria-invalid={invalid(key)} {...props} />
      {problem(key)}
    </label>
  );
  const select = (key: "course" | "batch", label: UiKey, list: Choice[]) =>
    list.length ? (
      <label>
        {ctx.ui(label)}
        <select name={key} defaultValue={values?.[key] ?? ""} aria-invalid={invalid(key)}>
          <option value="">{ctx.ui("apptNoChoice")}</option>
          {list.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.parts.map((part) => ctx.t(part)).filter(Boolean).join(" · ")}
            </option>
          ))}
        </select>
        {problem(key)}
      </label>
    ) : null;
  return (
    <form action={ctx.pathUrl("admission-enquiry")} method="post">
      {input("student", "admStudent", { required: true, maxLength: 100 })}
      {input("guardian", "admGuardian", { maxLength: 100 })}
      <div className="two">
        {input("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
        {input("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
      </div>
      {select("course", "admCourse", courseChoices(ctx.site))}
      {select("batch", "admBatch", batchChoices(ctx.site))}
      {input("level", "admLevel", { maxLength: 100 })}
      <label>
        {ctx.ui("admMessage")}
        <textarea name="message" rows={3} maxLength={500} defaultValue={values?.message} aria-invalid={invalid("message")} />
        {problem("message")}
      </label>
      <input type="hidden" name="locale" value={ctx.locale} />
      {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
      <div className="sr-only" aria-hidden="true">
        <input name="company_url" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="consent">
        <input type="checkbox" name="consent" value="yes" required defaultChecked={values?.consent === "yes"} aria-invalid={invalid("consent")} />
        <span>{ctx.ui("admConsent")}</span>
      </label>
      {problem("consent")}
      <button className="btn btn-solid" type="submit">
        {ctx.ui("admSend")}
      </button>
    </form>
  );
}

export const section: SectionDef = {
  type: "admission",
  version: "1.0.0",
  description: "Admission enquiry: a stored form on dynamic websites, otherwise WhatsApp and call buttons.",
  variants: ["standard"],
  css,
  render(ctx, s) {
    const { hours } = ctx.site.business;
    return (
      <section className={sectionClass("admission", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="cols">
            <div className="notes">
              <p>{ctx.ui("admNote")}</p>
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
            <div className="box">{storesAdmissions(ctx) ? <AdmissionForm ctx={ctx} /> : <DirectContact ctx={ctx} message={ctx.ui("admWaText")} />}</div>
          </div>
        </div>
      </section>
    );
  },
};
