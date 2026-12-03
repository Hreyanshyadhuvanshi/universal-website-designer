import type { SectionDef } from "../context";
import { Actions, Boxed, Head, Picture, Placeholder, sectionClass } from "../parts";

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
.products-cards .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))}
.products-cards .item{overflow:hidden;padding-bottom:1.25rem;background:var(--bg);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);box-shadow:var(--shadow)}
.products-cards .item>:not(img,.swatch){margin-inline:1.25rem}
.products-cards .item img,.products-cards .swatch{aspect-ratio:4/3;border-radius:0}
.products-cards .item .enquire{margin-top:auto;padding:.6rem 1rem;text-align:center;text-decoration:none;border:2px solid var(--primary);border-radius:var(--radius-button)}
.products-cards .item p:last-of-type{margin-bottom:.75rem}
.products-arch .head{margin-inline:auto;text-align:center}
.products-arch .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))}
.products-arch .item{align-items:center;text-align:center;padding:.75rem .75rem 1.5rem;background:var(--surface);border-radius:50% 50% var(--radius) var(--radius) / 28% 28% var(--radius) var(--radius)}
.products-arch.tone-surface .item{background:var(--bg)}
.products-arch .item img,.products-arch .swatch{aspect-ratio:3/4;border-radius:50% 50% var(--radius) var(--radius) / 38% 38% var(--radius) var(--radius)}
.products-arch .actions{justify-content:center}
.products-pop .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.products-pop .item{padding:.9rem .9rem 1.35rem;background:var(--surface);border:3px solid var(--text);border-radius:calc(var(--radius) * 1.3);box-shadow:6px 6px 0 var(--text)}
.products-pop .item img,.products-pop .swatch{aspect-ratio:1}
.products-pop .item h3{font-size:1.65rem}
.products-pop .price{align-self:flex-start;margin-block:.25rem;padding:.15rem .9rem;border-radius:999px;background:var(--accent);color:var(--on-accent)}
.products-tiles .tiles-head{display:grid;gap:1rem 3rem;align-items:end;margin-bottom:clamp(2rem,4vw,3rem)}
.products-tiles .tiles-head h2{max-width:14ch;margin:0}
.products-tiles .tiles-head p{margin:0}
.products-tiles .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,14.5rem),1fr))}
.products-tiles .item{align-items:center;text-align:center;padding:1rem 1rem 1.4rem;border-radius:calc(var(--radius) * 1.4);background:var(--surface);color:var(--text)}
.products-tiles .item:nth-child(4n+2){background:color-mix(in srgb,var(--accent) 45%,var(--bg))}
.products-tiles .item:nth-child(4n+3){background:color-mix(in srgb,var(--surface) 70%,#ff8f80)}
.products-tiles .item:nth-child(4n+4){background:color-mix(in srgb,var(--bg) 55%,#a9d8e8)}
.products-tiles .item img,.products-tiles .swatch{aspect-ratio:1;border-radius:var(--radius)}
.products-tiles .item.is-cutout img{object-fit:contain;filter:drop-shadow(0 16px 14px rgb(45 21 14 / .28))}
.products-tiles .item .muted,.products-tiles .item .eyebrow,.products-tiles .item a{color:var(--text)}
@media(min-width:860px){.products-tiles .tiles-head{grid-template-columns:1fr 1fr}}
@media(min-width:900px){.products-pop .item:nth-child(odd){transform:rotate(-1.2deg)}.products-pop .item:nth-child(even){transform:rotate(1.2deg)}}
`;

export const section: SectionDef = {
  type: "products",
  version: "1.2.0",
  description: "Product or listing catalogue with an enquiry link per item (no online checkout).",
  variants: ["grid", "showcase", "cards", "arch", "pop", "tiles"],
  css,
  render(ctx, s) {
    const all = ctx.site.content.products;
    const items = s.props.limit ? all.slice(0, s.props.limit) : all;
    return (
      <section className={sectionClass("products", s)}>
        <div className="wrap">
          {s.variant === "tiles" && s.props.title ? (
            <header className="tiles-head">
              <h2>
                <Boxed text={ctx.t(s.props.title)} word={0} />
              </h2>
              {s.props.text ? <p className="lead">{ctx.t(s.props.text)}</p> : null}
            </header>
          ) : (
            <Head ctx={ctx} section={s} />
          )}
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
                  <article className={ctx.asset(item.image)?.cutout ? "item is-cutout" : "item"} key={item.id}>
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
