import type { SectionDef } from "../context";
import { Actions, Head, Placeholder, sectionClass } from "../parts";

const css = `
.menu .groups{display:grid;gap:2.5rem 3.5rem}
.menu h3{font-size:1.5rem;margin:0 0 .5rem;padding-bottom:.6rem;border-bottom:2px solid var(--primary)}
.menu ul{list-style:none;margin:0;padding:0}
.menu li{padding:.85rem 0;border-bottom:1px dashed var(--border)}
.menu .line{display:flex;justify-content:space-between;align-items:baseline;gap:1rem;font-weight:600}
.menu .line span:last-child{white-space:nowrap}
.menu li p{margin:.2rem 0 0;font-size:.95rem}
.menu-cards .group{background:var(--surface);padding:clamp(1.25rem,3vw,2rem);border-radius:calc(var(--radius) * 1.4);box-shadow:var(--shadow)}
.menu-cards .groups{gap:1.25rem}
@media(min-width:860px){.menu .groups{grid-template-columns:1fr 1fr}}
`;

export const section: SectionDef = {
  type: "menu",
  version: "1.0.0",
  description: "Menu or price list grouped by category.",
  variants: ["columns", "cards"],
  css,
  render(ctx, s) {
    const all = ctx.site.content.menu;
    const groups = s.props.limit ? all.slice(0, s.props.limit) : all;
    return (
      <section className={sectionClass("menu", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          {groups.length === 0 ? (
            <p>
              <Placeholder ctx={ctx} k="addMenu" />
            </p>
          ) : (
            <div className="groups">
              {groups.map((group) => (
                <div className="group" key={ctx.t(group.category)}>
                  <h3>{ctx.t(group.category)}</h3>
                  <ul>
                    {group.items.map((item) => (
                      <li key={ctx.t(item.name)}>
                        <div className="line">
                          <span>{ctx.t(item.name)}</span>
                          <span>{ctx.t(item.price)}</span>
                        </div>
                        {item.description ? <p className="muted">{ctx.t(item.description)}</p> : null}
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
