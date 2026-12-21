import type { SectionDef } from "../context";
import { Actions, Head, Picture, sectionClass } from "../parts";

const css = `
.gallery figure{margin:0}
.gallery img{width:100%;border-radius:var(--radius)}
.gallery figcaption{font-size:.9rem;padding-top:.4rem}
.gallery .zoom{display:block;cursor:zoom-in}
.lightbox{display:none;position:fixed;inset:0;z-index:50;background:rgb(0 0 0 / .88);padding:3.5rem 1rem 1rem;overflow:auto}
.lightbox:target{display:flex;flex-direction:column;align-items:center;justify-content:center}
.lightbox img{max-height:80vh;width:auto;max-width:100%;object-fit:contain;border-radius:var(--radius)}
.lightbox p{color:#fff;margin:.75rem 0 0;text-align:center}
.lightbox .shut{position:fixed;top:.75rem;right:.75rem;min-height:2.75rem;display:flex;align-items:center;padding:.5rem 1.1rem;border-radius:999px;background:#fff;color:#111;font-weight:700;text-decoration:none}
.gallery-grid .grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))}
.gallery-grid img{aspect-ratio:1;object-fit:cover}
.gallery-mosaic .grid{display:block;columns:1;column-gap:1.25rem}
.gallery-mosaic figure{break-inside:avoid;margin-bottom:1.25rem}
.gallery-mosaic img{height:auto}
.gallery-feature .grid{grid-template-columns:repeat(2,1fr)}
.gallery-feature figure:first-child{grid-column:1/-1}
.gallery-feature img{aspect-ratio:4/3;object-fit:cover}
@media(min-width:800px){
.gallery-feature .grid{grid-template-columns:repeat(3,1fr)}
.gallery-feature figure:first-child{grid-column:span 2;grid-row:span 2;display:flex;flex-direction:column}
.gallery-feature figure:first-child img{flex:1;height:0;min-height:22rem;aspect-ratio:auto}
}
@media(min-width:640px){.gallery-mosaic .grid{columns:2}}
@media(min-width:1000px){.gallery-mosaic .grid{columns:3}}
`;

export const section: SectionDef = {
  type: "gallery",
  version: "1.1.0",
  description: "Photo gallery or portfolio from customer-supplied images.",
  variants: ["grid", "mosaic", "feature"],
  css,
  hasContent: (site) => site.content.gallery.length > 0,
  render(ctx, s) {
    const all = ctx.site.content.gallery;
    return (
      <section className={sectionClass("gallery", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="grid">
            {(s.props.limit ? all.slice(0, s.props.limit) : all).map((g, n) => {
              const shown = Boolean(ctx.asset(g.image));
              const own = `${s.id}-photo-${n}`;
              return (
                <figure key={g.image} id={own}>
                  {shown ? (
                    <a className="zoom" href={`#${own}-big`}>
                      <Picture ctx={ctx} image={g.image} sizes="(min-width: 1000px) 33vw, 100vw" />
                    </a>
                  ) : null}
                  {g.caption ? <figcaption className="muted">{ctx.t(g.caption)}</figcaption> : null}
                  {shown ? (
                    <div className="lightbox" id={`${own}-big`} role="dialog" aria-label={ctx.t(g.caption) || undefined}>
                      <a className="shut" href={`#${own}`}>
                        {ctx.ui("close")}
                      </a>
                      <Picture ctx={ctx} image={g.image} sizes="100vw" />
                      {g.caption ? <p>{ctx.t(g.caption)}</p> : null}
                    </div>
                  ) : null}
                </figure>
              );
            })}
          </div>
          <Actions ctx={ctx} section={s} />
        </div>
      </section>
    );
  },
};
