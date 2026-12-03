import type { SectionDef } from "../context";
import { Actions, Head, Picture, Placeholder, sectionClass } from "../parts";

const css = `
.services-cards .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))}
.services-cards .card{display:flex;flex-direction:column;gap:.6rem}
.services-cards .card img{aspect-ratio:4/3;object-fit:cover;width:100%;border-radius:var(--radius);margin-bottom:.5rem}
.services-cards .num{font-family:var(--font-heading);color:var(--link);font-size:.95rem;letter-spacing:.12em}
.services-cards .meta{margin-top:auto;padding-top:.75rem}
.services-list ol{list-style:none;margin:0;padding:0;border-top:1px solid var(--border)}
.services-list li{display:grid;gap:.5rem 2rem;padding:1.6rem 0;border-bottom:1px solid var(--border)}
.services-list h3{margin:0;font-size:clamp(1.3rem,2.4vw,1.9rem)}
.services-list p{margin:0}
.services-rows .row{display:grid;gap:1.5rem;align-items:center;margin-bottom:3rem}
.services-rows .row img,.services-rows .row .tile{width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:var(--radius)}
.services-rows .tile{display:grid;place-items:center;background:var(--surface);border:1px solid var(--border);font-family:var(--font-heading);font-size:4rem;color:var(--link)}
.meta{display:flex;flex-wrap:wrap;gap:.35rem 1rem;font-size:.95rem;font-weight:600}
.meta span:empty{display:none}
@media(min-width:800px){
.services-list li{grid-template-columns:1fr 1.5fr auto;align-items:baseline}
.services-rows .row{grid-template-columns:1fr 1fr;gap:3.5rem}
.services-rows .row:nth-child(even)>:first-child{order:2}
}
`;

export const section: SectionDef = {
  type: "services",
  version: "1.0.0",
  description: "Lists the services entered for the business.",
  variants: ["cards", "list", "rows"],
  css,
  render(ctx, s) {
    const all = ctx.site.content.services;
    const items = s.props.limit ? all.slice(0, s.props.limit) : all;
    const detail = ctx.site.features.serviceDetailPages;
    const href = (id: string) => ctx.pathUrl(`${ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`}service/${id}/`);
    const meta = (item: (typeof all)[number]) => (
      <div className="meta">
        <span>{ctx.t(item.price)}</span>
        <span>{ctx.t(item.duration)}</span>
        {detail ? <a href={href(item.id)}>{ctx.ui("details")} →</a> : null}
      </div>
    );
    return (
      <section className={sectionClass("services", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          {items.length === 0 ? (
            <p>
              <Placeholder ctx={ctx} k="addServices" />
            </p>
          ) : s.variant === "list" ? (
            <ol>
              {items.map((item) => (
                <li key={item.id}>
                  <h3>{ctx.t(item.name)}</h3>
                  <p className="muted">{ctx.t(item.summary)}</p>
                  {meta(item)}
                </li>
              ))}
            </ol>
          ) : s.variant === "rows" ? (
            items.map((item, i) => (
              <article className="row" key={item.id}>
                {item.image ? (
                  <Picture ctx={ctx} image={item.image} />
                ) : (
                  <div className="tile" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </div>
                )}
                <div>
                  <h3>{ctx.t(item.name)}</h3>
                  <p className="muted">{ctx.t(item.description) || ctx.t(item.summary)}</p>
                  {meta(item)}
                </div>
              </article>
            ))
          ) : (
            <div className="grid">
              {items.map((item, i) => (
                <article className="card" key={item.id}>
                  {item.image ? <Picture ctx={ctx} image={item.image} sizes="(min-width: 900px) 33vw, 100vw" /> : <span className="num">{String(i + 1).padStart(2, "0")}</span>}
                  <h3>{ctx.t(item.name)}</h3>
                  <p className="muted">{ctx.t(item.summary)}</p>
                  {meta(item)}
                </article>
              ))}
            </div>
          )}
          <Actions ctx={ctx} section={s} />
        </div>
      </section>
    );
  },
};
