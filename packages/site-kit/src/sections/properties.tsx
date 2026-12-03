/**
 * Properties or projects: a list that can be narrowed without scripts, a page for each one,
 * and the site visit request. A dynamic website receives the request itself; every other
 * website offers WhatsApp and a call. Everything shown is the business's own wording.
 */
import type { DetailPage, RenderContext, SectionDef } from "../context";
import type { UiKey } from "../i18n";
import { pick } from "../i18n";
import { Actions, detailCss, DirectContact, entryUrl, Facts, Finder, Head, Included, listingCss, Picture, Placeholder, requestCss, sectionClass, Shelf } from "../parts";
import { type Property, PROPERTY_PURPOSES, PROPERTY_TYPES, type SiteConfig } from "../schema";

export const PURPOSE_LABELS = { sale: "propSale", rent: "propRent" } as const;
export const TYPE_LABELS = { apartment: "propApartment", house: "propHouse", plot: "propPlot", shop: "propShop", office: "propOffice", other: "propOther" } as const;
export const STATE_LABELS = { ready: "propReady", construction: "propConstruction", upcoming: "propUpcoming", completed: "propCompleted", sold: "propSold", rented: "propRented" } as const;
/** More places than this and the list is not narrowed by place: the choices would crowd the page. */
export const MAX_PLACES = 30;

export const VISIT_TIMES = ["any", "morning", "afternoon", "evening"] as const;
export type VisitTime = (typeof VISIT_TIMES)[number];
export const VISIT_TIME_LABELS = { any: "apptAny", morning: "apptMorning", afternoon: "apptAfternoon", evening: "apptEvening" } as const;

export const isGone = (property: Property) => property.status === "sold" || property.status === "rented";
/** Only what is still available can be asked about. */
export const visitable = (site: SiteConfig) => site.content.properties.filter((p) => !isGone(p));
export const propertySlug = (property: Property) => `property/${property.id}`;

const inDefault = (site: SiteConfig, value: Property["name"]) => pick(value, site.locales.default, site.locales.default);
/** Name and place as the business reads them, kept with a request so that it stays readable later. */
export const propertyTitle = (site: SiteConfig, property: Property) => [inDefault(site, property.name), inDefault(site, property.location)].filter(Boolean).join(" — ");

export interface VisitValues {
  name: string;
  phone: string;
  email: string;
  property: string;
  date: string;
  time: string;
  note: string;
  consent: string;
}
export type VisitErrors = Partial<Record<keyof VisitValues, boolean>>;

const MESSAGES: Record<keyof VisitValues, UiKey> = { name: "errName", phone: "errPhone", email: "errEmail", property: "errChoice", date: "errDate", time: "errChoice", note: "errShorter", consent: "errConsent" };

export const storesVisits = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("site-visits");

