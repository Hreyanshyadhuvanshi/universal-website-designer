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
@media(min-width:860px){.orbit.has-centre{grid-template-columns:1fr 19rem 1fr}.orbit:not(.has-centre){grid-template-columns:1fr 1fr}.orbit ul:first-child{text-align:right}.orbit ul:last-child{text-align:left}}
.highlights-process .head{margin-inline:auto;text-align:center}
.highlights-process .grid{counter-reset:process;text-align:center}
.highlights-process .item{counter-increment:process}
.highlights-process .item::before{content:counter(process);display:grid;place-items:center;width:3.75rem;height:3.75rem;margin:0 auto 1rem;border-radius:50%;background:var(--primary);color:var(--on-primary);font-family:var(--font-heading);font-size:1.4rem}
`;

export const section: SectionDef = {
  type: "highlights",
  version: "1.2.0",
  description: "Key points supplied by the customer. Never filled with invented claims.",
  variants: ["grid", "strip", "process", "orbit"],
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
    return (
      <section className={sectionClass("highlights", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="grid">
            {ctx.site.content.highlights.map((h) => (
              <div className="item" key={ctx.t(h.title)}>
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
