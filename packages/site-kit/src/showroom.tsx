/**
 * Five ways to show the products of a catalogue as a shop floor: a turning ring, a catwalk, a queue,
 * a whole look and a clothes rail. No scripts: choosing is done with radio buttons and CSS.
 * Cut-out pictures (no background) look best; any product picture works.
 */
import type { ReactNode } from "react";
import type { RenderContext } from "./context";
import { Actions, entryUrl, Head, Picture, Placeholder, sectionClass } from "./parts";
import type { Product, Section } from "./schema";

/** More figures than this crowd the stage, and the styles below are written for this many. */
const MAX = 8;
const SECONDS = 4;
const NUMBERS = Array.from({ length: MAX }, (_, i) => i + 1);

const stage = ".catalogue .stage";
/** Waiting figures stand in a faded line at the back, each in its own place. */
const WAITING = "opacity:.3;filter:blur(2px);transform:translateX(calc((var(--i) - (var(--n) - 1) / 2) * 14cqw)) translateY(-16%) scale(.5);z-index:0";
/** One turn of the catwalk for a line of n: a figure steps forward, holds, then blurs back into the line. */
const turn = (n: number) => {
  const slot = 100 / n;
  return `@keyframes walk-${n}{0%{${WAITING}}${slot * 0.2}%,${slot * 0.85}%{opacity:1;filter:none;transform:none;z-index:1}${slot}%{opacity:0;filter:blur(10px);transform:scale(1.08);z-index:1}${slot * 1.2}%,100%{${WAITING}}}
@keyframes name-${n}{0%,${slot}%{visibility:visible}${slot + 0.1}%,100%{visibility:hidden}}`;
};

