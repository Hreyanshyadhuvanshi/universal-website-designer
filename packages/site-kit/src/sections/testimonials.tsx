import type { SectionDef } from "../context";
import { Head, sectionClass } from "../parts";

const css = `
.testimonials .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr))}
.testimonials figure{margin:0}
.testimonials blockquote{margin:0 0 1rem;font-size:1.12rem}
.testimonials figcaption{font-weight:700}
.testimonials figcaption span{display:block;font-weight:400;font-size:.9rem}
.testimonials-quote .grid{grid-template-columns:1fr;max-width:48rem;margin-inline:auto;text-align:center}
.testimonials-quote blockquote{font-family:var(--font-heading);font-size:clamp(1.35rem,3vw,2rem)}
`;

export const section: SectionDef = {
  type: "testimonials",
  version: "1.0.0",
  description: "Real customer quotes supplied by the business. Hidden when none are supplied.",
  variants: ["cards", "quote"],
  css,
  hasContent: (site) => site.content.testimonials.length > 0,
  render(ctx, s) {
    return (
      <section className={sectionClass("testimonials", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} center={s.variant === "quote"} />
          <div className="grid">
            {ctx.site.content.testimonials.map((item) => (
              <figure className={s.variant === "cards" ? "card" : undefined} key={ctx.t(item.quote)}>
                <blockquote>“{ctx.t(item.quote)}”</blockquote>
                <figcaption>
                  {ctx.t(item.name)}
                  {item.source ? <span className="muted">{ctx.t(item.source)}</span> : null}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    );
  },
};
