/**
 * Creative work: a list that can be narrowed by category without scripts, and a page for each
 * piece with its pictures and a link to a video kept elsewhere. Nothing is embedded from
 * another website, and everything shown is the business's own wording.
 */
import type { DetailPage, RenderContext, SectionDef } from "../context";
import { pick } from "../i18n";
import { Actions, detailCss, entryUrl, Finder, Head, listingCss, Picture, sectionClass, Shelf } from "../parts";
import type { SiteConfig, Work } from "../schema";

/** More categories than this and the list is not narrowed: the choices would crowd the page. */
export const MAX_CATEGORIES = 30;

export const workSlug = (work: Work) => `work/${work.id}`;

const inDefault = (site: SiteConfig, value: Work["name"]) => pick(value, site.locales.default, site.locales.default);
const facts = (ctx: RenderContext, w: Work) => [ctx.t(w.category), ctx.t(w.when), ctx.t(w.location)].filter(Boolean).join(" · ");

function Card({ ctx, work, className }: { ctx: RenderContext; work: Work; className?: string }) {
  const cover = work.image || work.photos[0] || "";
  return (
    <li className={className ? `entry piece ${className}` : "entry piece"}>
      <article className="card">
        {cover ? (
          <Picture ctx={ctx} image={cover} sizes="(min-width: 900px) 33vw, 100vw" />
        ) : (
          <div className="tile" aria-hidden="true">
            {ctx.t(work.category)}
          </div>
        )}
        <h3>{ctx.t(work.name)}</h3>
        <p className="muted">{facts(ctx, work)}</p>
        <p className="muted">{ctx.t(work.summary)}</p>
        <a className="more" href={entryUrl(ctx, workSlug(work))} aria-label={`${ctx.ui("details")}: ${ctx.t(work.name)}`}>
          {ctx.ui("details")} →
        </a>
      </article>
    </li>
  );
}

const DEMO = {
  preview: { en: "Live preview", hi: "लाइव देखें" },
  request: { en: "Request this design", hi: "यह डिज़ाइन चाहिए" },
  soon: { en: "Coming soon", hi: "जल्द आ रहा है" },
  search: { en: "Search designs", hi: "डिज़ाइन खोजें" },
  find: { en: "Search", hi: "खोजें" },
};

/** A design that can be opened and asked for; one without an address is only announced. */
function DemoCard({ ctx, work, className }: { ctx: RenderContext; work: Work; className?: string }) {
  const external = work.url.startsWith("https://");
  const asks = ctx.site.server?.modules.includes("project-enquiries");
  return (
    <li className={className ? `entry piece ${className}` : "entry piece"}>
      <article className="card">
        {work.image ? (
          <span className="frame">
            <Picture ctx={ctx} image={work.image} sizes="(min-width: 900px) 50vw, 100vw" />
          </span>
        ) : (
          <div className="tile" aria-hidden="true">
            {ctx.t(work.category)}
          </div>
        )}
        <p className="eyebrow">{ctx.t(work.category)}</p>
        <h3>{ctx.t(work.name)}</h3>
        <p className="muted">{ctx.t(work.summary)}</p>
        {work.url ? (
          <div className="demo-actions">
            {/* A demo is a whole website of its own, built beside this one. */}
            <a className="btn btn-solid" href={external ? work.url : ctx.pathUrl(work.url)} target="_blank" rel="noopener noreferrer" aria-label={`${ctx.t(DEMO.preview)}: ${ctx.t(work.name)}`}>
              {ctx.t(DEMO.preview)}
            </a>
            {asks ? (
              <form action={ctx.pathUrl("start")} method="get">
                <input type="hidden" name="demo" value={work.id} />
                <input type="hidden" name="lang" value={ctx.locale} />
                <button className="btn btn-ghost" type="submit" aria-label={`${ctx.t(DEMO.request)}: ${ctx.t(work.name)}`}>
                  {ctx.t(DEMO.request)}
                </button>
              </form>
            ) : null}
          </div>
        ) : (
          <p className="soon">{ctx.t(DEMO.soon)}</p>
        )}
      </article>
    </li>
  );
}

export function DemoCards({ ctx, works }: { ctx: RenderContext; works: Work[] }) {
  return (
    <ul className="grid listings">
      {works.map((w) => (
        <DemoCard key={w.id} ctx={ctx} work={w} />
      ))}
    </ul>
  );
}

export function DemoSearch({ ctx, value = "" }: { ctx: RenderContext; value?: string }) {
  return ctx.site.server?.modules.includes("project-enquiries") ? (
    <form className="demo-search" action={ctx.pathUrl("demo-search")} method="get" aria-label={ctx.t(DEMO.search)}>
      <input type="hidden" name="lang" value={ctx.locale} />
      <label>
        <span className="sr-only">{ctx.t(DEMO.search)}</span>
        <input type="search" name="q" defaultValue={value} maxLength={80} placeholder={ctx.t(DEMO.search)} />
      </label>
      <button className="btn btn-ghost" type="submit">
        {ctx.t(DEMO.find)}
      </button>
    </form>
  ) : null;
}

function Listing({ ctx, demos = false }: { ctx: RenderContext; demos?: boolean }) {
  const Item = demos ? DemoCard : Card;
  const all = ctx.site.content.works;
  const categories = [...new Set(all.map((w) => inDefault(ctx.site, w.category)).filter(Boolean))];
  const options = categories.length > MAX_CATEGORIES ? [] : categories.map((category, i) => ({ key: `at${i}`, text: ctx.t(all.find((w) => inDefault(ctx.site, w.category) === category)?.category) }));
  const groups = options.length > 1 ? [{ id: "category", label: "workCategory" as const, options }] : [];
  const mark = (w: Work) => {
    const at = categories.indexOf(inDefault(ctx.site, w.category));
    return at >= 0 && at < MAX_CATEGORIES ? `is-at${at}` : "";
  };
  return (
    <>
      <Finder ctx={ctx} groups={groups} />
      <Shelf ctx={ctx} counted={groups.length > 0}>
        {all.map((w) => (
          <Item key={w.id} ctx={ctx} work={w} className={mark(w)} />
        ))}
      </Shelf>
    </>
  );
}