export const showroomCss = `
.catalogue .showroom{display:grid;gap:1.25rem}
.catalogue .stage{list-style:none;margin:0;padding:0;position:relative}
.catalogue .stage li{margin:0}
.catalogue .figure{display:block;position:relative}
.catalogue .figure img{display:block;width:100%;height:100%;object-fit:contain;object-position:bottom}
.catalogue .tag{display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;gap:.25rem .75rem;text-align:center}
.catalogue .tag a{display:inline-block;min-height:2.75rem;line-height:2.75rem}
.catalogue .picks{display:flex;flex-wrap:wrap;justify-content:center;gap:.5rem;border:0;margin:0;padding:0}
.catalogue .picks label{display:block;margin:0;cursor:pointer;min-width:2.75rem;min-height:2.75rem;line-height:2.75rem;padding:0 .9rem;border:1px solid var(--border);border-radius:999px;font-size:.9rem}
.catalogue .picks input:checked+label{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.catalogue .picks input:focus-visible+label{outline:3px solid var(--primary);outline-offset:3px}

.catalogue-queue .stage{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(9rem,1fr);gap:1rem;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:.5rem}
.catalogue-queue .stage li{scroll-snap-align:start}
.catalogue-queue .figure{height:clamp(16rem,40vw,28rem)}

.catalogue-ring .stage,.catalogue-walk .stage{height:clamp(22rem,55vw,36rem);container-type:inline-size;overflow:hidden;isolation:isolate}
.catalogue-ring .stage li,.catalogue-walk .stage li{position:absolute;bottom:0;left:50%;width:clamp(9rem,26cqw,17rem);height:92%;margin-left:calc(clamp(9rem,26cqw,17rem) / -2);transform-origin:50% 100%}
.catalogue-ring .stage li{--a:calc((var(--i) - var(--k)) * 360deg / var(--n));transform:translateX(calc(sin(var(--a)) * 31cqw + sin(var(--a) * 2) * 8cqw)) translateY(calc((cos(var(--a)) - 1) * 13%)) scale(calc(.74 + cos(var(--a)) * .26));filter:blur(calc((1 - cos(var(--a))) * 1.5px));opacity:calc(.8 + cos(var(--a)) * .2);z-index:calc(100 + cos(var(--a)) * 100);transition:transform .7s,filter .7s,opacity .7s}
.catalogue-ring .figure,.catalogue-ring .figure label{height:100%;cursor:pointer;margin:0;display:block}
.catalogue-ring .tag,.catalogue-rail .piece{display:none}
.catalogue .showroom{--k:0}
${NUMBERS.map((i) => `${stage} li:nth-child(${i}){--i:${i - 1}}.catalogue .stage:has(>li:nth-child(${i}):last-child){--n:${i}}.catalogue .showroom:has(.pick-${i}:checked){--k:${i - 1}}.catalogue-ring .showroom:has(.pick-${i}:checked) .tags-list>:nth-child(${i}){display:flex}.catalogue-rail .showroom:has(.pick-${i}:checked) .pieces>:nth-child(${i}){display:grid}`).join("\n")}

.catalogue-walk .stage li,.catalogue-walk .tag{animation:calc(var(--n) * ${SECONDS}s) linear calc((var(--i) - var(--n)) * ${SECONDS}s) infinite both}
.catalogue-walk .figure{height:calc(100% - 7rem)}
.catalogue-walk .tag{position:absolute;bottom:0;left:-25%;right:-25%}
${NUMBERS.map((n) => `.catalogue-walk .stage:has(>li:nth-child(${n}):last-child) li{animation-name:walk-${n}}.catalogue-walk .stage:has(>li:nth-child(${n}):last-child) .tag{animation-name:name-${n}}\n${turn(n)}`).join("\n")}
.catalogue-walk .motion{justify-self:center;display:flex;align-items:center;gap:.5rem;min-height:2.75rem;cursor:pointer}
.catalogue-walk .showroom:has(.motion input:checked) :is(li,.tag),.catalogue-walk .stage:hover :is(li,.tag),.catalogue-walk .stage:focus-within :is(li,.tag){animation-play-state:paused}
@media(prefers-reduced-motion:reduce){
.catalogue-walk .motion{display:none}
.catalogue-walk .stage{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(9rem,1fr);gap:1rem;height:auto;overflow-x:auto}

.catalogue-walk .tag{animation:none!important}
.catalogue-walk .stage li{position:static;animation:none!important;width:auto;height:24rem;margin:0}
.catalogue-walk .tag{position:static}
}

.catalogue-look .showroom{align-items:center}
.catalogue-look .model{margin:0;height:clamp(20rem,60vw,36rem)}
.catalogue-look .model img{width:100%;height:100%;object-fit:contain}
.catalogue .rows{list-style:none;margin:0;padding:0;display:grid;gap:1rem}
.catalogue .row-item{display:grid;grid-template-columns:5.5rem 1fr;gap:1rem;align-items:start;padding-bottom:1rem;border-bottom:1px solid var(--border)}
.catalogue .row-item>img{width:100%;height:7rem;object-fit:contain}
.catalogue .row-item h3,.catalogue .piece h3{margin:0}
.catalogue .showroom .shopbox{margin-top:.5rem}
@media(min-width:800px){.catalogue-look .showroom{grid-template-columns:1fr 1fr;gap:3rem}}

.catalogue-rail .stage{display:flex;overflow-x:auto;gap:.5rem;padding:1.4rem 0 2rem;justify-content:safe center}
.catalogue-rail .stage::before{content:"";position:absolute;inset:.35rem 0 auto;border-top:4px solid var(--text);opacity:.55}
.catalogue-rail .stage li{flex:0 0 clamp(6.5rem,15vw,11rem);position:relative}
.catalogue-rail .stage li::before{content:"";position:absolute;left:50%;top:-1.05rem;height:1.05rem;border-left:2px solid var(--text);opacity:.55}
.catalogue .hangers{border:0;margin:0;padding:0;min-width:0}
.catalogue-rail .figure{cursor:pointer;margin:0;text-align:center;font-size:.9rem;transform-origin:50% 0;transition:transform .3s}
.catalogue .bare{display:contents}
.catalogue-rail .figure>span:last-child{display:inline-block;margin-top:.5rem;padding:.15rem .5rem;border-bottom:2px solid transparent}
.catalogue-rail input:checked+.figure>span:last-child{border-color:var(--primary);font-weight:700}
.catalogue-rail input:focus-visible+.figure{outline:3px solid var(--primary);outline-offset:-3px}
.catalogue-rail .figure:hover{transform:rotate(2deg)}
.catalogue-rail .figure img{height:clamp(11rem,26vw,19rem);object-position:top}
.catalogue-rail input:checked+.figure{transform:translateY(.6rem) scale(1.04)}
.catalogue-rail .piece{gap:1rem 2rem;align-items:center;max-width:46rem;width:100%;margin-inline:auto}
.catalogue-rail .piece>img{width:100%;height:18rem;object-fit:contain}
@media(min-width:700px){.catalogue-rail .piece{grid-template-columns:1fr 1.2fr}}
@media(prefers-reduced-motion:reduce){.catalogue-ring .stage li,.catalogue-rail .figure{transition:none}}
`;

