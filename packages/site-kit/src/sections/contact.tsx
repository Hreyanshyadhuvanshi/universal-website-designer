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
.contact-cards dl{grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.contact-cards dl>div{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:1.4rem}
.contact-cards .side{max-width:36rem}
@media(min-width:900px){.contact-split .cols{grid-template-columns:1fr 1fr;gap:4.5rem}}
`;

function Side({ ctx }: { ctx: RenderContext }) {
  const { site } = ctx;
  const wa = ctx.whatsappUrl();
  if (site.forms.endpoint) {
    return (
      <form action={site.forms.endpoint} method="post">
        <label>
          {ctx.ui("yourName")}
          <input name="name" required maxLength={100} autoComplete="name" />
        </label>
        <label>
          {ctx.ui("yourPhone")}
          <input name="phone" type="tel" required maxLength={20} autoComplete="tel" />
        </label>
        <label>
          {ctx.ui("message")}
          <textarea name="message" rows={4} required maxLength={2000} />
        </label>
        <button className="btn btn-solid" type="submit">
          {ctx.ui("send")}
        </button>
      </form>
    );
  }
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
              <div>
                <dt>{ctx.ui("email")}</dt>
                <dd>{b.email ? <a href={`mailto:${b.email}`}>{b.email}</a> : <Placeholder ctx={ctx} k="addEmail" />}</dd>
              </div>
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
