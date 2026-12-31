import type { SectionDef } from "../context";
import { Head, Picture, sectionClass } from "../parts";

const css = `
.team .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))}
.team img,.team .avatar{object-fit:cover}
.team h3{margin:0;font-size:1.2rem}
.team p{margin:.35rem 0 0}
.team .quals{font-weight:600}
.team .fact{font-size:.92rem;overflow-wrap:anywhere}
.team .avatar{display:grid;place-items:center;background:var(--primary);color:var(--on-primary);font-family:var(--font-heading)}
.team-cards .person{max-width:26rem}
.team-cards img,.team-cards .avatar{width:100%;aspect-ratio:4/5;border-radius:var(--radius);margin-bottom:1rem;font-size:4rem}
.team-portrait .head{margin-inline:auto;text-align:center}
.team-portrait .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));max-width:66rem;margin-inline:auto}
.team-portrait .person{overflow:hidden;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);box-shadow:var(--shadow)}
.team-portrait img,.team-portrait .avatar{width:100%;aspect-ratio:4/4.4;font-size:4.5rem}
.team-portrait img{object-position:top;background:var(--surface)}
.team-portrait .band{padding:.9rem 1.2rem;background:var(--primary);color:var(--on-primary)}
.team-portrait .band h3{font-size:1.15rem}
.team-portrait .person .band .eyebrow{margin:.2rem 0 0;color:var(--on-primary)}
.team-portrait .facts{padding:1rem 1.2rem 1.25rem}
.team-portrait .facts>:first-child{margin-top:0}
.team-portrait .person .facts .muted{color:var(--muted)}
.tone-primary.team-portrait .band{background:var(--surface);color:var(--text)}
.team-portrait.tone-primary .person .band .eyebrow{color:var(--link)}
.team-lineup .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.team-lineup img,.team-lineup .avatar{width:100%;aspect-ratio:4/5;margin-bottom:1rem;border-bottom:6px solid var(--primary)}
.team-lineup img{object-position:top;background:var(--surface)}
.team-lineup .avatar{background:repeating-linear-gradient(135deg,var(--surface) 0 14px,var(--bg) 14px 28px);color:var(--muted);font-size:5rem}
.team-lineup h3{font-size:1.5rem}
@media(max-width:600px){.team-lineup .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem .75rem}.team-lineup h3{font-size:1.15rem}.team-lineup .avatar{aspect-ratio:1;font-size:2.5rem}}
.team-rows .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr))}
.team-rows .person{display:flex;gap:1.1rem;align-items:flex-start}
.team-rows img,.team-rows .avatar{width:5.5rem;height:5.5rem;flex:none;border-radius:50%;font-size:1.8rem}
`;

export const section: SectionDef = {
  type: "team",
  version: "1.5.0",
  description: "Team, doctor or staff profiles supplied by the customer.",
  variants: ["cards", "rows", "portrait", "lineup"],
  css,
  hasContent: (site) => site.content.team.length > 0,
  render(ctx, given) {
    // Tall frames holding nothing but a letter fill a phone screen each, so a team without any photo is shown as a list.
    const s = ["cards", "portrait"].includes(given.variant) && !ctx.site.content.team.some((m) => m.image) ? { ...given, variant: "rows" } : given;
    return (
      <section className={sectionClass("team", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="grid">
            {ctx.site.content.team.map((m) => {
              const picture = m.image ? (
                <Picture ctx={ctx} image={m.image} sizes="(min-width: 900px) 25vw, 100vw" />
              ) : (
                <div className="avatar" aria-hidden="true">
                  {Array.from(ctx.t(m.name).replace(/^(?:dr|mr|mrs|ms|prof|adv|डॉ|श्री|श्रीमती)\.?\s+/i, ""))[0]}
                </div>
              );
              const name = (
                <>
                  <h3>{ctx.t(m.name)}</h3>
                  {m.role ? <p className="eyebrow">{ctx.t(m.role)}</p> : null}
                </>
              );
              const facts = (
                <>
                  {ctx.t(m.qualifications) ? <p className="quals">{ctx.t(m.qualifications)}</p> : null}
                  {m.bio ? <p className="muted">{ctx.t(m.bio)}</p> : null}
                  {ctx.t(m.timings) ? (
                    <p className="fact">
                      <strong>{ctx.ui("timings")}:</strong> {ctx.t(m.timings)}
                    </p>
                  ) : null}
                  {m.registration ? (
                    <p className="fact muted">
                      {ctx.ui("registration")}: {m.registration}
                    </p>
                  ) : null}
                </>
              );
              return (
                <article className="person" key={ctx.t(m.name)}>
                  {picture}
                  {s.variant === "portrait" ? (
                    <>
                      <div className="band">{name}</div>
                      <div className="facts">{facts}</div>
                    </>
                  ) : (
                    <div>
                      {name}
                      {facts}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>
    );
  },
};