/** `about` fixes the property, on its own page; otherwise the visitor may choose one. */
export function VisitForm({ ctx, about, values, errors, dates }: { ctx: RenderContext; about?: Property; values?: VisitValues; errors?: VisitErrors; dates?: { min: string; max: string } }) {
  const invalid = (key: keyof VisitValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof VisitValues) =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(MESSAGES[key])}
      </span>
    ) : null;
  const input = (key: keyof VisitValues, label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>
      {ctx.ui(label)}
      <input name={key} defaultValue={values?.[key]} aria-invalid={invalid(key)} {...props} />
      {problem(key)}
    </label>
  );
  const choices = visitable(ctx.site);
  return (
    <form action={ctx.pathUrl("visit-request")} method="post">
      {input("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
      <div className="two">
        {input("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
        {input("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
      </div>
      {about ? (
        <input type="hidden" name="property" value={about.id} />
      ) : choices.length ? (
        <label>
          {ctx.ui("visitChoice")}
          <select name="property" defaultValue={values?.property ?? ""} aria-invalid={invalid("property")}>
            <option value="">{ctx.ui("apptNoChoice")}</option>
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {[ctx.t(p.name), ctx.t(p.location)].filter(Boolean).join(" — ")}
              </option>
            ))}
          </select>
          {problem("property")}
        </label>
      ) : null}
      <div className="two">
        {input("date", "apptDate", { type: "date", required: true, min: dates?.min, max: dates?.max })}
        <label>
          {ctx.ui("apptTime")}
          <select name="time" defaultValue={values?.time ?? "any"} aria-invalid={invalid("time")}>
            {VISIT_TIMES.map((t) => (
              <option key={t} value={t}>
                {ctx.ui(VISIT_TIME_LABELS[t])}
              </option>
            ))}
          </select>
          {problem("time")}
        </label>
      </div>
      <label>
        {ctx.ui("travelNote")}
        <textarea name="note" rows={3} maxLength={500} defaultValue={values?.note} aria-invalid={invalid("note")} />
        {problem("note")}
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
        {ctx.ui("visitSend")}
      </button>
    </form>
  );
}

function Ask({ ctx, about }: { ctx: RenderContext; about?: Property }) {
  if (storesVisits(ctx)) return <VisitForm ctx={ctx} about={about} />;
  return <DirectContact ctx={ctx} message={about ? `${ctx.ui("visitWaAbout")} ${[ctx.t(about.name), ctx.t(about.location)].filter(Boolean).join(", ")}` : ctx.ui("visitWa")} />;
}

function Tags({ ctx, property }: { ctx: RenderContext; property: Property }) {
  // Something sold or rented out is no longer "for sale": only that it is gone is said.
  const purpose = !isGone(property) && property.purpose;
  const tags = [purpose && ctx.ui(PURPOSE_LABELS[purpose]), property.status && ctx.ui(STATE_LABELS[property.status])].filter((t): t is string => !!t);
  return tags.length ? (
    <p className={isGone(property) ? "tags gone" : "tags"}>
      {tags.map((tag) => (
        <span key={tag}>{tag}</span>
      ))}
    </p>
  ) : null;
}

const facts = (ctx: RenderContext, p: Property) => [ctx.t(p.location), ctx.t(p.configuration), ctx.t(p.size)].filter(Boolean).join(" · ");


function Card({ ctx, property, className }: { ctx: RenderContext; property: Property; className?: string }) {
  return (
    <li className={className ? `entry prop ${className}` : "entry prop"}>
      <article className="card">
        {property.image ? (
          <Picture ctx={ctx} image={property.image} sizes="(min-width: 900px) 33vw, 100vw" />
        ) : (
          <div className="tile" aria-hidden="true">
            {property.type ? ctx.ui(TYPE_LABELS[property.type]) : ""}
          </div>
        )}
        <Tags ctx={ctx} property={property} />
        <h3>{ctx.t(property.name)}</h3>
        <p className="muted">{facts(ctx, property)}</p>
        <p className="price">{ctx.t(property.price)}</p>
        <p className="muted">{ctx.t(property.summary)}</p>
        <a className="more" href={entryUrl(ctx, propertySlug(property))} aria-label={`${ctx.ui("details")}: ${ctx.t(property.name)}`}>
          {ctx.ui("details")} →
        </a>
      </article>
    </li>
  );
}

/** The choices the list can be narrowed by: only what the entered items really differ in. */
function filters(ctx: RenderContext) {
  const all = ctx.site.content.properties;
  const places = [...new Set(all.map((p) => inDefault(ctx.site, p.location)).filter(Boolean))];
  const purposes = PURPOSE_VALUES.filter((v) => all.some((p) => p.purpose === v));
  const types = TYPE_VALUES.filter((v) => all.some((p) => p.type === v));
  const groups = [
    { id: "purpose", label: "propPurpose" as const, options: purposes.map((v) => ({ key: v, text: ctx.ui(PURPOSE_LABELS[v]) })) },
    { id: "type", label: "propType" as const, options: types.map((v) => ({ key: v, text: ctx.ui(TYPE_LABELS[v]) })) },
    { id: "place", label: "propLocation" as const, options: places.length > MAX_PLACES ? [] : places.map((place, i) => ({ key: `at${i}`, text: ctx.t(all.find((p) => inDefault(ctx.site, p.location) === place)?.location) })) },
  ].filter((g) => g.options.length > 1);
  const marks = (p: Property) => {
    const place = places.indexOf(inDefault(ctx.site, p.location));
    return [p.purpose && `is-${p.purpose}`, p.type && `is-${p.type}`, place >= 0 && place < MAX_PLACES && `is-at${place}`].filter(Boolean).join(" ");
  };
  return { groups, marks };
}

const PURPOSE_VALUES = PROPERTY_PURPOSES.filter((v) => v !== "");
const TYPE_VALUES = PROPERTY_TYPES.filter((v) => v !== "");

function Listing({ ctx }: { ctx: RenderContext }) {
  const { groups, marks } = filters(ctx);
  return (
    <>
      <Finder ctx={ctx} groups={groups} />
      <Shelf ctx={ctx} counted={groups.length > 0}>
        {ctx.site.content.properties.map((p) => (
          <Card key={p.id} ctx={ctx} property={p} className={marks(p)} />
        ))}
      </Shelf>
    </>
  );
}

function listingUrl(ctx: RenderContext): string {
  const page = ctx.site.pages.find((p) => p.sections.some((s) => s.type === "properties" && s.variant === "list"));
  return ctx.pageUrl(page?.id ?? "home");
}

function Detail({ ctx, property }: { ctx: RenderContext; property: Property }) {
  const rows: [UiKey, string][] = [
    ["propType", property.type ? ctx.ui(TYPE_LABELS[property.type]) : ""],
    ["propLocation", ctx.t(property.location)],
    ["propConfiguration", ctx.t(property.configuration)],
    ["propSize", ctx.t(property.size)],
    ["propRegistration", property.registration],
  ];
  const description = ctx.t(property.description) || ctx.t(property.summary);
  const features = ctx.t(property.features);
  const story = !!(ctx.asset(property.image) || description || features);
  return (
    <article className="section properties properties-detail">
      <div className="wrap">
        <p>
          <a href={listingUrl(ctx)}>← {ctx.ui("propBack")}</a>
        </p>
        <Tags ctx={ctx} property={property} />
        <h1>{ctx.t(property.name)}</h1>
        <div className={story ? "about" : "about solo"}>
          {story ? (
            <div>
              {property.image ? <Picture ctx={ctx} image={property.image} sizes="(min-width: 900px) 60vw, 100vw" eager /> : null}
              {description ? <p className="lead">{description}</p> : null}
              {features ? (
                <>
                  <h2 className="sub">{ctx.ui("propFeatures")}</h2>
                  <Included text={features} />
                </>
              ) : null}
            </div>
          ) : null}
          <div className="facts">
            {ctx.t(property.price) ? <p className="price">{ctx.t(property.price)}</p> : null}
            <Facts ctx={ctx} rows={rows} />
            <p className="muted small">{ctx.ui("propNote")}</p>
          </div>
        </div>
        {isGone(property) ? (
          <p className="lead">{ctx.ui("propGone")}</p>
        ) : (
          <div className="visitbox ask">
            <h2>{ctx.ui("visitTitle")}</h2>
            <p>{ctx.ui("visitNote")}</p>
            <div className="box narrow">
              <Ask ctx={ctx} about={property} />
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

const details = (site: SiteConfig): DetailPage[] =>
  site.content.properties.map((property) => ({
    slug: propertySlug(property),
    image: property.image,
    title: (ctx) => [ctx.t(property.name), ctx.t(property.location)].filter(Boolean).join(", "),
    description: (ctx) => ctx.t(property.summary) || ctx.t(property.description) || [facts(ctx, property), ctx.t(property.price)].filter(Boolean).join(" · "),
    render: (ctx) => <Detail ctx={ctx} property={property} />,
  }));

const css = `${requestCss(".visitbox")}
${listingCss(".properties", [...PURPOSE_VALUES, ...TYPE_VALUES, ...Array.from({ length: MAX_PLACES }, (_, i) => `at${i}`)])}
${detailCss(".properties-detail")}
.properties .listings{grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))}
.properties .card>img,.properties .card>.tile{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--radius);margin-bottom:.35rem}
.properties .card>.tile{display:grid;place-items:center;padding:1rem;text-align:center;background:var(--surface);border:1px solid var(--border);font-family:var(--font-heading);font-size:1.35rem;color:var(--link)}
.properties-detail .about img{width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:var(--radius);margin-bottom:1.5rem}
`;

export const section: SectionDef = {
  type: "properties",
  version: "1.0.0",
  description: "Properties or projects with a page for each, a list that can be narrowed, and the site visit request.",
  variants: ["list", "featured", "visit"],
  css,
  details,
  render(ctx, s) {
    if (s.variant === "visit") {
      const { hours } = ctx.site.business;
      return (
        <section className={sectionClass("properties", s, "visitbox")}>
          <div className="wrap">
            <Head ctx={ctx} section={s} />
            <div className="cols">
              <div className="notes">
                <p>{ctx.ui("visitNote")}</p>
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
    const all = ctx.site.content.properties;
    // The front page shows what can still be had.
    const featured = [...all].sort((a, b) => Number(isGone(a)) - Number(isGone(b))).slice(0, s.props.limit ?? 3);
    return (
      <section className={sectionClass("properties", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          {all.length === 0 ? (
            <p>
              <Placeholder ctx={ctx} k="addProperties" />
            </p>
          ) : s.variant === "featured" ? (
            <ul className="grid listings">
              {featured.map((p) => (
                <Card key={p.id} ctx={ctx} property={p} />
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
