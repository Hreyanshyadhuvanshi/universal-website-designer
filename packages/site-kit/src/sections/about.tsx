import type { SectionDef } from "../context";
import { Accent, Actions, Art, Boxed, Picture, Placeholder, sectionClass } from "../parts";

const css = `
.about p{white-space:pre-line}
.about-split .wrap{display:grid;gap:2.5rem;align-items:center}
.about-split img,.about-split .art{width:100%;aspect-ratio:5/4;object-fit:cover;border-radius:calc(var(--radius) * 1.6)}
.about-statement .wrap{max-width:56rem;text-align:center}
.about-statement .statement{font-family:var(--font-heading);font-size:clamp(1.45rem,3.2vw,2.25rem);line-height:1.38;text-wrap:pretty}
.about-statement .actions{justify-content:center}
.about-story .wrap{max-width:54rem;text-align:center}
.about-story .statement{font-family:var(--font-heading);font-size:clamp(1.3rem,2.6vw,1.9rem);font-weight:600;line-height:1.5;text-wrap:pretty}
.about-story .actions{justify-content:center}
.about-approach .wrap{display:grid;gap:2.5rem;align-items:center}
.about-approach .wrap>img,.about-approach .wrap>.art{width:100%;aspect-ratio:4/4.6;object-fit:cover;border-radius:calc(var(--radius) * 1.6)}
.about-approach h2{font-size:clamp(2rem,4.4vw,3.4rem)}
.about-aside .wrap{display:grid;gap:1rem 3rem}
.about-aside .eyebrow{padding-top:.9rem;border-top:2px solid var(--primary)}
.about-aside .statement{font-family:var(--font-heading);font-size:clamp(1.35rem,2.8vw,2.05rem);line-height:1.45;text-wrap:pretty}
.about-floating .wrap{text-align:center}
.about-floating .copy{max-width:50rem;margin-inline:auto}
.about-floating .statement{font-family:var(--font-heading);font-size:clamp(1.4rem,3vw,2.2rem);line-height:1.42;text-wrap:pretty}
.about-floating .actions{justify-content:center}
.floats{display:flex;justify-content:center;gap:1rem;margin-top:2.5rem}
.floats img{width:30%;max-width:15rem;aspect-ratio:4/5;object-fit:cover;border-radius:var(--radius);box-shadow:var(--shadow)}
.floats img:nth-child(odd){transform:rotate(-4deg)}
.floats img:nth-child(even){transform:translateY(1.25rem) rotate(3deg)}
@media(min-width:900px){
.about-split .wrap{grid-template-columns:1fr 1fr;gap:4.5rem}
.about-approach .wrap{grid-template-columns:.9fr 1.1fr;gap:5rem}
.about-aside .wrap{grid-template-columns:14rem 1fr}
}
`;

export const section: SectionDef = {
  type: "about",
  version: "1.2.0",
  description: "Introduces the business using the supplied description.",
  variants: ["split", "statement", "story", "approach", "aside", "floating"],
  css,
  render(ctx, s) {
    const text = ctx.t(s.props.text) || ctx.t(ctx.site.business.description);
    const body = text || <Placeholder ctx={ctx} k="addDescription" />;
    const title = ctx.t(s.props.title) || ctx.site.business.name;
    if (s.variant === "statement" || s.variant === "story") {
      return (
        <section className={sectionClass("about", s)}>
          <div className="wrap">
            {s.props.eyebrow ? <p className="eyebrow">{ctx.t(s.props.eyebrow)}</p> : null}
            <h2>{s.variant === "story" ? <Boxed text={title} word={-1} /> : <Accent ctx={ctx} text={title} />}</h2>
            <p className="statement">{body}</p>
            <Actions ctx={ctx} section={s} />
          </div>
        </section>
      );
    }
    const heading = (
      <h2>
        <Accent ctx={ctx} text={title} />
      </h2>
    );
    const eyebrow = s.props.eyebrow ? <p className="eyebrow">{ctx.t(s.props.eyebrow)}</p> : null;
    if (s.variant === "aside") {
      return (
        <section className={sectionClass("about", s)}>
          <div className="wrap">
            <div>{eyebrow}</div>
            <div>
              {heading}
              <p className="statement">{body}</p>
              <Actions ctx={ctx} section={s} />
            </div>
          </div>
        </section>
      );
    }
    if (s.variant === "floating") {
      const pictures = ctx.site.content.gallery.slice(0, 3);
      return (
        <section className={sectionClass("about", s)}>
          <div className="wrap">
            <div className="copy">
              {eyebrow}
              {heading}
              <p className="statement">{body}</p>
              <Actions ctx={ctx} section={s} />
            </div>
            {pictures.length ? (
              <div className="floats">
                {pictures.map((g) => (
                  <Picture key={g.image} ctx={ctx} image={g.image} sizes="15rem" />
                ))}
              </div>
            ) : null}
          </div>
        </section>
      );
    }
    const picture = s.props.image ? <Picture ctx={ctx} image={s.props.image} /> : <Art ctx={ctx} />;
    const copy = (
      <div>
        {eyebrow}
        {heading}
        <p className="lead">{body}</p>
        <Actions ctx={ctx} section={s} />
      </div>
    );
    return (
      <section className={sectionClass("about", s)}>
        <div className="wrap">
          {s.variant === "approach" ? picture : copy}
          {s.variant === "approach" ? copy : picture}
        </div>
      </section>
    );
  },
};
