import type { SectionDef } from "../context";
import { sectionClass } from "../parts";

const css = `
.pagehead{padding-block:clamp(3rem,7vw,5.5rem)}
.pagehead h1{font-size:clamp(2.1rem,5vw,3.5rem);line-height:1.1;margin:0 0 .75rem;text-wrap:balance}
.pagehead .lead{max-width:40rem;margin-bottom:0}
.pagehead-simple{border-bottom:1px solid var(--border)}
.pagehead-band{background:var(--primary);color:var(--on-primary)}
.pagehead-band .lead,.pagehead-band .eyebrow{color:var(--on-primary)}
.pagehead-center{text-align:center;background:var(--surface)}
.pagehead-center .lead{margin-inline:auto}
`;

export const section: SectionDef = {
  type: "pagehead",
  version: "1.0.0",
  description: "Heading block (h1) for inner pages.",
  variants: ["simple", "band", "center"],
  css,
  render(ctx, s) {
    return (
      <section className={sectionClass("pagehead", s)}>
        <div className="wrap">
          {s.props.eyebrow ? <p className="eyebrow">{ctx.t(s.props.eyebrow)}</p> : null}
          <h1>{ctx.t(s.props.title) || ctx.t(ctx.page?.title)}</h1>
          {s.props.text ? <p className="lead">{ctx.t(s.props.text)}</p> : null}
        </div>
      </section>
    );
  },
};
