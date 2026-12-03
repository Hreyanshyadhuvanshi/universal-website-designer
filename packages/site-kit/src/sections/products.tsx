import type { SectionDef } from "../context";
import { Actions, Head, Picture, Placeholder, sectionClass } from "../parts";

const css = `
.products .grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr))}
.products .item{display:flex;flex-direction:column;gap:.35rem}
.products .item img,.products .swatch{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:var(--radius)}
.products .swatch{display:grid;place-items:center;background:linear-gradient(145deg,var(--surface),var(--bg));border:1px solid var(--border);font-family:var(--font-heading);font-size:3.5rem;color:var(--link)}
.products .item h3{margin:.65rem 0 0;font-size:1.15rem}
.products .item p{margin:0}
.products .price{font-weight:700}
.products .enquire{margin-top:.35rem;font-weight:600}
.products-showcase .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr))}
.products-showcase .item{background:var(--surface);border-radius:calc(var(--radius) * 1.4);padding:1rem;box-shadow:var(--shadow)}
.products-showcase .item img,.products-showcase .swatch{aspect-ratio:4/3}
`;

export const section: SectionDef = {
  type: "products",
  version: "1.0.0",
  description: "Product or listing catalogue with an enquiry link per item (no online checkout).",
  variants: ["grid", "showcase"],
  css,
  render(ctx, s) {
    const all = ctx.site.content.products;
    const items = s.props.limit ? all.slice(0, s.props.limit) : all;
    return (
      <section className={sectionClass("products", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          {items.length === 0 ? (
            <p>
              <Placeholder ctx={ctx} k="addProducts" />
            </p>
          ) : (
            <div className="grid">
              {items.map((item) => {
                const name = ctx.t(item.name);
                const wa = ctx.whatsappUrl(`${ctx.ui("waItem")} ${name}`);
                return (
                  <article className="item" key={item.id}>
                    {item.image ? (
                      <Picture ctx={ctx} image={item.image} sizes="(min-width: 900px) 25vw, 100vw" />
                    ) : (
                      <div className="swatch" aria-hidden="true">
                        {Array.from(name)[0]}
                      </div>
                    )}
                    <h3>{name}</h3>
                    {item.category ? <p className="eyebrow">{ctx.t(item.category)}</p> : null}
                    {item.summary ? <p className="muted">{ctx.t(item.summary)}</p> : null}
                    {item.price ? <p className="price">{ctx.t(item.price)}</p> : null}
                    {wa ? (
                      <a className="enquire" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`${ctx.ui("enquire")}: ${name}`}>
                        {ctx.ui("enquire")} →
                      </a>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
          <Actions ctx={ctx} section={s} />
        </div>
      </section>
    );
  },
};
