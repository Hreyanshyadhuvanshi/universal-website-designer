import type { SectionDef } from "../context";
import { Actions, Art, Picture, Placeholder, sectionClass } from "../parts";

const css = `
.hero{position:relative;overflow:hidden}
.hero h1{font-size:clamp(2.35rem,5.6vw,4.4rem);line-height:1.08;margin:0 0 1.25rem;text-wrap:balance}
.hero .lead{font-size:clamp(1.05rem,1.7vw,1.28rem);max-width:36rem}
.hero-media{position:relative;min-height:18rem}
.hero-media img{width:100%;height:100%;object-fit:cover;border-radius:calc(var(--radius) * 1.6);aspect-ratio:4/5;max-height:36rem}
.hero-media .art{aspect-ratio:4/4.2;border-radius:calc(var(--radius) * 1.6)}
.hero-split .wrap{display:grid;gap:3rem;align-items:center}
.hero-centered{text-align:center}
.hero-centered .lead{margin-inline:auto}
.hero-centered .actions{justify-content:center}
.hero-centered .hero-media{margin-top:3.5rem}
.hero-centered .hero-media img,.hero-centered .hero-media .art{aspect-ratio:21/9;min-height:14rem;width:100%}
.hero-cover{min-height:min(44rem,84vh);display:flex;align-items:flex-end;color:#fff;background:#14161a;padding-block:clamp(7rem,16vw,11rem) clamp(3rem,7vw,5.5rem)}
.hero-cover .hero-bg{position:absolute;inset:0}
.hero-cover .hero-bg img,.hero-cover .hero-bg .art{width:100%;height:100%;object-fit:cover;border-radius:0}
.hero-cover .hero-bg::after{content:"";position:absolute;inset:0;background:linear-gradient(to top,rgb(8 9 12 / .9),rgb(8 9 12 / .55) 55%,rgb(8 9 12 / .35))}
.hero-cover .wrap{position:relative;z-index:1}
.hero-cover .btn-solid{background:#fff;border-color:#fff;color:#111}
.hero-cover h1{max-width:15ch}
.hero-cover .lead,.hero-cover .eyebrow{color:#fff}
.hero-cover .btn-ghost{color:#fff;border-color:rgb(255 255 255 / .6)}
.hero-editorial .hero-top{border-block:1px solid var(--border);padding-block:clamp(2rem,6vw,4.5rem)}
.hero-editorial h1{font-size:clamp(2.7rem,8.4vw,6.75rem);line-height:1;max-width:14ch}
.hero-editorial .hero-bottom{display:grid;gap:1.5rem;margin-top:2rem}
.hero-editorial .hero-bottom .actions{margin:0}
.hero-editorial .hero-media{margin-top:2.5rem}
.hero-editorial .hero-media img,.hero-editorial .hero-media .art{aspect-ratio:16/7;width:100%;min-height:14rem}
.hero-panel .wrap{display:grid;gap:0}
.hero-panel .hero-box{background:var(--primary);color:var(--on-primary);padding:clamp(1.75rem,5vw,4rem);border-radius:calc(var(--radius) * 2)}
.hero-panel .hero-box .lead,.hero-panel .hero-box .eyebrow{color:var(--on-primary)}
.hero-panel .hero-box .btn-solid{background:var(--on-primary);color:var(--primary);border-color:var(--on-primary)}
.hero-panel .hero-box .btn-ghost{color:var(--on-primary);border-color:currentColor}
.hero-panel .hero-media{margin-top:1.25rem}
.hero-panel .hero-media img,.hero-panel .hero-media .art{height:100%;width:100%;aspect-ratio:auto;min-height:16rem;max-height:none;border-radius:calc(var(--radius) * 2)}
@media(min-width:900px){
.hero-split .wrap{grid-template-columns:1.15fr .85fr}
.hero-editorial .hero-bottom{grid-template-columns:1.4fr 1fr;align-items:end}
.hero-editorial .hero-bottom .actions{justify-content:flex-end}
.hero-panel .wrap{grid-template-columns:1.3fr .7fr;gap:1.25rem;align-items:stretch}
.hero-panel .hero-media{margin:0}
}
`;

export const section: SectionDef = {
  type: "hero",
  version: "1.0.0",
  description: "Opening banner with the page heading (h1) and call-to-action buttons.",
  variants: ["split", "centered", "cover", "editorial", "panel"],
  css,
  render(ctx, s) {
    const { site } = ctx;
    const title = ctx.t(s.props.title) || ctx.t(site.business.tagline) || site.business.name;
    const text = ctx.t(s.props.text) || ctx.t(site.business.description);
    const eyebrow = ctx.t(s.props.eyebrow) || [site.business.name, site.business.city].filter(Boolean).join(" · ");
    const heading = (
      <>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
      </>
    );
    const lead = <p className="lead">{text || <Placeholder ctx={ctx} k="addDescription" />}</p>;
    const media = s.props.image ? <Picture ctx={ctx} image={s.props.image} eager sizes="100vw" /> : <Art ctx={ctx} />;

    if (s.variant === "cover") {
      return (
        <section className={sectionClass("hero", s)}>
          <div className="hero-bg">{media}</div>
          <div className="wrap">
            {heading}
            {lead}
            <Actions ctx={ctx} section={s} />
          </div>
        </section>
      );
    }
    if (s.variant === "editorial") {
      return (
        <section className={sectionClass("hero", s)}>
          <div className="wrap">
            <div className="hero-top">{heading}</div>
            <div className="hero-bottom">
              {lead}
              <Actions ctx={ctx} section={s} />
            </div>
            <div className="hero-media">{media}</div>
          </div>
        </section>
      );
    }
    const copy = (
      <div className={s.variant === "panel" ? "hero-box" : "hero-copy"}>
        {heading}
        {lead}
        <Actions ctx={ctx} section={s} />
      </div>
    );
    return (
      <section className={sectionClass("hero", s)}>
        <div className="wrap">
          {copy}
          <div className="hero-media">{media}</div>
        </div>
      </section>
    );
  },
};