export function Showroom({ ctx, section: s, buy }: { ctx: RenderContext; section: Section; buy: (product: Product) => ReactNode }) {
  // shortcut: the products shown are the first ones of the list, in its order; choosing them by hand needs a setting of its own.
  const limit = Math.min(MAX, s.props.limit ?? (s.variant === "look" ? 4 : 6));
  const items = ctx.site.content.products.filter((p) => ctx.asset(p.image)).slice(0, limit);
  const link = (p: Product) => (
    <a href={entryUrl(ctx, `product/${p.id}`)} aria-label={`${ctx.ui("details")}: ${ctx.t(p.name)}`}>
      {ctx.ui("details")} →
    </a>
  );
  const tag = (p: Product) => (
    <p className="tag" key={p.id}>
      <strong>{ctx.t(p.name)}</strong>
      <span className="price">{ctx.t(p.price)}</span>
      {link(p)}
    </p>
  );
  const picture = (p: Product, sizes: string) => <Picture ctx={ctx} image={p.image} sizes={sizes} />;
  // Inside a choice the name is already written beside the picture; hearing it twice helps nobody.
  const hidden = (p: Product, sizes: string) => (
    <span className="bare" aria-hidden="true">
      {picture(p, sizes)}
    </span>
  );
  const legend = <legend className="sr-only">{ctx.t(s.props.title) || ctx.site.business.name}</legend>;
  const choice = (p: Product) => {
    const i = items.indexOf(p);
    return <input className={`sr-only pick-${i + 1}`} type="radio" name={`pick-${s.id}`} id={`${s.id}-${p.id}`} defaultChecked={i === 0} />;
  };
  const picks = (
    <fieldset className="picks">
      {legend}
      {items.map((p) => (
        <span key={p.id}>
          {choice(p)}
          <label htmlFor={`${s.id}-${p.id}`}>{ctx.t(p.name)}</label>
        </span>
      ))}
    </fieldset>
  );
  const figures = (inside: (p: Product) => ReactNode) => (
    <ul className="stage">
      {items.map((p) => (
        <li key={p.id}>{inside(p)}</li>
      ))}
    </ul>
  );
  // A figure on the stage can be tapped to bring it forward; the named buttons below do the same by keyboard.
  const tappable = (p: Product) => (
    <label className="figure" htmlFor={`${s.id}-${p.id}`}>
      {hidden(p, "(min-width: 900px) 18rem, 40vw")}
    </label>
  );

  const model = s.props.image ?? items[0]?.image;

  let body: ReactNode;
  if (!items.length)
    body = (
      <p>
        <Placeholder ctx={ctx} k="addProducts" />
      </p>
    );
  else if (s.variant === "queue")
    body = figures((p) => (
      <>
        <span className="figure">{picture(p, "(min-width: 900px) 18rem, 40vw")}</span>
        {tag(p)}
      </>
    ));
  else if (s.variant === "walk")
    body = (
      <>
        {figures((p) => (
          <>
            <span className="figure">{picture(p, "(min-width: 900px) 18rem, 40vw")}</span>
            {tag(p)}
          </>
        ))}
        <label className="motion">
          <input type="checkbox" /> {ctx.t({ en: "Pause motion", hi: "एनिमेशन रोकें", es: "Pausar el movimiento", fr: "Arrêter les animations" })}
        </label>
      </>
    );
  else if (s.variant === "ring")
    body = (
      <>
        {figures(tappable)}
        <div className="tags-list">
          {items.map(tag)}
        </div>
        {picks}
      </>
    );
  else if (s.variant === "rail")
    body = (
      <>
        {/* The choices hang on the rail itself, so that moving by keyboard also scrolls it. */}
        <fieldset className="hangers">
          {legend}
          {figures((p) => (
            <>
              {choice(p)}
              <label className="figure" htmlFor={`${s.id}-${p.id}`}>
                {hidden(p, "(min-width: 900px) 12rem, 30vw")}
                <span>{ctx.t(p.name)}</span>
              </label>
            </>
          ))}
        </fieldset>
        <div className="pieces">
          {items.map((p) => (
            <div className="piece" key={p.id}>
              {picture(p, "(min-width: 700px) 20rem, 90vw")}
              <div>
                <p className="eyebrow">{ctx.t(p.category)}</p>
                <h3>{ctx.t(p.name)}</h3>
                <p className="price">{ctx.t(p.price)}</p>
                <p className="muted">{ctx.t(p.summary)}</p>
                {link(p)}
                {buy(p)}
              </div>
            </div>
          ))}
        </div>
      </>
    );
  else
    body = (
      <>
        {ctx.asset(model) ? (
          <figure className="model">
            <Picture ctx={ctx} image={model} sizes="(min-width: 800px) 50vw, 100vw" />
          </figure>
        ) : null}
        <ul className="rows">
          {items.map((p) => (
            <li className="row-item" key={p.id}>
              {picture(p, "6rem")}
              <div>
                <h3>{ctx.t(p.name)}</h3>
                <p className="price">{ctx.t(p.price)}</p>
                {link(p)}
                {buy(p)}
              </div>
            </li>
          ))}
        </ul>
      </>
    );

  return (
    <section className={sectionClass("catalogue", s)}>
      <div className="wrap">
        <Head ctx={ctx} section={s} />
        <div className="showroom">{body}</div>
        <Actions ctx={ctx} section={s} />
      </div>
    </section>
  );
}
