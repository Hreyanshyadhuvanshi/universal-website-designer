import { addressLine, type RenderContext, type SectionDef } from "../context";
import { Head, Placeholder, sectionClass } from "../parts";

const css = `
.contact .cols{display:grid;gap:2.5rem}
.contact dl{margin:0;display:grid;gap:1.35rem}
.contact dt{font-size:.8rem;text-transform:uppercase;letter-spacing:.12em;font-weight:700;color:var(--link)}
.contact dd{margin:.25rem 0 0;font-size:1.08rem;overflow-wrap:anywhere}
.contact table{border-collapse:collapse}
.contact td{padding:.1rem 1.25rem .1rem 0;vertical-align:top}
.contact form{display:grid;gap:.9rem}
.contact label{display:grid;gap:.35rem;font-weight:600;font-size:.95rem}
.contact input,.contact textarea{font:inherit;color:var(--text);background:var(--bg);border:1px solid var(--muted);border-radius:var(--radius);padding:.75rem .9rem;width:100%}
.contact .actions{margin-top:0}
.contact [aria-invalid]{border:2px solid var(--link)}
.contact .field-error{font-weight:700;color:var(--text)}
.contact .field-error::before{content:"⚠ "}
.contact-cards dl{grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.contact-cards dl>div{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:1.4rem}
.contact-cards table,.contact-cards tbody{display:block}
.contact-cards tr{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:1.25rem}
.contact-cards td{padding:.1rem 0}
.contact-cards .side{max-width:36rem}
/* Four cards on a tablet: two and two, not three and one. */
@media(min-width:600px) and (max-width:1099px){.contact-cards dl:has(>div:nth-child(4)){grid-template-columns:1fr 1fr}}
@media(min-width:900px){.contact-split .cols{grid-template-columns:1fr 1fr;gap:4.5rem}}
`;

export interface EnquiryValues {
  name: string;
  phone: string;
  email: string;
  message: string;
}
export type EnquiryErrors = Partial<Record<keyof EnquiryValues, boolean>>;

const storesEnquiries = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("enquiry-management");

/**
 * The enquiry form. A dynamic website receives it itself and adds an optional email
 * field; otherwise it posts to the external form service named in the configuration.
 */
export function EnquiryForm({ ctx, values, errors }: { ctx: RenderContext; values?: EnquiryValues; errors?: EnquiryErrors }) {
  const own = storesEnquiries(ctx);
  const invalid = (key: keyof EnquiryValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof EnquiryValues, message: "errName" | "errPhone" | "errEmail" | "errMessage") =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(message)}
      </span>
    ) : null;
  return (
    <form action={own ? ctx.pathUrl("enquiry") : ctx.site.forms.endpoint} method="post">
      <label>
        {ctx.ui("yourName")}
        <input name="name" required maxLength={100} autoComplete="name" defaultValue={values?.name} aria-invalid={invalid("name")} />
        {problem("name", "errName")}
      </label>
      <label>
        {ctx.ui("yourPhone")}
        <input name="phone" type="tel" required maxLength={20} autoComplete="tel" defaultValue={values?.phone} aria-invalid={invalid("phone")} />
        {problem("phone", "errPhone")}
      </label>
      {own ? (
        <>
          <label>
            {ctx.ui("yourEmail")}
            <input name="email" type="email" maxLength={254} autoComplete="email" defaultValue={values?.email} aria-invalid={invalid("email")} />
            {problem("email", "errEmail")}
          </label>
          <input type="hidden" name="locale" value={ctx.locale} />
          {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
          <div className="sr-only" aria-hidden="true">
            <input name="company_url" tabIndex={-1} autoComplete="off" />
          </div>
        </>
      ) : null}
      <label>
        {ctx.ui("message")}
        <textarea name="message" rows={4} required maxLength={2000} defaultValue={values?.message} aria-invalid={invalid("message")} />
        {problem("message", "errMessage")}
      </label>
      <button className="btn btn-solid" type="submit">
        {ctx.ui("send")}
      </button>
    </form>
  );
}

function Side({ ctx }: { ctx: RenderContext }) {
  const { site } = ctx;
  const wa = ctx.whatsappUrl();
  if (site.forms.endpoint || storesEnquiries(ctx)) return <EnquiryForm ctx={ctx} />;
  return (
    <div className="actions">
      {wa ? (
        <a className="btn btn-solid" href={wa} target="_blank" rel="noopener noreferrer">
          {ctx.ui("whatsapp")}
        </a>
      ) : null}
      {ctx.telUrl() ? (
        <a className="btn btn-ghost" href={ctx.telUrl()}>
          {ctx.ui("call")}
        </a>
      ) : null}
      {site.business.email ? (
        <a className="btn btn-ghost" href={`mailto:${site.business.email}`}>
          {ctx.ui("email")}
        </a>
      ) : null}
    </div>
  );
}

export const section: SectionDef = {
  type: "contact",
  version: "1.0.0",
  description: "Contact details, opening hours, map link and an optional enquiry form.",
  variants: ["split", "cards"],
  css,
  render(ctx, s) {
    const b = ctx.site.business;
    const address = addressLine(ctx.t(b.address), b.city, b.region, b.postalCode);
    return (
      <section className={sectionClass("contact", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="cols">
            <dl>
              <div>
                <dt>{ctx.ui("phone")}</dt>
                <dd>{b.phone ? <a href={ctx.telUrl()}>{b.phone}</a> : <Placeholder ctx={ctx} k="addPhone" />}</dd>
              </div>
              {/* Optional like the email: the gap is marked only while there is no phone number. */}
              {!b.whatsapp && !b.phone && ctx.site.features.whatsappButton ? (
                <div>
                  <dt>{ctx.ui("whatsapp")}</dt>
                  <dd><Placeholder ctx={ctx} k="addWhatsApp" /></dd>
                </div>
              ) : null}
              {/* Email is optional once there is a phone number; with neither, both gaps are marked. */}
              {b.email || !b.phone ? (
                <div>
                  <dt>{ctx.ui("email")}</dt>
                  <dd>{b.email ? <a href={`mailto:${b.email}`}>{b.email}</a> : <Placeholder ctx={ctx} k="addEmail" />}</dd>
                </div>
              ) : null}
              <div>
                <dt>{ctx.ui("address")}</dt>
                <dd>
                  {address || <Placeholder ctx={ctx} k="addAddress" />}
                  {b.mapUrl ? (
                    <>
                      <br />
                      <a href={b.mapUrl} target="_blank" rel="noopener noreferrer">
                        {ctx.ui("directions")} →
                      </a>
                    </>
                  ) : null}
                </dd>
              </div>
              {b.hours.length ? (
                <div>
                  <dt>{ctx.ui("hours")}</dt>
                  <dd>
                    <table>
                      <tbody>
                        {b.hours.map((h) => (
                          <tr key={ctx.t(h.days)}>
                            <td>{ctx.t(h.days)}</td>
                            <td>{ctx.t(h.time)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </dd>
                </div>
              ) : null}
            </dl>
            <div className="side">
              <Side ctx={ctx} />
            </div>
          </div>
        </div>
      </section>
    );
  },
};