const pageWith = (site: SiteConfig, type: string, variant?: string) => site.pages.find((p) => p.sections.some((s) => s.type === type && (!variant || s.variant === variant)));

function Detail({ ctx, work }: { ctx: RenderContext; work: Work }) {
  const list = pageWith(ctx.site, "works", "list");
  const asking = pageWith(ctx.site, "eventenquiry");
  const description = ctx.t(work.description) || ctx.t(work.summary);
  const line = facts(ctx, work);
  return (
    <article className="section works works-detail">
      <div className="wrap">
        <p>
          <a href={ctx.pageUrl(list?.id ?? "home")}>← {ctx.ui("workBack")}</a>
        </p>
        <h1>{ctx.t(work.name)}</h1>
        {line ? <p className="muted line">{line}</p> : null}
        {work.image ? <Picture ctx={ctx} image={work.image} sizes="(min-width: 1100px) 1100px, 100vw" eager /> : null}
        {description ? <p className="lead">{description}</p> : null}
        {work.photos.length ? (
          <div className="shots">
            {work.photos.map((photo) => (
              <Picture key={photo} ctx={ctx} image={photo} sizes="(min-width: 700px) 50vw, 100vw" />
            ))}
          </div>
        ) : null}
        <div className="actions">
          {work.video ? (
            <a className="btn btn-solid" href={work.video} target="_blank" rel="noopener noreferrer">
              {ctx.ui("workVideo")}
            </a>
          ) : null}
          {asking ? (
            <a className="btn btn-ghost" href={ctx.pageUrl(asking.id)}>
              {ctx.ui("workAsk")}
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}

const details = (site: SiteConfig): DetailPage[] =>
  site.content.works.filter((work) => !work.url).map((work) => ({
    slug: workSlug(work),
    image: work.image || work.photos[0] || "",
    title: (ctx) => ctx.t(work.name),
    description: (ctx) => ctx.t(work.summary) || ctx.t(work.description) || facts(ctx, work),
    render: (ctx) => <Detail ctx={ctx} work={work} />,
  }));

const css = `
${listingCss(".works", Array.from({ length: MAX_CATEGORIES }, (_, i) => `at${i}`))}
${detailCss(".works-detail")}
.works.works-showcase .card>img{aspect-ratio:3/2;object-position:top;border:1px solid var(--border)}
.demo-actions{display:flex;flex-wrap:wrap;gap:.6rem;margin-top:auto;padding-top:.75rem}
.demo-actions form{margin:0}
.demo-actions>*{flex:1 1 11rem}
.demo-actions .btn{width:100%;justify-content:center;text-align:center;min-height:2.75rem;padding:.5rem .9rem;font-size:.95rem}
.soon{margin-top:auto!important;font-weight:700;color:var(--link)}
.demo-search{display:flex;gap:.6rem;margin-bottom:1.5rem;max-width:30rem}
.demo-search label{flex:1}
.demo-search input{width:100%;min-height:3rem;padding:.6rem .9rem;font:inherit;color:var(--text);background:var(--bg);border:1px solid var(--muted);border-radius:var(--radius-button)}
.works .listings{grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))}
.works .card>img,.works .card>.tile{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--radius);margin-bottom:.35rem}
.works .card>.tile{display:grid;place-items:center;padding:1rem;text-align:center;background:var(--surface);border:1px solid var(--border);font-family:var(--font-heading);font-size:1.35rem;color:var(--link)}
.works-detail .wrap{max-width:70rem}
.works-detail .line{margin-top:-.75rem}
.works-detail img{width:100%;height:auto;border-radius:var(--radius)}
.works-detail .lead{max-width:46rem;margin-top:1.5rem;white-space:pre-line}
.works-detail .shots{display:grid;gap:1.25rem;margin:2rem 0;align-items:start}
@media(min-width:700px){.works-detail .shots{grid-template-columns:1fr 1fr}}
`;

export const section: SectionDef = {
  type: "works",
  version: "1.1.0",
  description: "Pieces of creative work with a page for each and a list that can be narrowed by category.",
  variants: ["showcase", "list", "featured"],
  css,
  details,
  hasContent: (site) => site.content.works.length > 0,
  render(ctx, s) {
    const all = ctx.site.content.works;
    // Without a page of its own for the whole list, the front page shows all of it.
    const shown = pageWith(ctx.site, "works", "list") ? all.slice(0, s.props.limit ?? 6) : all;
    return (
      <section className={sectionClass("works", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          {s.variant === "showcase" ? (
            s.props.limit ? (
              <DemoCards ctx={ctx} works={all.filter((w) => w.url).slice(0, s.props.limit)} />
            ) : (
              <>
                <DemoSearch ctx={ctx} />
                <Listing ctx={ctx} demos />
              </>
            )
          ) : s.variant === "featured" ? (
            <ul className="grid listings">
              {shown.map((w) => (
                <Card key={w.id} ctx={ctx} work={w} />
              ))}
            </ul>
          ) : (
            <Listing ctx={ctx} />
          )}
          <Actions ctx={ctx} section={s} />
        </div>
      </section>
    );
  },
};
