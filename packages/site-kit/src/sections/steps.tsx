import type { SectionDef } from "../context";
import { Head, sectionClass } from "../parts";

const css = `
.steps ol{list-style:none;margin:0;padding:0;counter-reset:step;display:grid;gap:1.5rem}
.steps li{counter-increment:step;position:relative}
.steps li::before{content:counter(step,decimal-leading-zero);font-family:var(--font-heading);font-weight:var(--heading-weight);color:var(--link)}
.steps h3{margin:.25rem 0 .4rem;font-size:1.2rem}
.steps p{margin:0}
.steps-numbered li::before{display:block;font-size:2.6rem;line-height:1.2}
.steps-timeline ol{max-width:44rem;gap:0;border-left:2px solid var(--border)}
.steps-timeline li{padding:0 0 2rem 1.75rem}
.steps-timeline li::before{display:block;font-size:1.1rem}
.steps-timeline li::after{content:"";position:absolute;left:-7px;top:.45rem;width:12px;height:12px;border-radius:50%;background:var(--primary)}
.steps-cards .head{margin-inline:auto;text-align:center}
.steps-cards ol{grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.steps-cards li{padding:1.6rem;background:var(--bg);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);box-shadow:var(--shadow)}
.steps-cards li::before{display:grid;place-items:center;width:3rem;height:3rem;margin-bottom:.9rem;border-radius:50%;background:var(--surface);font-size:1.1rem}
@media(min-width:800px){.steps-numbered ol{grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));gap:2.5rem}}
`;

export const section: SectionDef = {
  type: "steps",
  version: "1.1.0",
  description: "How to get started, as numbered steps.",
  variants: ["numbered", "timeline", "cards"],
  css,
  hasContent: (_site, s) => (s.props.items?.length ?? 0) > 0,
  render(ctx, s) {
    return (
      <section className={sectionClass("steps", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <ol>
            {(s.props.items ?? []).map((item) => (
              <li key={ctx.t(item.title)}>
                <h3>{ctx.t(item.title)}</h3>
                <p className="muted">{ctx.t(item.text)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  },
};
