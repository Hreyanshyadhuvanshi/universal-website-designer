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
.team-cards img,.team-cards .avatar{width:100%;aspect-ratio:4/5;border-radius:var(--radius);margin-bottom:1rem;font-size:4rem}
.team-rows .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr))}
.team-rows .person{display:flex;gap:1.1rem;align-items:flex-start}
.team-rows img,.team-rows .avatar{width:5.5rem;height:5.5rem;flex:none;border-radius:50%;font-size:1.8rem}
`;

export const section: SectionDef = {
  type: "team",
  version: "1.1.0",
  description: "Team, doctor or staff profiles supplied by the customer.",
  variants: ["cards", "rows"],
  css,
  hasContent: (site) => site.content.team.length > 0,
  render(ctx, s) {
    return (
      <section className={sectionClass("team", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="grid">
            {ctx.site.content.team.map((m) => (
              <article className="person" key={ctx.t(m.name)}>
                {m.image ? (
                  <Picture ctx={ctx} image={m.image} sizes="(min-width: 900px) 25vw, 100vw" />
                ) : (
                  <div className="avatar" aria-hidden="true">
                    {Array.from(ctx.t(m.name))[0]}
                  </div>
                )}
                <div>
                  <h3>{ctx.t(m.name)}</h3>
                  {m.role ? <p className="eyebrow">{ctx.t(m.role)}</p> : null}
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
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  },
};
