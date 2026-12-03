import type { RenderContext, SectionDef } from "../context";
import { Actions, Head, Placeholder, sectionClass } from "../parts";
import { DIETS } from "../schema";

const css = `
.menu .groups{display:grid;gap:2.5rem 3.5rem}
.menu h3{font-size:1.5rem;margin:0 0 .5rem;padding-bottom:.6rem;border-bottom:2px solid var(--primary)}
.menu ul{list-style:none;margin:0;padding:0}
.menu li{padding:.85rem 0;border-bottom:1px dashed var(--border)}
.menu .line{display:flex;justify-content:space-between;align-items:baseline;gap:1rem;font-weight:600}
.menu .line>span:last-child{white-space:nowrap}
.menu li p{margin:.2rem 0 0;font-size:.95rem}
.menu .diet{display:inline-grid;place-items:center;width:1.05em;height:1.05em;margin-right:.5em;vertical-align:middle;position:relative;top:-.1em;background:#fff;border:2px solid currentcolor;border-radius:3px;flex:none}
.menu .diet::before{content:"";width:.45em;height:.45em;background:currentcolor;border-radius:50%}
.menu .diet-veg{color:#146c2e}
.menu .diet-nonveg{color:#8f1d14}
.menu .diet-nonveg::before{width:.55em;height:.5em;border-radius:0;clip-path:polygon(50% 0,100% 100%,0 100%)}
.menu .diet-egg{color:#8a5a00}
.menu .diet-egg::before{border-radius:0;transform:rotate(45deg);width:.4em;height:.4em}
.menu .legend{display:flex;flex-wrap:wrap;gap:.5rem 1.5rem;margin:0 0 1.75rem;font-size:.95rem}
.menu-cards .group{background:var(--surface);padding:clamp(1.25rem,3vw,2rem);border-radius:calc(var(--radius) * 1.4);box-shadow:var(--shadow)}
.menu-cards .groups{gap:1.25rem}
@media(min-width:860px){.menu .groups{grid-template-columns:1fr 1fr}}
`;

const DIET_LABELS = { veg: "dietVeg", nonveg: "dietNonveg", egg: "dietEgg" } as const;
type Diet = keyof typeof DIET_LABELS;

/** The shape differs as well as the colour, and the meaning is also written out. */
const Mark = ({ ctx, diet, named }: { ctx: RenderContext; diet: Diet; named?: boolean }) => (
  <>
    <span className={`diet diet-${diet}`} aria-hidden="true" />
    <span className={named ? undefined : "sr-only"}>{ctx.ui(DIET_LABELS[diet])}</span>
  </>
);

export const section: SectionDef = {
  type: "menu",
  version: "1.1.0",
  description: "Menu or price list grouped by category.",
  variants: ["columns", "cards"],
  css,
  render(ctx, s) {
    const all = ctx.site.content.menu;
    const groups = s.props.limit ? all.slice(0, s.props.limit) : all;
    const used = DIETS.filter((diet): diet is Diet => !!diet && groups.some((g) => g.items.some((i) => i.diet === diet)));
    return (
      <section className={sectionClass("menu", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          {used.length ? (
            <p className="legend">
              {used.map((diet) => (
                <span key={diet}>
                  <Mark ctx={ctx} diet={diet} named />
                </span>
              ))}
            </p>
          ) : null}
          {groups.length === 0 ? (
            <p>
              <Placeholder ctx={ctx} k="addMenu" />
            </p>
          ) : (
            <div className="groups">
              {groups.map((group, at) => (
                <div className="group" key={at}>
                  <h3>{ctx.t(group.category)}</h3>
                  <ul>
                    {group.items.map((item, row) => (
                      <li key={row}>
                        <div className="line">
                          <span>
                            {item.diet ? <Mark ctx={ctx} diet={item.diet} /> : null}
                            {ctx.t(item.name)}
                          </span>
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
