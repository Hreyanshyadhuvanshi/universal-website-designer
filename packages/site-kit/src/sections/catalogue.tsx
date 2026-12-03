/**
 * A shop's product catalogue: a list that can be narrowed without scripts, a page for each
 * product, and the product enquiry. A dynamic website receives the enquiry itself; every other
 * website offers WhatsApp and a call. Nothing is sold here: no cart, stock count or payment.
 */
import type { DetailPage, RenderContext, SectionDef } from "../context";
import type { UiKey } from "../i18n";
import { pick } from "../i18n";
import { Actions, detailCss, DirectContact, entryUrl, Facts, Finder, Head, Included, listingCss, Picture, Placeholder, requestCss, sectionClass, Shelf } from "../parts";
import { AVAILABILITY, type Product, type SiteConfig } from "../schema";

export const AVAILABILITY_LABELS = { available: "wareAvailable", order: "wareOrder", out: "wareOut" } as const;
/** More categories than this and the list is not narrowed by category: the choices would crowd the page. */
export const MAX_CATEGORIES = 30;
/** Long enough for a shopping list. */
export const MAX_MESSAGE = 1000;

export const productSlug = (product: Product) => `product/${product.id}`;

const inDefault = (site: SiteConfig, value: Product["name"]) => pick(value, site.locales.default, site.locales.default);
/** Name and item code as the business reads them, kept with an enquiry so that it stays readable later. */
export const productTitle = (site: SiteConfig, product: Product) => [inDefault(site, product.name), product.code].filter(Boolean).join(" — ");

export interface AskValues {
  name: string;
  phone: string;
  email: string;
  product: string;
  option: string;
  quantity: string;
  message: string;
  consent: string;
}
export type AskErrors = Partial<Record<keyof AskValues, boolean>>;

const MESSAGES: Record<keyof AskValues, UiKey> = { name: "errName", phone: "errPhone", email: "errEmail", product: "errChoice", option: "errShorter", quantity: "errShorter", message: "errShorter", consent: "errConsent" };

export const storesEnquiries = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("product-enquiries");

