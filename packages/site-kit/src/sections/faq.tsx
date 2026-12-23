import type { SectionDef } from "../context";
import { Head, sectionClass } from "../parts";

const css = `
.faq details{border-bottom:1px solid var(--border);padding:.5rem 0}
.faq summary{cursor:pointer;font-weight:700;font-size:1.08rem;padding-block:.6rem}
.faq details p{margin:.75rem 0 0}
.faq-accordion .wrap{max-width:52rem}
.faq-columns dl{display:grid;gap:2rem 3rem;margin:0}
.faq-columns dt{font-weight:700;margin-bottom:.4rem}
.faq-columns dd{margin:0}
@media(min-width:850px){.faq-columns dl{grid-template-columns:1fr 1fr}}
`;

export const section: SectionDef = {
  type: "faq",
  version: "1.0.0",
  description: "Frequently asked questions supplied by the customer.",
  variants: ["accordion", "columns"],
  css,
  hasContent: (site) => site.content.faqs.length > 0,
  render(ctx, s) {
    const faqs = ctx.site.content.faqs;
    return (
      <section className={sectionClass("faq", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          {s.variant === "columns" ? (
            <dl>
              {faqs.map((f) => (
                <div key={ctx.t(f.q)}>
                  <dt>{ctx.t(f.q)}</dt>
                  <dd className="muted">{ctx.t(f.a)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            faqs.map((f) => (
              <details key={ctx.t(f.q)}>
                <summary>{ctx.t(f.q)}</summary>
                <p className="muted">{ctx.t(f.a)}</p>
              </details>
            ))
          )}
        </div>
      </section>
    );
  },
};
