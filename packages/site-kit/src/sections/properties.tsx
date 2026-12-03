/**
 * Properties or projects: a list that can be narrowed without scripts, a page for each one,
 * and the site visit request. A dynamic website receives the request itself; every other
 * website offers WhatsApp and a call. Everything shown is the business's own wording.
 */
import type { DetailPage, RenderContext, SectionDef } from "../context";
import type { UiKey } from "../i18n";
import { pick } from "../i18n";
import { Actions, DirectContact, Head, Included, Picture, Placeholder, requestCss, sectionClass } from "../parts";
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

const detailUrl = (ctx: RenderContext, p: Property) => ctx.pathUrl(`${ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`}${propertySlug(p)}/`);

function Card({ ctx, property, className }: { ctx: RenderContext; property: Property; className?: string }) {
  return (
    <li className={className ? `prop ${className}` : "prop"}>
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
        <a className="more" href={detailUrl(ctx, property)} aria-label={`${ctx.ui("details")}: ${ctx.t(property.name)}`}>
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
/** One rule for every choice there can be, so that the style sheet never depends on the entries. */
const NARROW = [...PURPOSE_VALUES, ...TYPE_VALUES, ...Array.from({ length: MAX_PLACES }, (_, i) => `at${i}`)]
  .map((key) => `.properties:has(.f-${key}:checked) .prop:not(.is-${key}){display:none}`)
  .join("\n");

function Listing({ ctx }: { ctx: RenderContext }) {
  const { groups, marks } = filters(ctx);
  return (
    <>
      {groups.length ? (
        <form className="finder" aria-label={ctx.ui("propFilter")}>
          {groups.map((group) => (
            <fieldset key={group.id}>
              <legend>{ctx.ui(group.label)}</legend>
              <div className="chips">
                <label>
                  <input type="radio" name={group.id} defaultChecked />
                  <span>{ctx.ui("propAll")}</span>
                </label>
                {group.options.map((option) => (
                  <label key={option.key}>
                    <input type="radio" name={group.id} className={`f-${option.key}`} />
                    <span>{option.text}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <button type="reset" className="clear">
            {ctx.ui("propClear")}
          </button>
        </form>
      ) : null}
      <div className="shelf">
        <ul className="grid listings">
          {ctx.site.content.properties.map((p) => (
            <Card key={p.id} ctx={ctx} property={p} className={marks(p)} />
          ))}
        </ul>
        {/* The number is counted by the style sheet, so it follows the choices above. */}
        {groups.length ? <p className="shown">{ctx.ui("propShown")}</p> : null}
      </div>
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
  return (
    <article className="section properties properties-detail">
      <div className="wrap">
        <p>
          <a href={listingUrl(ctx)}>← {ctx.ui("propBack")}</a>
        </p>
        <Tags ctx={ctx} property={property} />
        <h1>{ctx.t(property.name)}</h1>
        <div className="about">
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
          <div className="facts">
            {ctx.t(property.price) ? <p className="price">{ctx.t(property.price)}</p> : null}
            <dl>
              {rows
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt>{ctx.ui(label)}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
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
.properties .listings{list-style:none;margin:0;padding:0;grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))}
.properties .prop{display:flex;counter-increment:shown}
.properties .prop .card{display:flex;flex-direction:column;gap:.55rem;width:100%}
.properties .card>img,.properties .card>.tile{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--radius);margin-bottom:.35rem}
.properties .card>.tile{display:grid;place-items:center;padding:1rem;text-align:center;background:var(--surface);border:1px solid var(--border);font-family:var(--font-heading);font-size:1.35rem;color:var(--link)}
.properties .card p:empty{display:none}
.properties .price{font-family:var(--font-heading);font-size:1.25rem;font-weight:700}
.properties .more{margin-top:auto;padding-top:.5rem;font-weight:600}
.properties .tags{display:flex;flex-wrap:wrap;gap:.4rem;margin:0}
.properties .tags span{font-size:.8rem;font-weight:700;padding:.15rem .65rem;border:1px solid var(--border);border-radius:99px;background:var(--surface);color:var(--text)}
.properties .tags.gone span{background:var(--text);border-color:var(--text);color:var(--bg)}
.properties .shelf{display:flex;flex-direction:column;counter-reset:shown}
.properties .shown{order:-1;font-weight:600;margin:0 0 1rem}
.properties .shown::after{content:" " counter(shown)}
.properties .finder{display:none;gap:1rem;margin-bottom:2rem}
.properties .finder fieldset{border:0;margin:0;padding:0;min-width:0}
.properties .finder legend{padding:0;margin-bottom:.45rem;font-weight:700;font-size:.95rem}
.properties .chips{display:flex;flex-wrap:wrap;gap:.5rem}
.properties .chips label{position:relative}
.properties .chips input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.properties .chips span{display:flex;align-items:center;min-height:2.75rem;padding:.35rem 1.1rem;border:1px solid var(--muted);border-radius:var(--radius-button);font-size:.95rem;font-weight:600}
.properties .chips input:checked+span{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.properties .chips input:focus-visible+span{outline:3px solid var(--link);outline-offset:3px}
.properties .clear{justify-self:start;min-height:2.75rem;padding:0;border:0;background:none;color:var(--link);font:inherit;font-weight:600;text-decoration:underline;cursor:pointer}
@supports selector(:has(*)){.properties .finder{display:grid}}
${NARROW}
.properties-detail h1{font-size:clamp(2rem,4.5vw,3.25rem);margin:.6rem 0 1.5rem}
.properties-detail .tags{margin-top:1rem}
.properties-detail .about{display:grid;gap:2rem;align-items:start}
.properties-detail .about img{width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:var(--radius);margin-bottom:1.5rem}
.properties-detail .sub{font-size:1.35rem;margin:1.5rem 0 .75rem}
.properties-detail .facts{background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);padding:clamp(1.25rem,3vw,1.75rem)}
.properties-detail .facts .price{font-size:1.75rem}
.properties-detail dl{display:grid;gap:.9rem;margin:0 0 1.25rem}
.properties-detail dt{font-size:.8rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.properties-detail dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.properties-detail .small{font-size:.92rem;margin:0}
.properties-detail .ask{margin-top:3rem;max-width:40rem}
@media(min-width:900px){.properties-detail .about{grid-template-columns:3fr 2fr;gap:3rem}}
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
