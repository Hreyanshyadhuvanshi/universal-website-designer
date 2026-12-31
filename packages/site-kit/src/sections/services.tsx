import type { SectionDef } from "../context";
import { pick } from "../i18n";
import { Actions, Art, Finder, finderCss, Head, Included, Picture, Placeholder, sectionClass } from "../parts";

/** More categories than this and the list is not narrowed: the choices would crowd the page. */
const MAX_CATEGORIES = 30;
/** A short list needs no filter. */
const MIN_FOR_FILTER = 6;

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
.services-cards .included li,.services-rows .included li,.services-list .included li,.services-showcase .included li{display:block;position:relative;padding:.15rem 0 .15rem 1.4rem;margin:0;background:none;border:0}
.services-index ol,.services-showcase ol{list-style:none;margin:0;padding:0}
.services-index ol{border-top:1px solid var(--border)}
.services-index li{display:grid;grid-template-columns:auto 1fr auto;gap:.35rem 1.25rem;align-items:center;padding:1.5rem 0;border-bottom:1px solid var(--border)}
.services-index .num,.services-showcase .num{font-weight:700;font-size:.85rem;letter-spacing:.14em;color:var(--link)}
.services-index h3{margin:0;font-size:clamp(1.2rem,2.4vw,1.75rem)}
.services-index p{margin:0;grid-column:2}
.services-index .price{font-weight:700;color:var(--text)}
.services-index .go{grid-column:3;grid-row:1;display:grid;place-items:center;width:3rem;height:3rem;border:1px solid var(--border);border-radius:50%;text-decoration:none;font-size:1.2rem}
.services-index .go:hover{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.showcase{display:grid;gap:2rem;align-items:start}
.showcase>img,.showcase>.art{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:calc(var(--radius) * 1.6)}
.services-showcase li{display:grid;grid-template-columns:auto 1fr;gap:.25rem 1.25rem;padding:1.35rem 1.4rem;margin-bottom:.85rem;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius)}
.services-showcase h3{margin:0;font-size:1.25rem}
.services-showcase li>:not(.num){grid-column:2}
.services-showcase li>.num{grid-row:1;align-self:center}
.services-showcase li>h3{grid-row:1}
.services-showcase p{margin:0}
.services-showcase .meta{padding-top:.35rem}
@media(min-width:900px){.showcase{grid-template-columns:.8fr 1.2fr;gap:3.5rem}.services-index li{grid-template-columns:4rem 1fr 1.2fr auto}.services-index p{grid-column:3;grid-row:1}.services-index .go{grid-column:4}}
/* A tall picture across a whole tablet hides the list below it. */
@media(min-width:600px) and (max-width:899px){.showcase>img,.showcase>.art{aspect-ratio:16/9}}
@media(min-width:800px){
.services-list li{grid-template-columns:1fr 1.5fr auto;align-items:baseline}
.services-rows .row{grid-template-columns:1fr 1fr;gap:3.5rem}
.services-rows .row:nth-child(even)>:first-child{order:2}
}
${finderCss(".services")}
${Array.from({ length: MAX_CATEGORIES }, (_, i) => `.services:has(.f-cat${i}:checked) .sv-item:not(.is-cat${i}){display:none}`).join("\n")}
`;

export const section: SectionDef = {
  type: "services",
  version: "1.3.0",
  description: "Lists the services entered for the business.",
  variants: ["cards", "list", "rows", "index", "showcase"],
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
        <span>{ctx.t(item.capacity)}</span>
        {detail ? <a href={href(item.id)}>{ctx.ui("details")} →</a> : null}
      </div>
    );
    const included = (item: (typeof all)[number]) => <Included text={ctx.t(item.features)} />;
    // Narrow by the business's own headings, only when there are enough services under two or more of them.
    const own = (item: (typeof all)[number]) => pick(item.category, ctx.site.locales.default, ctx.site.locales.default);
    const categories = [...new Set(items.map(own).filter(Boolean))];
    const filtered = categories.length >= 2 && categories.length <= MAX_CATEGORIES && items.length >= MIN_FOR_FILTER;
    const groups = filtered ? [{ id: "category", label: "wareCategory" as const, options: categories.map((name, i) => ({ key: `cat${i}`, text: ctx.t(items.find((x) => own(x) === name)?.category) })) }] : [];
    const mark = (item: (typeof all)[number], base = "") => {
      const at = categories.indexOf(own(item));
      return [base, filtered && "sv-item", filtered && at >= 0 && `is-cat${at}`].filter(Boolean).join(" ") || undefined;
    };
    const picture = s.props.image ?? all.find((item) => item.image)?.image ?? ctx.site.content.gallery[1]?.image ?? ctx.site.content.gallery[0]?.image;
    return (
      <section className={sectionClass("services", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <Finder ctx={ctx} groups={groups} />
          {items.length === 0 ? (
            <p>
              <Placeholder ctx={ctx} k="addServices" />
            </p>
          ) : s.variant === "index" ? (
            <ol>
              {items.map((item, i) => (
                <li key={item.id} className={mark(item)}>
                  <span className="num" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3>{ctx.t(item.name)}</h3>
                  <p className="muted">
                    {ctx.t(item.summary)} <span className="price">{ctx.t(item.price)}</span>
                  </p>
                  {detail ? (
                    <a className="go" href={href(item.id)} aria-label={`${ctx.ui("details")}: ${ctx.t(item.name)}`}>
                      →
                    </a>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : s.variant === "showcase" ? (
            <div className="showcase">
              {ctx.asset(picture) ? <Picture ctx={ctx} image={picture} sizes="(min-width: 900px) 40vw, 100vw" /> : <Art ctx={ctx} />}
              <ol>
                {items.map((item, i) => (
                  <li key={item.id} className={mark(item)}>
                    <span className="num" aria-hidden="true">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <h3>{ctx.t(item.name)}</h3>
                    <p className="muted">{ctx.t(item.summary)}</p>
                    {included(item)}
                    {meta(item)}
                  </li>
                ))}
              </ol>
            </div>
          ) : s.variant === "list" ? (
            <ol>
              {items.map((item) => (
                <li key={item.id} className={mark(item)}>
                  <h3>{ctx.t(item.name)}</h3>
                  <p className="muted">{ctx.t(item.summary)}</p>
                  {meta(item)}
                </li>
              ))}
            </ol>
          ) : s.variant === "rows" ? (
            items.map((item, i) => (
              <article className={mark(item, "row")} key={item.id}>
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
                  {included(item)}
                  {meta(item)}
                </div>
              </article>
            ))
          ) : (
            <div className="grid">
              {items.map((item, i) => (
                <article className={mark(item, "card")} key={item.id}>
                  {item.image ? <Picture ctx={ctx} image={item.image} sizes="(min-width: 900px) 33vw, 100vw" /> : <span className="num">{String(i + 1).padStart(2, "0")}</span>}
                  <h3>{ctx.t(item.name)}</h3>
                  <p className="muted">{ctx.t(item.summary)}</p>
                  {included(item)}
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
