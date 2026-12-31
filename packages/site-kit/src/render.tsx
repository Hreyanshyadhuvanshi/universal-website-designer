/** Pure renderer: site configuration in, static files out. No file system access. */
import { renderToStaticMarkup } from "react-dom/server";
import { baseCss } from "./base-css";
import { createContext, pagePath, type RenderContext, type SectionDef } from "./context";
import { directionOf } from "./i18n";
import { Footer, Header, WhatsAppFloat } from "./layout";
import { Included } from "./parts";
import type { Page, Section, SiteConfig } from "./schema";
import { absoluteUrl, businessJsonLd, escapeXml, jsonLd, robotsTxt, sitemapXml, truncate } from "./seo";
import { barberCss, boutiqueCss, careCss, chambersCss, diningCss, retreatCss } from "./flagship-css";
import { studioCss } from "./studio-css";
import { fallbackFaces, themeCss } from "./theme";

/** Designs with a style sheet of their own. */
const FINISH: Partial<Record<string, string>> = { studio: studioCss, care: careCss, retreat: retreatCss, dining: diningCss, boutique: boutiqueCss, chambers: chambersCss, barber: barberCss };

export interface RenderOptions {
  registry: Record<string, SectionDef>;
  customCss?: string;
  /** Site root used by the 404 page, which can be served at any depth. */
  basePath?: string;
  year?: number;
  /** For sample websites of made-up businesses: asks search engines to leave every page out */
  noIndex?: boolean;
}

export interface RenderedPage {
  path: string;
  file: string;
  locale: string;
  title: string;
  description: string;
}

export interface RenderResult {
  files: Record<string, string>;
  pages: RenderedPage[];
  usedSections: string[];
}

/** Sections that will actually appear on a page (empty optional sections are dropped). */
export function visibleSections(site: SiteConfig, page: Page, registry: Record<string, SectionDef>): Section[] {
  return page.sections.filter((s) => {
    const def = registry[s.type];
    if (!def) throw new Error(`Unknown section type "${s.type}" on page "${page.id}"`);
    if (!def.variants.includes(s.variant)) throw new Error(`Section "${s.type}" has no variant "${s.variant}"`);
    return def.hasContent ? def.hasContent(site, s) : true;
  });
}

const rootFor = (path: string) => "../".repeat(path.split("/").filter(Boolean).length);

function csp(site: SiteConfig): string {
  const form = site.forms.endpoint ? ` ${new URL(site.forms.endpoint).origin}` : "";
  return `default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'${form}`;
}

interface DocumentInput {
  ctx: RenderContext;
  title: string;
  description: string;
  main: React.ReactNode;
  slug: string | null;
  structured: unknown[];
  ogImage?: string;
  year: number;
  noIndex?: boolean;
}

function document_({ ctx, title, description, main, slug, structured, ogImage, year, noIndex }: DocumentInput): string {
  const { site, locale } = ctx;
  const canonical = slug === null ? "" : absoluteUrl(site, ctx.path);
  const picture = ogImage ? site.assets[ogImage] : undefined;
  const share = picture ? picture.share : site.seo.share;
  const image = share || picture ? absoluteUrl(site, share ?? picture?.src ?? "") : "";
  const head = [
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<meta http-equiv="Content-Security-Policy" content="${escapeXml(csp(site))}">`,
    `<meta name="referrer" content="strict-origin-when-cross-origin">`,
    `<title>${escapeXml(title)}</title>`,
    description ? `<meta name="description" content="${escapeXml(description)}">` : "",
    slug === null || noIndex ? `<meta name="robots" content="noindex">` : "",
    canonical ? `<link rel="canonical" href="${escapeXml(canonical)}">` : "",
    ...(slug !== null && site.seo.siteUrl && site.locales.list.length > 1
      ? site.locales.list.map((l) => `<link rel="alternate" hreflang="${l}" href="${escapeXml(absoluteUrl(site, pagePath(site, l, slug)))}">`)
      : []),
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${escapeXml(site.business.name)}">`,
    `<meta property="og:title" content="${escapeXml(title)}">`,
    description ? `<meta property="og:description" content="${escapeXml(description)}">` : "",
    canonical ? `<meta property="og:url" content="${escapeXml(canonical)}">` : "",
    image ? `<meta property="og:image" content="${escapeXml(image)}">${share ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : ""}<meta name="twitter:card" content="summary_large_image">` : "",
    `<meta name="theme-color" content="${site.theme.colors.bg}">`,
    `<link rel="icon" href="${ctx.file("assets/favicon.svg")}" type="image/svg+xml">`,
    `<link rel="stylesheet" href="${ctx.file("fonts/fonts.css")}">`,
    `<link rel="stylesheet" href="${ctx.file("assets/site.css")}">`,
    ...structured.map((d) => `<script type="application/ld+json">${jsonLd(d)}</script>`),
  ]
    .filter(Boolean)
    .join("\n");
  const body = renderToStaticMarkup(
    <>
      <a className="skip" href="#main">
        {ctx.ui("skip")}
      </a>
      <Header ctx={ctx} />
      <main id="main">{main}</main>
      <Footer ctx={ctx} year={year} />
      <WhatsAppFloat ctx={ctx} />
    </>,
  );
  return `<!doctype html>\n<html lang="${locale}"${directionOf(locale) === "rtl" ? ' dir="rtl"' : ""}>\n<head>\n${head}\n</head>\n<body class="backdrop-${site.theme.backdrop}">\n${body}\n</body>\n</html>\n`;
}

