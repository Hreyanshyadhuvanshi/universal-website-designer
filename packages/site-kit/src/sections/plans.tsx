/** Membership plans or packages, exactly as the business describes them. */
import type { SectionDef } from "../context";
import { Actions, Head, sectionClass } from "../parts";

const css = `
.plans .head{margin-inline:auto;text-align:center}
.plans .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));max-width:70rem;margin-inline:auto;align-items:stretch}
.plans .plan{display:flex;flex-direction:column;gap:.75rem;background:var(--bg);color:var(--text);border:1px solid var(--border);border-top:4px solid var(--primary);border-radius:calc(var(--radius) * 1.4);padding:clamp(1.35rem,2.5vw,2rem);box-shadow:var(--shadow)}
.plans h3{margin:0;font-size:1.3rem}
.plans p{margin:0}
.plans .cost strong{font-family:var(--font-heading);font-size:2rem;line-height:1.2;margin-right:.4rem;overflow-wrap:anywhere}
.plans .plan .muted{color:var(--muted)}
.plans ul{list-style:none;margin:0;padding:0}
.plans li{padding:.45rem 0 .45rem 1.6rem;position:relative;border-top:1px solid var(--border)}
.plans li::before{content:"✓";position:absolute;left:0;color:var(--link);font-weight:700}
.plans .btn{margin-top:auto}
.plans .actions{justify-content:center}
`;

export const section: SectionDef = {
  type: "plans",
  version: "1.0.0",
  description: "Membership plans or packages with price, period and what is included.",
  variants: ["cards"],
  css,
  hasContent: (site) => site.content.plans.length > 0,
  render(ctx, s) {
    const target = ["booking", "appointment", "contact"].map((type) => ctx.site.pages.find((p) => p.sections.some((x) => x.type === type))).find(Boolean);
    return (
      <section className={sectionClass("plans", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="grid">
            {ctx.site.content.plans.map((plan) => {
              const included = ctx.t(plan.features).split("\n").map((l) => l.trim()).filter(Boolean);
              return (
                <article className="plan" key={ctx.t(plan.name)}>
                  <h3>{ctx.t(plan.name)}</h3>
                  {ctx.t(plan.price) ? (
                    <p className="cost">
                      <strong>{ctx.t(plan.price)}</strong>
                      <span className="muted">{ctx.t(plan.period)}</span>
                    </p>
                  ) : null}
                  {ctx.t(plan.summary) ? <p className="muted">{ctx.t(plan.summary)}</p> : null}
                  {included.length ? (
                    <ul>
                      {included.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  ) : null}
                  {target ? (
                    <a className="btn btn-solid" href={ctx.pageUrl(target.id)} aria-label={`${ctx.ui("planAsk")}: ${ctx.t(plan.name)}`}>
                      {ctx.ui("planAsk")}
                    </a>
                  ) : null}
                </article>
              );
            })}
          </div>
          <Actions ctx={ctx} section={s} />
        </div>
      </section>
    );
  },
};
