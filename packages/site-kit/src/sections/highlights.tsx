import type { SectionDef } from "../context";
import { Head, Picture, sectionClass } from "../parts";

const css = `
.highlights .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))}
.highlights h3{margin:0 0 .4rem;font-size:1.15rem}
.highlights p{margin:0}
.highlights-grid .item{border-top:3px solid var(--primary);padding-top:1.1rem}
.highlights-strip .grid{gap:0;border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);overflow:hidden;background:var(--bg)}
.highlights-strip .item{padding:1.6rem;outline:1px solid var(--border)}
.highlights-orbit .panel{padding:clamp(1.75rem,5vw,3.5rem);background:var(--surface);border-radius:calc(var(--radius) * 2)}
.highlights-orbit .head{margin-inline:auto;text-align:center}
.orbit{display:grid;gap:2rem;align-items:center;text-align:center}
.orbit ul{list-style:none;margin:0;padding:0;display:grid;gap:1.75rem}
.orbit-centre{width:min(100%,19rem);margin-inline:auto}
.orbit-centre img{width:100%;border-radius:var(--radius)}
.orbit-centre.is-cutout img{border-radius:0;filter:drop-shadow(0 20px 18px rgb(45 21 14 / .3))}
.highlights-orbit .muted{color:var(--text)}
.highlights-numbered .panel{display:grid;gap:2rem;padding:clamp(1.75rem,5vw,3.5rem);background:var(--primary);color:var(--on-primary);border-radius:calc(var(--radius) * 2)}
.highlights-numbered .head{margin:0}
.highlights-numbered .eyebrow,.highlights-numbered .lead,.highlights-numbered .muted{color:var(--on-primary)}
.highlights-numbered em.accent{color:var(--accent-on-primary)}
.highlights-numbered ol{list-style:none;margin:0;padding:0;counter-reset:point}
.highlights-numbered li{counter-increment:point;display:grid;grid-template-columns:3rem 1fr;gap:0 1rem;padding:1.35rem 0;border-top:1px solid color-mix(in srgb,var(--on-primary) 28%,transparent)}
.highlights-numbered li::before{content:counter(point,decimal-leading-zero);grid-row:span 2;font-weight:700;letter-spacing:.1em;color:var(--accent-on-primary)}
.highlights-badges .grid,.highlights-quad .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))}
.highlights-badges .item,.highlights-quad .item{padding:1.6rem;background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.3)}
.highlights .badge{display:grid;place-items:center;width:3.25rem;height:3.25rem;margin-bottom:1.1rem;border-radius:50%;background:var(--primary);color:var(--on-primary)}
.highlights .badge svg{width:1.6rem;height:1.6rem;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.highlights-quad .head{margin-inline:auto;text-align:center}
@media(min-width:760px){.highlights-quad .grid{grid-template-columns:1fr 1fr;max-width:56rem;margin-inline:auto}}
@media(min-width:900px){.highlights-numbered .panel{grid-template-columns:.85fr 1.15fr;gap:4rem}.highlights-numbered .sr-only+ol{grid-column:1/-1;columns:2;column-gap:4rem}.highlights-numbered .sr-only+ol li{break-inside:avoid}}
@media(min-width:860px){.orbit.has-centre{grid-template-columns:1fr 19rem 1fr}.orbit:not(.has-centre){grid-template-columns:1fr 1fr}.orbit ul:first-child{text-align:right}.orbit ul:last-child{text-align:left}}
.highlights-process .head{margin-inline:auto;text-align:center}
.highlights-process .grid{counter-reset:process;text-align:center}
.highlights-process .item{counter-increment:process}
.highlights-process .item::before{content:counter(process);display:grid;place-items:center;width:3.75rem;height:3.75rem;margin:0 auto 1rem;border-radius:50%;background:var(--primary);color:var(--on-primary);font-family:var(--font-heading);font-size:1.4rem}
`;

/** Plain decorative marks (plus, leaf, sun, ring), drawn here. They carry no meaning of their own. */
const MARKS = [
  "M12 5v14M5 12h14",
  "M5 19c0-8 6-13 14-14 0 9-5 14-14 14zm0 0 8-8",
  "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.500 17.5 5 19",
  "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM8.5 12.5l2.5 2.5 4.5-5",
];

export const section: SectionDef = {
  type: "highlights",
  version: "1.3.0",
  description: "Key points supplied by the customer. Never filled with invented claims.",
  variants: ["grid", "strip", "process", "orbit", "numbered", "badges", "quad"],
  css,
  hasContent: (site) => site.content.highlights.length > 0,
  render(ctx, s) {
    if (s.variant === "orbit") {
      const all = ctx.site.content.highlights;
      const half = Math.ceil(all.length / 2);
      const centre = ctx.site.content.products.find((p) => p.image)?.image;
      const list = (items: typeof all) => (
        <ul>
          {items.map((h) => (
            <li key={ctx.t(h.title)}>
              <h3>{ctx.t(h.title)}</h3>
              <p className="muted">{ctx.t(h.text)}</p>
            </li>
          ))}
        </ul>
      );
      return (
        <section className={sectionClass("highlights", s)}>
          <div className="wrap">
            <div className="panel">
              <Head ctx={ctx} section={s} />
              <div className={centre ? "orbit has-centre" : "orbit"}>
                {list(all.slice(0, half))}
                {centre ? (
                  <div className={ctx.asset(centre)?.cutout ? "orbit-centre is-cutout" : "orbit-centre"}>
                    <Picture ctx={ctx} image={centre} sizes="19rem" />
                  </div>
                ) : null}
                {list(all.slice(half))}
              </div>
            </div>
          </div>
        </section>
      );
    }
    if (s.variant === "numbered") {
      return (
        <section className={sectionClass("highlights", s)}>
          <div className="wrap">
            <div className="panel">
              <Head ctx={ctx} section={s} />
              <ol>
                {ctx.site.content.highlights.map((h) => (
                  <li key={ctx.t(h.title)}>
                    <h3>{ctx.t(h.title)}</h3>
                    <p className="muted">{ctx.t(h.text)}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      );
    }
    const badges = s.variant === "badges" || s.variant === "quad";
    return (
      <section className={sectionClass("highlights", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="grid">
            {ctx.site.content.highlights.map((h, i) => (
              <div className="item" key={ctx.t(h.title)}>
                {badges ? (
                  <span className="badge" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d={MARKS[i % MARKS.length]} />
                    </svg>
                  </span>
                ) : null}
                <h3>{ctx.t(h.title)}</h3>
                <p className="muted">{ctx.t(h.text)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  },
};