function faviconSvg(site: SiteConfig): string {
  const initial = escapeXml((Array.from(site.business.name.trim())[0] ?? "•").toUpperCase());
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${site.theme.colors.primary}"/><text x="32" y="44" font-family="system-ui,sans-serif" font-size="36" font-weight="700" text-anchor="middle" fill="${site.theme.colors.onPrimary}">${initial}</text></svg>\n`;
}

export function renderSite(site: SiteConfig, options: RenderOptions): RenderResult {
  const { registry } = options;
  const year = options.year ?? new Date().getFullYear();
  const files: Record<string, string> = {};
  const pages: RenderedPage[] = [];
  const used = new Set<string>();
  // The page of reviews is made by the server, not by a page of the website, but it takes its styles from this section.
  if (site.server?.modules.includes("reviews")) used.add("reviews");
  const slugs: { slug: string }[] = [];

  const emit = (locale: string, slug: string, page: Page | null, build: (ctx: RenderContext) => Omit<DocumentInput, "ctx" | "slug" | "year" | "noIndex">) => {
    const path = pagePath(site, locale, slug);
    const ctx = createContext(site, locale, page, path, rootFor(path));
    const input = build(ctx);
    const file = `${path}index.html`;
    files[file] = document_({ ...input, ctx, slug, year, noIndex: options.noIndex });
    pages.push({ path, file, locale, title: input.title, description: input.description });
  };

  for (const locale of site.locales.list) {
    for (const page of site.pages) {
      const sections = visibleSections(site, page, registry);
      emit(locale, page.slug, page, (ctx) => {
        const name = site.business.name;
        const pageTitle = ctx.t(page.title);
        const tagline = ctx.t(site.business.tagline);
        const title = page.slug === "" ? [name, tagline].filter(Boolean).join(" — ") : `${pageTitle} | ${name}`;
        const fallback = [page.slug === "" ? "" : `${pageTitle} —`, ctx.t(site.business.description) || tagline].filter(Boolean).join(" ");
        const hero = sections.find((s) => s.props.image)?.props.image;
        return {
          title,
          description: truncate(ctx.t(page.description) || fallback),
          ogImage: hero ?? site.business.logo,
          structured: page.slug === "" ? [businessJsonLd(ctx)] : [],
          main: sections.map((s) => {
            used.add(s.type);
            const def = registry[s.type] as SectionDef;
            return (
              <div id={s.id} key={s.id}>
                {def.render(ctx, s)}
              </div>
            );
          }),
        };
      });
    }
    if (site.features.serviceDetailPages) {
      const contact = site.pages.find((p) => p.id === "contact");
      // Core files never import a single section, so the consultation form is recognised by its name.
      const consultation = site.pages.find((p) => p.sections.some((s) => s.type === "consultation" && s.variant === "request"));
      for (const service of site.content.services) {
        emit(locale, `service/${service.id}`, null, (ctx) => {
          const name = ctx.t(service.name);
          const description = ctx.t(service.description) || ctx.t(service.summary);
          const image = ctx.asset(service.image);
          return {
            title: `${name} | ${site.business.name}`,
            description: truncate(description || name),
            ogImage: service.image,
            structured: [{ "@context": "https://schema.org", "@type": "Service", name, ...(description && { description }), provider: { "@type": site.seo.schemaType, name: site.business.name } }],
            main: (
              <article className="section detail">
                <div className="wrap" style={undefined}>
                  <p className="eyebrow">{site.business.name}</p>
                  <h1>{name}</h1>
                  {image ? <img src={image.src} srcSet={image.srcSet} width={image.width} height={image.height} alt={image.alt} /> : null}
                  <p className="lead">{description}</p>
                  <p>
                    <strong>{[ctx.t(service.price), ctx.t(service.duration), ctx.t(service.capacity)].filter(Boolean).join(" · ")}</strong>
                  </p>
                  <Included text={ctx.t(service.features)} />
                  {ctx.t(service.documents).trim() ? (
                    <>
                      <h2>{ctx.ui("docsTitle")}</h2>
                      <Included text={ctx.t(service.documents)} />
                    </>
                  ) : null}
                  <div className="actions">
                    {consultation ? (
                      <a className="btn btn-solid" href={ctx.pageUrl(consultation.id)}>
                        {ctx.ui("consultButton")}
                      </a>
                    ) : contact ? (
                      <a className="btn btn-solid" href={ctx.pageUrl("contact")}>
                        {ctx.ui("enquire")}
                      </a>
                    ) : null}
                    <a className="btn btn-ghost" href={ctx.pathUrl(pagePath(site, locale, ""))}>
                      {ctx.ui("backHome")}
                    </a>
                  </div>
                </div>
              </article>
            ),
          };
        });
      }
    }
  }

  // Sections that give each of their items a page of its own.
  const details = [...new Set(site.pages.flatMap((p) => p.sections.map((s) => s.type)))].flatMap((type) => registry[type]?.details?.(site) ?? []);
  for (const locale of site.locales.list) {
    for (const detail of details) {
      emit(locale, detail.slug, null, (ctx) => ({
        title: `${detail.title(ctx)} | ${site.business.name}`,
        description: truncate(detail.description(ctx) || detail.title(ctx)),
        ogImage: detail.image,
        structured: [],
        main: detail.render(ctx),
      }));
    }
  }

  for (const page of site.pages) slugs.push({ slug: page.slug });
  for (const detail of details) slugs.push({ slug: detail.slug });
  if (site.features.serviceDetailPages) for (const s of site.content.services) slugs.push({ slug: `service/${s.id}` });

  const notFound = createContext(site, site.locales.default, null, "", options.basePath ?? "/");
  files["404.html"] = document_({
    ctx: notFound,
    title: `${notFound.ui("notFoundTitle")} | ${site.business.name}`,
    description: "",
    slug: null,
    structured: [],
    year,
    main: (
      <section className="section">
        <div className="wrap">
          <h1>{notFound.ui("notFoundTitle")}</h1>
          <p className="lead">{notFound.ui("notFoundText")}</p>
          <a className="btn btn-solid" href={notFound.pathUrl("")}>
            {notFound.ui("backHome")}
          </a>
        </div>
      </section>
    ),
  });

  const sectionCss = [...used].sort().map((type) => (registry[type] as SectionDef).css);
  const detailCss = site.features.serviceDetailPages ? ".detail .wrap{max-width:52rem}.detail img{width:100%;border-radius:var(--radius);margin-block:1.5rem}.detail h1{font-size:clamp(2.1rem,5vw,3.5rem);margin:0 0 1rem}.detail h2{font-size:1.5rem;margin:2rem 0 .75rem}" : "";
  files["assets/site.css"] = [fallbackFaces(site.theme), themeCss(site.theme), baseCss, ...sectionCss, detailCss, FINISH[site.theme.backdrop] ?? "", options.customCss ?? ""].join("\n");
  files["assets/favicon.svg"] = faviconSvg(site);
  files["robots.txt"] = robotsTxt(site);
  if (site.seo.siteUrl) files["sitemap.xml"] = sitemapXml(site, slugs);

  return { files, pages, usedSections: [...used].sort() };
}
