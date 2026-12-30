import type { SectionDef } from "../context";
import { Accent, Actions, Art, Head, Picture, sectionClass } from "../parts";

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

/* "story": one full screen per scene. Everywhere, each scene slides over the last one. */
.steps-story{padding:0}
.steps-story ol{gap:0}
.steps-story li{position:sticky;top:0;min-height:100svh;display:grid;align-items:center;overflow:hidden;background:var(--bg);color:var(--text)}
.steps-story li::before{content:none}
.steps-story .scene{display:grid;gap:1.5rem;padding-block:clamp(1.5rem,5vh,4rem) 6rem}
.steps-story :is(h1,h2){margin:0 0 1rem;font-size:clamp(2.6rem,7vw,6rem);line-height:1}
.steps-story :is(h1,h2):lang(hi),:lang(hi) .steps-story :is(h1,h2){font-size:clamp(2.2rem,5.6vw,4.6rem);line-height:1.3}
.steps-story .lead{margin:0;max-width:30rem}
.steps-story .scene-media{order:-1}
.steps-story .scene-media :is(img,.art){display:block;width:100%;height:46svh;min-height:0;object-fit:contain;object-position:bottom}
.steps-story .is-full{color:#fff;background:#111}
.steps-story .is-full .scene-media{position:absolute;inset:0}
.steps-story .is-full .scene-media img{height:100%;object-fit:cover;object-position:center}
.steps-story .is-full::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgb(0 0 0 / .35),rgb(0 0 0 / .82))}
.steps-story .is-full .scene-copy{position:relative;z-index:1;align-self:end}
.steps-story .is-full :is(.lead,.eyebrow,em.accent){color:#fff}
@media(min-width:800px){
.steps-story .scene{grid-template-columns:1.1fr 1fr;align-items:center;gap:3rem;padding-bottom:clamp(1.5rem,5vh,4rem)}
.steps-story .scene-media{order:0}
.steps-story .scene-media :is(img,.art){height:80svh}
.steps-story .is-full .scene-copy{align-self:center}
.steps-story .is-full::after{background:linear-gradient(90deg,rgb(0 0 0 / .8),rgb(0 0 0 / .08))}
}
/* Browsers that can tie an animation to scrolling hold the scenes still and open each one like a mirror. */
@supports (animation-timeline:view()){
@media(prefers-reduced-motion:no-preference) and (min-height:501px){
.steps-story ol{view-timeline-name:--story;height:calc(var(--scenes) * 100svh);align-items:start}
.steps-story li{grid-area:1/1;height:100svh}
.steps-story li:nth-child(n+2){animation:story-open linear both;animation-timeline:--story}
.steps-story li:focus-within{animation:none;z-index:1}
${[2, 3, 4, 5, 6].map((n) => `.steps-story ol:has(>li:nth-child(${n}):last-child){--scenes:${n}}\n${Array.from({ length: n - 1 }, (_, i) => `.steps-story ol:has(>li:nth-child(${n}):last-child)>li:nth-child(${i + 2}){animation-range:contain ${((i + 0.3) / (n - 1)) * 100}% contain ${((i + 0.9) / (n - 1)) * 100}%}`).join("\n")}`).join("\n")}
}
}
@keyframes story-open{from{clip-path:ellipse(0 0 at 50% 60%)}to{clip-path:ellipse(110% 130% at 50% 60%)}}
/* Less motion asked for, or a screen too low for a full scene: plain sections, one after another. */
@media(prefers-reduced-motion:reduce),(max-height:500px){.steps-story li{position:relative;min-height:0}.steps-story .is-full{min-height:80svh}}
`;

/** The most scenes a story can have; the styles above are written for this many. */
const MAX_SCENES = 6;

export const section: SectionDef = {
  type: "steps",
  version: "1.1.0",
  description: "How to get started, as numbered steps.",
  variants: ["numbered", "timeline", "cards", "story"],
  css,
  hasContent: (_site, s) => (s.props.items?.length ?? 0) > 0,
  render(ctx, s) {
    if (s.variant === "story") {
      const scenes = (s.props.items ?? []).slice(0, MAX_SCENES);
      // The first pictures of the gallery, in order, are the pictures of the scenes.
      const pictures = ctx.site.content.gallery;
      // A page that opens with the story has no other main heading.
      const opens = ctx.page?.sections[0]?.id === s.id;
      return (
        <section className={sectionClass("steps", s)}>
          <ol>
            {scenes.map((item, i) => {
              const image = pictures[i]?.image;
              const Heading = opens && i === 0 ? "h1" : "h2";
              return (
                <li key={ctx.t(item.title)} className={ctx.asset(image) && !ctx.asset(image)?.cutout ? "is-full" : undefined}>
                  <div className="wrap scene">
                    <div className="scene-copy">
                      {i === 0 ? <p className="eyebrow">{ctx.site.business.name}</p> : null}
                      <Heading>
                        <Accent ctx={ctx} text={ctx.t(item.title)} />
                      </Heading>
                      <p className="lead">{ctx.t(item.text)}</p>
                      {i === scenes.length - 1 ? <Actions ctx={ctx} section={s} /> : null}
                    </div>
                    <div className="scene-media">{ctx.asset(image) ? <Picture ctx={ctx} image={image} sizes="100vw" eager={i === 0} /> : <Art ctx={ctx} />}</div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      );
    }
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
