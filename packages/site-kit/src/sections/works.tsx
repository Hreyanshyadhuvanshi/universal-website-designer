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

function Listing({ ctx }: { ctx: RenderContext }) {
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
          <Card key={w.id} ctx={ctx} work={w} className={mark(w)} />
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
  site.content.works.map((work) => ({
    slug: workSlug(work),
    image: work.image || work.photos[0] || "",
    title: (ctx) => ctx.t(work.name),
    description: (ctx) => ctx.t(work.summary) || ctx.t(work.description) || facts(ctx, work),
    render: (ctx) => <Detail ctx={ctx} work={work} />,
  }));

const css = `
${listingCss(".works", Array.from({ length: MAX_CATEGORIES }, (_, i) => `at${i}`))}
${detailCss(".works-detail")}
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
  version: "1.0.0",
  description: "Pieces of creative work with a page for each and a list that can be narrowed by category.",
  variants: ["list", "featured"],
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
          {s.variant === "featured" ? (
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
