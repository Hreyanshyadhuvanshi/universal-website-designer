import type { SectionDef } from "../context";
import { Accent, Actions, sectionClass } from "../parts";

const css = `
.cta h2{margin-top:0}
.cta .actions{justify-content:center}
.cta .box{text-align:center}
.cta .lead{margin-inline:auto;max-width:36rem}
.cta-band{background:var(--primary);color:var(--on-primary)}
.cta-band .lead{color:var(--on-primary)}
.cta-band .btn-solid{background:var(--on-primary);color:var(--primary);border-color:var(--on-primary)}
.cta-band .btn-ghost{color:var(--on-primary);border-color:currentColor}
.cta-band.tone-ink{background:var(--text);color:var(--bg)}
.cta-band.tone-ink .lead{color:var(--bg)}
.cta-band.tone-ink .btn-solid{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.cta-panel .box{padding:clamp(2.25rem,6vw,4.5rem) clamp(1.5rem,5vw,4rem);background:var(--primary);color:var(--on-primary);border-radius:calc(var(--radius) * 2)}
.cta-panel .lead{color:var(--on-primary)}
.cta-panel .btn-solid{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.cta-panel .btn-ghost{color:var(--on-primary);border-color:currentColor}
.cta-card .box{background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--radius) * 2);padding:clamp(2rem,6vw,4.5rem);box-shadow:var(--shadow)}
`;

export const section: SectionDef = {
  type: "cta",
  version: "1.2.0",
  description: "Call-to-action band.",
  variants: ["band", "card", "panel"],
  css,
  render(ctx, s) {
    return (
      <section className={sectionClass("cta", s)}>
        <div className="wrap">
          <div className="box">
            <h2>
              <Accent ctx={ctx} text={ctx.t(s.props.title) || ctx.site.business.name} />
            </h2>
            {s.props.text ? <p className="lead">{ctx.t(s.props.text)}</p> : null}
            <Actions ctx={ctx} section={s} />
          </div>
        </div>
      </section>
    );
  },
};
