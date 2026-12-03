import type { SectionDef } from "../context";
import { Actions, Art, Picture, Placeholder, sectionClass } from "../parts";

const css = `
.about p{white-space:pre-line}
.about-split .wrap{display:grid;gap:2.5rem;align-items:center}
.about-split img,.about-split .art{width:100%;aspect-ratio:5/4;object-fit:cover;border-radius:calc(var(--radius) * 1.6)}
.about-statement .wrap{max-width:56rem;text-align:center}
.about-statement .statement{font-family:var(--font-heading);font-size:clamp(1.45rem,3.2vw,2.25rem);line-height:1.38;text-wrap:pretty}
.about-statement .actions{justify-content:center}
@media(min-width:900px){.about-split .wrap{grid-template-columns:1fr 1fr;gap:4.5rem}}
`;

export const section: SectionDef = {
  type: "about",
  version: "1.0.0",
  description: "Introduces the business using the supplied description.",
  variants: ["split", "statement"],
  css,
  render(ctx, s) {
    const text = ctx.t(s.props.text) || ctx.t(ctx.site.business.description);
    const body = text || <Placeholder ctx={ctx} k="addDescription" />;
    const title = ctx.t(s.props.title) || ctx.site.business.name;
    if (s.variant === "statement") {
      return (
        <section className={sectionClass("about", s)}>
          <div className="wrap">
            {s.props.eyebrow ? <p className="eyebrow">{ctx.t(s.props.eyebrow)}</p> : null}
            <h2>{title}</h2>
            <p className="statement">{body}</p>
            <Actions ctx={ctx} section={s} />
          </div>
        </section>
      );
    }
    return (
      <section className={sectionClass("about", s)}>
        <div className="wrap">
          <div>
            {s.props.eyebrow ? <p className="eyebrow">{ctx.t(s.props.eyebrow)}</p> : null}
            <h2>{title}</h2>
            <p className="lead">{body}</p>
            <Actions ctx={ctx} section={s} />
          </div>
          {s.props.image ? <Picture ctx={ctx} image={s.props.image} /> : <Art ctx={ctx} />}
        </div>
      </section>
    );
  },
};
