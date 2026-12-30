import type { SectionDef } from "../context";
import { Accent, Actions, Art, Picture, Placeholder, sectionClass } from "../parts";

/** Colours the closing words of a longer headline. */
function accented(title: string) {
  const words = title.trim().split(/\s+/);
  if (words.length < 4) return title;
  return (
    <>
      {words.slice(0, -2).join(" ")} <em>{words.slice(-2).join(" ")}</em>
    </>
  );
}

/** Colours the second word of a headline. */
function spotted(title: string) {
  const words = title.trim().split(/\s+/);
  if (words.length < 3) return title;
  return (
    <>
      {words[0]} <em>{words[1]}</em> {words.slice(2).join(" ")}
    </>
  );
}

/** Poster headlines are sized by their longest word so that it never overflows. */
function posterSize(title: string): string {
  const longest = Math.max(...title.split(/\s+/).map((w) => Array.from(w).length));
  if (longest > 11 || title.length > 34) return "len-l";
  return longest > 7 || title.length > 18 ? "len-m" : "len-s";
}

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
.hero-editorial .hero-media{margin-top:2.5rem;min-height:0}
.hero-editorial .hero-media img,.hero-editorial .hero-media .art{aspect-ratio:16/7;width:100%;min-height:14rem}
.hero-panel .wrap{display:grid;gap:0}
.hero-panel .hero-box{background:var(--primary);color:var(--on-primary);padding:clamp(1.75rem,5vw,4rem);border-radius:calc(var(--radius) * 2)}
.hero-panel .hero-box .lead,.hero-panel .hero-box .eyebrow{color:var(--on-primary)}
.hero-panel .hero-box .btn-solid{background:var(--on-primary);color:var(--primary);border-color:var(--on-primary)}
.hero-panel .hero-box .btn-ghost{color:var(--on-primary);border-color:currentColor}
.hero-panel .hero-media{margin-top:1.25rem}
.hero-panel .hero-media img,.hero-panel .hero-media .art{height:100%;width:100%;aspect-ratio:auto;min-height:16rem;max-height:none;border-radius:calc(var(--radius) * 2)}
.hero-feature .wrap{display:grid;gap:3rem;align-items:center}
.hero-feature .eyebrow{display:inline-block;background:var(--surface);border:1px solid var(--border);border-radius:999px;padding:.4rem 1rem;margin-bottom:1.25rem}
.hero-feature h1{font-size:clamp(2.4rem,5vw,4rem)}
.hero-feature h1 em{font-style:normal;color:var(--link)}
.hero-feature .hero-media img,.hero-feature .hero-media .art{aspect-ratio:5/4;width:100%;max-height:34rem;box-shadow:var(--shadow)}
.hero-card{position:absolute;left:-.5rem;bottom:-1.25rem;display:grid;max-width:17rem;margin:0;padding:.8rem 1.15rem;line-height:1.4;background:var(--bg);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow)}
.hero-card span{color:var(--link);font-weight:700}
.hero-overlap{padding-top:clamp(1rem,2.5vw,2rem)}
.hero-overlap .wrap{display:grid}
.hero-overlap .hero-media img,.hero-overlap .hero-media .art{width:100%;height:100%;aspect-ratio:4/3;max-height:none;border-radius:var(--radius)}
.hero-overlap .hero-note{position:relative;z-index:1;margin:-3rem .75rem 0;padding:clamp(1.5rem,3.5vw,3rem);background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow)}
.hero-overlap h1{font-size:clamp(2.2rem,4.4vw,3.7rem)}
.hero-collage{padding-block:clamp(3.5rem,8vw,7rem)}
.hero-collage .wrap{display:grid;gap:3rem;align-items:center}
.hero-collage h1{font-size:clamp(2.3rem,4.8vw,4rem)}
.hero-collage .eyebrow{color:var(--accent)!important}
.hero-collage .shots{display:grid;grid-template-columns:1fr 1fr;gap:1rem;align-items:start}
.hero-collage .shots img{width:100%;aspect-ratio:3/2;object-fit:cover;object-position:top left;border-radius:var(--radius);border:1px solid rgb(255 255 255 / .16);box-shadow:0 30px 60px -30px rgb(0 0 0 / .7)}
.hero-collage .shots>*:first-child{grid-column:1/-1}
@media(min-width:960px){.hero-collage .wrap{grid-template-columns:1fr 1.05fr;gap:4rem}}
@media(prefers-reduced-motion:no-preference){.hero-collage .shots img{animation:rise .7s ease both}.hero-collage .shots img:nth-child(2){animation-delay:.12s}.hero-collage .shots img:nth-child(3){animation-delay:.24s}@keyframes rise{from{opacity:0;transform:translateY(1.25rem)}}}
.hero-poster{text-align:center;padding-block:clamp(2.25rem,5vw,3.5rem) clamp(2.5rem,6vw,4.5rem)}
.hero-poster h1{margin:0;color:var(--link);line-height:.98;font-size:clamp(4rem,22vw,12rem)}
.hero-poster h1.len-m{font-size:clamp(3rem,15vw,9.5rem)}
.hero-poster h1.len-l{font-size:clamp(2.4rem,10vw,7rem)}
:lang(hi) .hero-poster h1{line-height:1.18}
.poster-stage{position:relative}
.poster-product{position:relative;z-index:1;width:min(74%,30rem);margin:-5% auto 0}
.poster-product img,.poster-product .art{width:100%}
.poster-product.is-photo{margin-top:1.75rem}
.poster-product.is-photo img,.poster-product.is-photo .art{aspect-ratio:1;object-fit:cover;border-radius:50%;border:.6rem solid var(--surface);box-shadow:var(--shadow)}
.poster-product.is-cutout img{filter:drop-shadow(0 28px 22px rgb(60 22 6 / .35))}
.sticker{position:absolute;z-index:2;max-width:12rem;padding:.55rem 1.2rem;border-radius:999px;font-weight:700;line-height:1.25;font-size:clamp(.8rem,1.6vw,1.05rem);box-shadow:var(--shadow)}
.sticker-1{left:2%;bottom:46%;background:var(--accent);color:var(--on-accent);transform:rotate(-10deg)}
.sticker-2{right:2%;bottom:14%;background:var(--text);color:var(--bg);transform:rotate(9deg)}
.poster-foot{max-width:38rem;margin:2rem auto 0}
.poster-foot .actions{justify-content:center}
.poster-foot .lead{margin:0}
.hero-spotlight{background:var(--primary);color:var(--on-primary);text-align:center;padding-block:clamp(2.5rem,5vw,4rem) 0}
.hero-spotlight h1{max-width:17ch;margin:0 auto;font-size:clamp(2.5rem,6vw,4.75rem)}
.hero-spotlight h1 em{font-style:normal;color:var(--accent-on-primary)}
.hero-spotlight .eyebrow,.hero-spotlight .lead{color:var(--on-primary)}
.hero-spotlight::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:44px;background:radial-gradient(70px 40px at 50% 100%,var(--bg) 97%,transparent 100%) 0 100%/118px 44px repeat-x,radial-gradient(46px 22px at 50% 100%,var(--bg) 97%,transparent 100%) 63px 100%/173px 44px repeat-x,linear-gradient(var(--bg),var(--bg)) 0 100%/100% 9px no-repeat}
.spot-stage{display:grid;gap:1.75rem;align-items:center;padding-bottom:4.5rem}
.spot-product{width:min(100%,28rem);margin:1rem auto 0}
.spot-product img,.spot-product .art{width:100%}
.spot-product.is-photo img,.spot-product.is-photo .art{aspect-ratio:1;object-fit:cover;border-radius:50%;border:.5rem solid var(--accent)}
.spot-product.is-cutout img{filter:drop-shadow(0 30px 24px rgb(0 0 0 / .45))}
.spot-side{display:grid;gap:1.25rem;justify-items:center}
.spot-side p{margin:0}
.spot-side a:not(.btn){color:var(--on-primary)}
.spot-label{display:block;font-size:.78rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--accent-on-primary)}
.spot-side .actions{justify-content:center;margin:0}
.hero-spotlight .btn-solid{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.hero-spotlight .btn-ghost{color:var(--on-primary);border-color:currentColor}
.hero-statement{background:linear-gradient(180deg,var(--primary),color-mix(in srgb,var(--primary) 72%,#000));color:var(--on-primary);padding-top:clamp(1.5rem,4vw,3rem)}
.hero-statement .eyebrow,.hero-statement .lead{color:var(--on-primary)}
.hero-statement h1,.hero-framed h1,.hero-bloom h1{font-size:clamp(2.5rem,5.4vw,4.5rem);line-height:1.1}
:lang(hi) .hero-statement h1,:lang(hi) .hero-framed h1,:lang(hi) .hero-bloom h1{line-height:1.35}
.hero-statement em.accent{color:var(--accent-on-primary)}
.hero-statement .btn-solid{background:var(--on-primary);border-color:var(--on-primary);color:var(--primary)}
.hero-statement .btn-ghost,.hero-bloom .btn-ghost{color:var(--on-primary);border-color:currentColor}
.statement-stage{display:grid;gap:2.5rem;align-items:end;padding-bottom:2.5rem}
.statement-media{position:relative;align-self:end}
.statement-media img,.statement-media .art{width:100%;aspect-ratio:4/4.3;object-fit:cover;border-radius:calc(var(--radius) * 2)}
.statement-media.is-cutout img{object-fit:contain;object-position:bottom;border-radius:0}
.float-card{position:relative;margin:-2.5rem .75rem 0;padding:1rem 1.15rem;background:var(--bg);color:var(--text);border-radius:calc(var(--radius) * 1.3);box-shadow:var(--shadow)}
.float-card ul,.pill-row{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:.5rem}
.float-card li{padding:.3rem .85rem;border:1px solid var(--border);border-radius:999px;font-size:.88rem;font-weight:600}
.index-strip{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,8.75rem),1fr));border-top:1px solid color-mix(in srgb,var(--on-primary) 28%,transparent)}
.index-strip li{padding:1.1rem 1rem 1.2rem 0;font-weight:700;line-height:1.35}
.index-strip span{display:block;margin-bottom:.35rem;font-size:.8rem;letter-spacing:.14em;color:var(--accent-on-primary)}
.index-strip a{color:var(--on-primary);text-decoration:none}
.index-strip a:hover{text-decoration:underline}
.hero-framed{padding-block:clamp(2.5rem,6vw,4.5rem)}
.hero-framed .wrap{display:grid;gap:3rem;align-items:center}
.hero-framed .eyebrow{display:inline-block;padding:.4rem 1rem;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface);margin-bottom:1.25rem}
.framed-media{position:relative;padding:.75rem;background:var(--surface);border:1px solid var(--border);border-radius:999px 999px calc(var(--radius) * 2) calc(var(--radius) * 2);max-width:30rem;width:100%;margin-inline:auto}
.framed-media>img,.framed-media>.art{width:100%;aspect-ratio:4/4.6;object-fit:cover;border-radius:999px 999px calc(var(--radius) * 1.4) calc(var(--radius) * 1.4)}
.framed-media.is-cutout>img{object-fit:contain;object-position:bottom}
.chip{position:absolute;max-width:15rem;margin:0;padding:.55rem 1rem;background:var(--bg);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow);font-weight:700;font-size:.9rem;line-height:1.35}
.chip::before{content:"";display:inline-block;width:.6rem;height:.6rem;margin-right:.5rem;border-radius:50%;background:var(--primary)}
.chip-1{left:-.5rem;bottom:27%}
.chip-2{right:-.5rem;bottom:9%}
.hero-bloom{padding-top:1rem}
.bloom-panel{position:relative;overflow:hidden;color:var(--on-primary);background:radial-gradient(60% 80% at 78% 20%,color-mix(in srgb,var(--primary) 78%,var(--accent)),transparent 70%),linear-gradient(135deg,var(--primary),color-mix(in srgb,var(--primary) 70%,#000));border-radius:calc(var(--radius) * 1.8);padding:clamp(1.5rem,4.5vw,3.5rem) clamp(1.25rem,4.5vw,3.5rem) 0}
.hero-bloom .eyebrow,.hero-bloom .lead{color:var(--on-primary)}
.hero-bloom em.accent{color:inherit}
.hero-bloom .btn-solid{background:var(--on-primary);border-color:var(--on-primary);color:var(--primary)}
.bloom-stage{display:grid;gap:2rem;align-items:end}
.bloom-copy{align-self:center}
.bloom-media{align-self:end;justify-self:center;width:min(100%,27rem)}
.bloom-media img,.bloom-media .art{width:100%;aspect-ratio:4/4.5;object-fit:cover;border-radius:999px 999px 0 0}
.bloom-media.is-cutout img{object-fit:contain;object-position:bottom;border-radius:0}
.bloom-inset{display:flex;gap:.85rem;align-items:center;max-width:20rem;margin:2rem 0 0;padding:.6rem;background:var(--bg);color:var(--text);border-radius:var(--radius);font-weight:600;font-size:.9rem;line-height:1.4}
.bloom-inset img{width:6rem;height:4.5rem;flex:none;object-fit:cover;border-radius:calc(var(--radius) * .7)}
.pill-row{justify-content:center;padding-block:1.4rem 0}
.pill-row li{padding:.55rem 1.2rem;background:var(--surface);border:1px solid var(--border);border-radius:999px;font-weight:600;font-size:.94rem}
@media(min-width:900px){
.statement-stage{grid-template-columns:1.2fr .8fr;gap:3.5rem}
.statement-copy{align-self:center}
.float-card{position:absolute;left:-3.25rem;bottom:1rem;max-width:15rem;margin:0}
.statement-media.is-cutout{padding-left:7rem}
.hero-framed .wrap{grid-template-columns:1.1fr .9fr;gap:4rem}
.chip-1{left:-2rem}
.chip-2{right:-1.5rem}
.bloom-stage{grid-template-columns:1.15fr .85fr}
.bloom-copy{padding-bottom:3.5rem}
}
@media(min-width:960px){
.spot-stage{grid-template-columns:1fr minmax(0,27rem) 1fr;gap:2rem}
.spot-product{order:0;margin:0}
.spot-side{justify-items:start;text-align:left}
.spot-side .actions{justify-content:flex-start}
}
@media(max-width:959px){.spot-product{order:-2}.spot-side:last-child{order:-1}}
@media(min-width:900px){
.hero-feature .wrap{grid-template-columns:.95fr 1.05fr;gap:4rem}
.hero-overlap .wrap{grid-template-columns:repeat(12,1fr);align-items:end}
.hero-overlap .hero-media{grid-column:1/9;grid-row:1;height:39rem;margin-bottom:3.5rem}
.hero-overlap .hero-note{grid-column:7/13;grid-row:1;margin:0}
.sticker-1{left:12%}
.sticker-2{right:12%}
.hero-split .wrap{grid-template-columns:1.15fr .85fr}
.hero-editorial .hero-bottom{grid-template-columns:1.4fr 1fr;align-items:end}
.hero-panel .wrap{grid-template-columns:1.3fr .7fr;gap:1.25rem;align-items:stretch}
.hero-panel .hero-media{margin:0}
}
.hero-charge{position:relative;clip-path:polygon(0 0,100% 0,100% calc(100% - 2.5vw),0 100%);padding-bottom:2.5vw}
.hero-charge h1{font-size:clamp(3rem,8vw,6.5rem);line-height:.98;letter-spacing:-.01em}
:lang(hi) .hero-charge h1{line-height:1.35}
@media(max-width:600px){.hero-charge .float-card{margin-top:.75rem}}
`;

export const section: SectionDef = {
  type: "hero",
  version: "1.4.0",
  description: "Opening banner with the page heading (h1) and call-to-action buttons.",
  variants: ["collage", "split", "centered", "cover", "editorial", "panel", "feature", "overlap", "poster", "spotlight", "statement", "framed", "bloom", "charge"],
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
    if (s.variant === "collage") {
      const shots = site.content.works.filter((w) => w.image).slice(0, 3);
      const kinds = [...new Set(site.content.works.filter((w) => w.url).map((w) => ctx.t(w.category)))];
      return (
        <section className={sectionClass("hero", s)}>
          <div className="wrap">
            <div>
              <p className="eyebrow">{eyebrow}</p>
              <h1>
                <Accent ctx={ctx} text={title} />
              </h1>
              {lead}
              <Actions ctx={ctx} section={s} />
            </div>
            <div className="shots">
              {shots.length
                ? shots.map((w) => (
                    <span className="frame" key={w.id}>
                      <Picture ctx={ctx} image={w.image} eager sizes="(min-width: 960px) 40vw, 100vw" />
                    </span>
                  ))
                : media}
            </div>
            {kinds.length > 3 ? (
              <>
                <div className="ticker">
                  {/* Listed twice so that the row can run round without a gap; the copy is not read out. */}
                  {[false, true].map((copy) => (
                    <ul key={String(copy)} aria-hidden={copy || undefined}>
                      {kinds.map((kind) => (
                        <li key={kind}>{kind}</li>
                      ))}
                    </ul>
                  ))}
                </div>
                {/* Anything that moves on by itself can be stopped; a checkbox needs no script. */}
                <label className="motion">
                  <input type="checkbox" /> {ctx.t({ en: "Pause motion", hi: "एनिमेशन रोकें", es: "Pausar el movimiento", fr: "Arrêter les animations" })}
                </label>
              </>
            ) : null}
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
    if (s.variant === "poster") {
      const name = ctx.t(s.props.title) || site.business.name;
      const kicker = ctx.t(s.props.eyebrow) || ctx.t(site.business.tagline) || site.business.city;
      const cutout = ctx.asset(s.props.image)?.cutout ?? false;
      return (
        <section className={sectionClass("hero", s)}>
          <div className="wrap">
            {kicker ? <p className="eyebrow">{kicker}</p> : null}
            <div className="poster-stage">
              <h1 className={posterSize(name)}>{name}</h1>
              <div className={`poster-product ${cutout ? "is-cutout" : "is-photo"}`}>{media}</div>
              {site.content.highlights.slice(0, 2).map((h, i) => (
                <span className={`sticker sticker-${i + 1}`} key={ctx.t(h.title)}>
                  {ctx.t(h.title)}
                </span>
              ))}
            </div>
            <div className="poster-foot">
              {lead}
              <Actions ctx={ctx} section={s} />
            </div>
          </div>
        </section>
      );
    }
    if (s.variant === "spotlight") {
      const { business } = site;
      const cutout = ctx.asset(s.props.image)?.cutout ?? false;
      const address = ctx.t(business.address) || business.city;
      return (
        <section className={sectionClass("hero", s)}>
          <div className="wrap">
            <p className="eyebrow">{eyebrow}</p>
            <h1>{spotted(title)}</h1>
            <div className="spot-stage">
              <div className="spot-side">
                {business.phone ? (
                  <p>
                    <span className="spot-label">{ctx.ui("phone")}</span>
                    <a href={ctx.telUrl()}>{business.phone}</a>
                  </p>
                ) : null}
                {address ? (
                  <p>
                    <span className="spot-label">{ctx.ui("address")}</span>
                    {address}
                  </p>
                ) : null}
              </div>
              <div className={`spot-product ${cutout ? "is-cutout" : "is-photo"}`}>{media}</div>
              <div className="spot-side">
                {lead}
                <Actions ctx={ctx} section={s} />
              </div>
            </div>
          </div>
        </section>
      );
    }
    if (s.variant === "statement" || s.variant === "charge" || s.variant === "framed" || s.variant === "bloom") {
      const cutout = ctx.asset(s.props.image)?.cutout ? " is-cutout" : "";
      const { services, highlights, gallery } = site.content;
      const copy = (
        <>
          <p className="eyebrow">{eyebrow}</p>
          <h1>
            <Accent ctx={ctx} text={title} />
          </h1>
          {lead}
          <Actions ctx={ctx} section={s} />
        </>
      );
      const serviceHref = (id: string) => ctx.pathUrl(`${ctx.locale === site.locales.default ? "" : `${ctx.locale}/`}service/${id}/`);
      if (s.variant === "statement" || s.variant === "charge") {
        // "charge" is the statement layout with poster-sized type and a slanted foot.
        return (
          <section className={sectionClass("hero", s, s.variant === "charge" ? "hero-statement" : "")}>
            <div className="wrap">
              <div className="statement-stage">
                <div className="statement-copy">{copy}</div>
                <div className={`statement-media${cutout}`}>
                  {media}
                  {highlights.length ? (
                    <div className="float-card">
                      <ul>
                        {highlights.slice(0, 4).map((h) => (
                          <li key={ctx.t(h.title)}>{ctx.t(h.title)}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </div>
              {services.length ? (
                <ol className="index-strip">
                  {services.slice(0, 5).map((item, i) => (
                    <li key={item.id}>
                      <span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                      {site.features.serviceDetailPages ? <a href={serviceHref(item.id)}>{ctx.t(item.name)}</a> : ctx.t(item.name)}
                    </li>
                  ))}
                </ol>
              ) : null}
            </div>
          </section>
        );
      }
      if (s.variant === "framed") {
        return (
          <section className={sectionClass("hero", s)}>
            <div className="wrap">
              <div>{copy}</div>
              <div className={`framed-media${cutout}`}>
                {media}
                {services.slice(0, 2).map((item, i) => (
                  <p className={`chip chip-${i + 1}`} key={item.id}>
                    {ctx.t(item.name)}
                  </p>
                ))}
              </div>
            </div>
          </section>
        );
      }
      const inset = gallery[0];
      return (
        <section className={sectionClass("hero", s)}>
          <div className="wrap">
            <div className="bloom-panel">
              <div className="bloom-stage">
                <div className="bloom-copy">
                  {copy}
                  {inset ? (
                    <div className="bloom-inset">
                      <Picture ctx={ctx} image={inset.image} sizes="6rem" />
                      <span>{ctx.t(inset.caption)}</span>
                    </div>
                  ) : null}
                </div>
                <div className={`bloom-media${cutout}`}>{media}</div>
              </div>
            </div>
            {services.length ? (
              <ul className="pill-row">
                {services.slice(0, 5).map((item) => (
                  <li key={item.id}>{ctx.t(item.name)}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </section>
      );
    }
    if (s.variant === "overlap") {
      return (
        <section className={sectionClass("hero", s)}>
          <div className="wrap">
            <div className="hero-media">{media}</div>
            <div className="hero-note">
              {heading}
              {lead}
              <Actions ctx={ctx} section={s} />
            </div>
          </div>
        </section>
      );
    }
    if (s.variant === "feature") {
      const first = site.content.products[0];
      return (
        <section className={sectionClass("hero", s)}>
          <div className="wrap">
            <div className="hero-copy">
              <p className="eyebrow">{eyebrow}</p>
              <h1>{accented(title)}</h1>
              {lead}
              <Actions ctx={ctx} section={s} />
            </div>
            <div className="hero-media">
              {media}
              {first ? (
                <p className="hero-card">
                  <strong>{ctx.t(first.name)}</strong>
                  <span>{ctx.t(first.price)}</span>
                </p>
              ) : null}
            </div>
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
