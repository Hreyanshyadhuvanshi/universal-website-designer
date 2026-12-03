import type { SectionDef } from "../context";
import { Actions, Head, Picture, sectionClass } from "../parts";

const css = `
.gallery figure{margin:0}
.gallery img{width:100%;border-radius:var(--radius)}
.gallery figcaption{font-size:.9rem;padding-top:.4rem}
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
            {(s.props.limit ? all.slice(0, s.props.limit) : all).map((g) => (
              <figure key={g.image}>
                <Picture ctx={ctx} image={g.image} sizes="(min-width: 1000px) 33vw, 100vw" />
                {g.caption ? <figcaption className="muted">{ctx.t(g.caption)}</figcaption> : null}
              </figure>
            ))}
          </div>
          <Actions ctx={ctx} section={s} />
        </div>
      </section>
    );
  },
};
