import type { SectionDef } from "../context";
import { Head, sectionClass } from "../parts";

const css = `
.highlights .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))}
.highlights h3{margin:0 0 .4rem;font-size:1.15rem}
.highlights p{margin:0}
.highlights-grid .item{border-top:3px solid var(--primary);padding-top:1.1rem}
.highlights-strip .grid{gap:0;border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);overflow:hidden;background:var(--bg)}
.highlights-strip .item{padding:1.6rem;outline:1px solid var(--border)}
`;

export const section: SectionDef = {
  type: "highlights",
  version: "1.0.0",
  description: "Key points supplied by the customer. Never filled with invented claims.",
  variants: ["grid", "strip"],
  css,
  hasContent: (site) => site.content.highlights.length > 0,
  render(ctx, s) {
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
