/** The services as a price list, grouped the way the business groups them. Missing prices stay blank. */
import type { SectionDef } from "../context";
import { Actions, Head, Placeholder, sectionClass } from "../parts";
import type { SiteConfig } from "../schema";

const css = `
.ratelist .groups{display:grid;gap:2.5rem}
.ratelist h3.group{margin:0 0 .5rem;font-size:clamp(1.25rem,2.4vw,1.7rem)}
.ratelist ul{list-style:none;margin:0;padding:0}
.ratelist li{display:grid;grid-template-columns:1fr auto;gap:.2rem 1.5rem;align-items:baseline;padding:1rem 0;border-bottom:1px solid var(--border)}
.ratelist .name{font-weight:700;overflow-wrap:anywhere}
.ratelist .name a{color:var(--text)}
.ratelist .price{grid-column:2;grid-row:1;font-weight:700;font-family:var(--font-heading);font-size:1.15rem;text-align:right}
.ratelist .about{grid-column:1/-1;margin:0;font-size:.95rem}
.ratelist .time{display:inline-block;margin-right:.75rem;font-weight:600;color:var(--link)}
.ratelist-table .groups{max-width:52rem;margin-inline:auto}
.ratelist-cards .group-box{background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);padding:clamp(1.25rem,3vw,2rem)}
.ratelist-cards li:last-child{border-bottom:0}
@media(min-width:900px){.ratelist-cards .groups{grid-template-columns:repeat(auto-fit,minmax(24rem,1fr));align-items:start}}
`;

type Service = SiteConfig["content"]["services"][number];

/** Groups in the order in which they first appear. */
function grouped(services: Service[], label: (s: Service) => string) {
  const groups = new Map<string, Service[]>();
  for (const service of services) {
    const key = label(service);
    groups.set(key, [...(groups.get(key) ?? []), service]);
  }
  return [...groups];
}

export const section: SectionDef = {
  type: "ratelist",
  version: "1.0.0",
  description: "Price list of the services with duration, grouped by the business's own headings.",
  variants: ["table", "cards"],
  css,
  render(ctx, s) {
    const services = ctx.site.content.services;
    const detail = ctx.site.features.serviceDetailPages;
    const href = (id: string) => ctx.pathUrl(`${ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`}service/${id}/`);
    return (
      <section className={sectionClass("ratelist", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          {services.length === 0 ? (
            <p>
              <Placeholder ctx={ctx} k="addServices" />
            </p>
          ) : (
            <div className="groups">
              {grouped(services, (item) => ctx.t(item.category)).map(([group, items]) => (
                <div className="group-box" key={group}>
                  {group ? <h3 className="group">{group}</h3> : null}
                  <ul>
                    {items.map((item) => (
                      <li key={item.id}>
                        <span className="name">{detail ? <a href={href(item.id)}>{ctx.t(item.name)}</a> : ctx.t(item.name)}</span>
                        <span className="price">{ctx.t(item.price)}</span>
                        {ctx.t(item.duration) || ctx.t(item.summary) ? (
                          <p className="about">
                            {ctx.t(item.duration) ? <span className="time">{ctx.t(item.duration)}</span> : null}
                            <span className="muted">{ctx.t(item.summary)}</span>
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          <Actions ctx={ctx} section={s} />
        </div>
      </section>
    );
  },
};