/** `about` fixes the product, on its own page; otherwise the visitor may choose one or write a list. */
export function AskForm({ ctx, about, values, errors, empty }: { ctx: RenderContext; about?: Product; values?: AskValues; errors?: AskErrors; empty?: boolean }) {
  const invalid = (key: keyof AskValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof AskValues, text: UiKey = MESSAGES[key]) =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(text)}
      </span>
    ) : null;
  const input = (key: keyof AskValues, label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>
      {ctx.ui(label)}
      <input name={key} defaultValue={values?.[key]} aria-invalid={invalid(key)} {...props} />
      {problem(key)}
    </label>
  );
  const products = ctx.site.content.products;
  return (
    <form action={ctx.pathUrl("product-enquiry")} method="post">
      {input("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
      <div className="two">
        {input("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
        {input("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
      </div>
      {about ? (
        <input type="hidden" name="product" value={about.id} />
      ) : products.length ? (
        <label>
          {ctx.ui("askProduct")}
          <select name="product" defaultValue={values?.product ?? ""} aria-invalid={invalid("product")}>
            <option value="">{ctx.ui("askNoProduct")}</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {[ctx.t(p.name), p.code].filter(Boolean).join(" — ")}
              </option>
            ))}
          </select>
          {problem("product")}
        </label>
      ) : null}
      <div className="two">
        {input("option", "askOption", { maxLength: 100 })}
        {input("quantity", "askQuantity", { maxLength: 40 })}
      </div>
      <label>
        {ctx.ui("askMessage")}
        <textarea name="message" rows={about ? 3 : 5} maxLength={MAX_MESSAGE} defaultValue={values?.message} aria-invalid={invalid("message")} />
        {problem("message", empty ? "errNeedItem" : "errShorter")}
      </label>
      <input type="hidden" name="locale" value={ctx.locale} />
      {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
      <div className="sr-only" aria-hidden="true">
        <input name="company_url" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="consent">
        <input type="checkbox" name="consent" value="yes" required defaultChecked={values?.consent === "yes"} aria-invalid={invalid("consent")} />
        <span>{ctx.ui("apptConsent")}</span>
      </label>
      {problem("consent")}
      <button className="btn btn-solid" type="submit">
        {ctx.ui("askSend")}
      </button>
    </form>
  );
}

function Ask({ ctx, about }: { ctx: RenderContext; about?: Product }) {
  if (storesEnquiries(ctx)) return <AskForm ctx={ctx} about={about} />;
  return <DirectContact ctx={ctx} message={about ? `${ctx.ui("waItem")} ${[ctx.t(about.name), about.code].filter(Boolean).join(", ")}` : ctx.ui("askWa")} />;
}

function Tags({ ctx, product }: { ctx: RenderContext; product: Product }) {
  return product.availability ? (
    <p className={product.availability === "out" ? "tags gone" : "tags"}>
      <span>{ctx.ui(AVAILABILITY_LABELS[product.availability])}</span>
    </p>
  ) : null;
}

const swatch = (ctx: RenderContext, product: Product) => (
  <div className="tile" aria-hidden="true">
    {Array.from(ctx.t(product.name))[0]}
  </div>
);

function Card({ ctx, product, className }: { ctx: RenderContext; product: Product; className?: string }) {
  return (
    <li className={className ? `entry ware ${className}` : "entry ware"}>
      <article className={ctx.asset(product.image)?.cutout ? "card is-cutout" : "card"}>
        {product.image ? <Picture ctx={ctx} image={product.image} sizes="(min-width: 900px) 25vw, 100vw" /> : swatch(ctx, product)}
        <Tags ctx={ctx} product={product} />
        <h3>{ctx.t(product.name)}</h3>
        <p className="eyebrow">{ctx.t(product.category)}</p>
        <p className="price">{ctx.t(product.price)}</p>
        <p className="muted">{ctx.t(product.summary)}</p>
        <a className="more" href={entryUrl(ctx, productSlug(product))} aria-label={`${ctx.ui("details")}: ${ctx.t(product.name)}`}>
          {ctx.ui("details")} →
        </a>
      </article>
    </li>
  );
}

const STATES = AVAILABILITY.filter((v) => v !== "");

/** The choices the list can be narrowed by: only what the entered products really differ in. */
function filters(ctx: RenderContext) {
  const all = ctx.site.content.products;
  const categories = [...new Set(all.map((p) => inDefault(ctx.site, p.category)).filter(Boolean))];
  const groups = [
    {
      id: "category",
      label: "wareCategory" as const,
      options: categories.length > MAX_CATEGORIES ? [] : categories.map((name, i) => ({ key: `cat${i}`, text: ctx.t(all.find((p) => inDefault(ctx.site, p.category) === name)?.category) })),
    },
    { id: "availability", label: "wareAvailability" as const, options: STATES.filter((v) => all.some((p) => p.availability === v)).map((v) => ({ key: v, text: ctx.ui(AVAILABILITY_LABELS[v]) })) },
  ].filter((g) => g.options.length > 1);
  const marks = (p: Product) => {
    const category = categories.indexOf(inDefault(ctx.site, p.category));
    return [category >= 0 && category < MAX_CATEGORIES && `is-cat${category}`, p.availability && `is-${p.availability}`].filter(Boolean).join(" ");
  };
  return { groups, marks };
}

function Listing({ ctx }: { ctx: RenderContext }) {
  const { groups, marks } = filters(ctx);
  return (
    <>
      <Finder ctx={ctx} groups={groups} />
      <Shelf ctx={ctx} counted={groups.length > 0}>
        {ctx.site.content.products.map((p) => (
          <Card key={p.id} ctx={ctx} product={p} className={marks(p)} />
        ))}
      </Shelf>
    </>
  );
}

function listingUrl(ctx: RenderContext): string {
  const page = ctx.site.pages.find((p) => p.sections.some((s) => s.type === "catalogue" && s.variant === "list"));
  return ctx.pageUrl(page?.id ?? "home");
}

function Detail({ ctx, product }: { ctx: RenderContext; product: Product }) {
  const rows: [UiKey, string][] = [
    ["wareCategory", ctx.t(product.category)],
    ["wareOptions", ctx.t(product.options)],
    ["wareCode", product.code],
  ];
  const description = ctx.t(product.description) || ctx.t(product.summary);
  const features = ctx.t(product.features);
  const story = !!(ctx.asset(product.image) || description || features);
  return (
    <article className="section catalogue catalogue-detail">
      <div className="wrap">
        <p>
          <a href={listingUrl(ctx)}>← {ctx.ui("propBack")}</a>
        </p>
        <Tags ctx={ctx} product={product} />
        <h1>{ctx.t(product.name)}</h1>
        <div className={story ? "about" : "about solo"}>
          {story ? (
            <div className={ctx.asset(product.image)?.cutout ? "show is-cutout" : "show"}>
              {product.image ? <Picture ctx={ctx} image={product.image} sizes="(min-width: 900px) 60vw, 100vw" eager /> : null}
              {description ? <p className="lead">{description}</p> : null}
              {features ? (
                <>
                  <h2 className="sub">{ctx.ui("wareFeatures")}</h2>
                  <Included text={features} />
                </>
              ) : null}
            </div>
          ) : null}
          <div className="facts">
            {ctx.t(product.price) ? <p className="price">{ctx.t(product.price)}</p> : null}
            <Facts ctx={ctx} rows={rows} />
            <p className="muted small">{ctx.ui("wareNote")}</p>
          </div>
        </div>
        <div className="askbox ask">
          <h2>{ctx.ui("askTitle")}</h2>
          <p>{ctx.ui("askNote")}</p>
          <div className="box narrow">
            <Ask ctx={ctx} about={product} />
          </div>
        </div>
      </div>
    </article>
  );
}

const details = (site: SiteConfig): DetailPage[] =>
  site.content.products.map((product) => ({
    slug: productSlug(product),
    image: product.image,
    title: (ctx) => [ctx.t(product.name), ctx.t(product.category)].filter(Boolean).join(", "),
    description: (ctx) => ctx.t(product.summary) || ctx.t(product.description) || [ctx.t(product.name), ctx.t(product.category), ctx.t(product.price)].filter(Boolean).join(" · "),
    render: (ctx) => <Detail ctx={ctx} product={product} />,
  }));

const css = `${requestCss(".askbox")}
${listingCss(".catalogue", [...STATES, ...Array.from({ length: MAX_CATEGORIES }, (_, i) => `cat${i}`)])}
${detailCss(".catalogue-detail")}
.catalogue .listings{grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))}
.catalogue .card>img,.catalogue .card>.tile{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:var(--radius);margin-bottom:.35rem}
.catalogue .card.is-cutout>img,.catalogue .show.is-cutout>img{object-fit:contain}
.catalogue .card>.tile{display:grid;place-items:center;background:linear-gradient(145deg,var(--surface),var(--bg));border:1px solid var(--border);font-family:var(--font-heading);font-size:3.5rem;color:var(--link)}
.catalogue .card h3{margin:0;font-size:1.2rem}
.catalogue .card .eyebrow{margin:0}
.catalogue-detail .show>img{width:100%;max-height:36rem;aspect-ratio:1;object-fit:cover;border-radius:var(--radius);margin-bottom:1.5rem}
@media(max-width:559px){.catalogue .listings{grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem}.catalogue .entry .card{padding:.75rem}.catalogue .card h3{font-size:1.05rem}.catalogue .card .price{font-size:1.05rem}.catalogue .card .muted{display:none}}
`;

export const section: SectionDef = {
  type: "catalogue",
  version: "1.0.0",
  description: "Shop catalogue with a page for each product, a list that can be narrowed, and the product enquiry (no online checkout).",
  variants: ["list", "featured", "request"],
  css,
  details,
  render(ctx, s) {
    if (s.variant === "request") {
      const { hours } = ctx.site.business;
      return (
        <section className={sectionClass("catalogue", s, "askbox")}>
          <div className="wrap">
            <Head ctx={ctx} section={s} />
            <div className="cols">
              <div className="notes">
                <p>{ctx.ui("askNote")}</p>
                {hours.length ? (
                  <div>
                    <p className="eyebrow">{ctx.ui("hours")}</p>
                    {hours.map((h) => (
                      <p key={ctx.t(h.days)}>
                        {ctx.t(h.days)}: {ctx.t(h.time)}
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
              <div className="box">
                <Ask ctx={ctx} />
              </div>
            </div>
          </div>
        </section>
      );
    }
    const all = ctx.site.content.products;
    // The front page shows first what can be had now.
    const featured = [...all].sort((a, b) => Number(a.availability === "out") - Number(b.availability === "out")).slice(0, s.props.limit ?? 4);
    return (
      <section className={sectionClass("catalogue", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          {all.length === 0 ? (
            <p>
              <Placeholder ctx={ctx} k="addProducts" />
            </p>
          ) : s.variant === "featured" ? (
            <ul className="grid listings">
              {featured.map((p) => (
                <Card key={p.id} ctx={ctx} product={p} />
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
