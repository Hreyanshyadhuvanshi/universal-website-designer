/** A weekly class timetable, grouped by the day as the business writes it. */
import type { SectionDef } from "../context";
import { Actions, Head, requestCss, sectionClass } from "../parts";
import type { SiteConfig } from "../schema";

const css = `
.timetable .head{margin-inline:auto;text-align:center}
.timetable .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));align-items:start}
.timetable .day{background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);overflow:hidden}
.timetable h3{margin:0;padding:.85rem 1.25rem;background:var(--primary);color:var(--on-primary);font-size:1.1rem}
.timetable ul{list-style:none;margin:0;padding:0}
.timetable li{display:grid;gap:.1rem;padding:.85rem 1.25rem;border-top:1px solid var(--border)}
.timetable .time{font-weight:700;color:var(--link);font-size:.92rem}
.timetable .name{font-weight:700;overflow-wrap:anywhere}
.timetable .who{font-size:.92rem;color:var(--muted)}
.timetable .actions{justify-content:center}
.timetable .seatlink{display:flex;justify-content:center;margin-top:1.5rem}
${requestCss(".seatbox")}
.seatbox h1{font-size:clamp(1.9rem,4vw,2.75rem);margin:0 0 1.25rem}
.seatbox .flow{display:grid;gap:1.5rem;max-width:44rem}
.seatbox .daylist{display:flex;flex-wrap:wrap;gap:.5rem;list-style:none;margin:0;padding:0}
.seatbox .daylist a{display:flex;align-items:center;min-height:2.75rem;padding:.35rem 1rem;border:1px solid var(--muted);border-radius:var(--radius-button);color:var(--text);font-weight:600;text-decoration:none}
.seatbox .daylist a[aria-current]{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.seatbox fieldset{border:0;margin:0;padding:0;min-width:0}
.seatbox legend{padding:0;margin-bottom:.6rem;font-weight:700}
.seatbox .classes{display:grid;gap:.6rem}
.seatbox .classes label{position:relative;display:block;font-weight:400}
.seatbox .classes input{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;opacity:0;cursor:pointer}
.seatbox .classes .card{display:grid;gap:.15rem;padding:.8rem 1rem;border:1px solid var(--muted);border-radius:var(--radius);background:var(--bg)}
.seatbox .classes input:checked+.card{border-color:var(--primary);box-shadow:0 0 0 2px var(--primary)}
.seatbox .classes input:focus-visible+.card{outline:3px solid var(--link);outline-offset:3px}
.seatbox .classes input:disabled{cursor:not-allowed}
.seatbox .classes input:disabled+.card{opacity:.55}
.seatbox .card .time{font-weight:700;color:var(--link);font-size:.92rem}
.seatbox .card .name{font-weight:700;overflow-wrap:anywhere}
.seatbox .card .who,.seatbox .card .left{font-size:.9rem;color:var(--muted)}
.seatbox dl{display:grid;gap:.8rem;margin:0}
.seatbox dt{font-size:.8rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.seatbox dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.seatbox .policy{white-space:pre-line}
.timetable-board .head{margin-inline:0;text-align:left}
.timetable-board .grid{grid-template-columns:1fr;gap:0;border-top:2px solid var(--text)}
.timetable-board .day{display:grid;background:none;border:0;border-bottom:1px solid var(--border);border-radius:0}
.timetable-board h3{background:none;color:var(--text);padding:1.1rem 0 .4rem;font-size:1.6rem}
.timetable-board ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,14rem),1fr));gap:.5rem;padding-bottom:1rem}
.timetable-board li{border-top:0;border-left:4px solid var(--primary);background:var(--surface);color:var(--text)}
.timetable-board .time{font-family:var(--font-heading);font-size:1.5rem;line-height:1.2}
@media(min-width:760px){.timetable-board .day{grid-template-columns:12rem 1fr;align-items:center}.timetable-board h3{padding:1rem 0}.timetable-board ul{padding:1rem 0}}
@media(prefers-reduced-motion:no-preference){.timetable-board li{transition:border-left-width .15s}.timetable-board li:hover{border-left-width:10px}}
@media(max-width:600px){.timetable-board h3{padding:.75rem 0 .25rem;font-size:1.3rem}.timetable-board ul{gap:.35rem;padding-bottom:.75rem}.timetable-board li{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:.75rem;padding-block:.5rem}.timetable-board .time{font-size:1.15rem}}
`;

type Class = SiteConfig["content"]["classes"][number];

export const section: SectionDef = {
  type: "timetable",
  version: "1.2.0",
  description: "Weekly class timetable with day, time, class and trainer.",
  variants: ["week", "board"],
  css,
  hasContent: (site) => site.content.classes.length > 0,
  render(ctx, s) {
    const days = new Map<string, Class[]>();
    for (const entry of ctx.site.content.classes) {
      const day = ctx.t(entry.day);
      days.set(day, [...(days.get(day) ?? []), entry]);
    }
    return (
      <section className={sectionClass("timetable", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="grid">
            {[...days].map(([day, entries]) => (
              <article className="day" key={day}>
                <h3>{day}</h3>
                <ul>
                  {entries.map((entry) => (
                    <li key={`${ctx.t(entry.time)} ${ctx.t(entry.name)} ${ctx.t(entry.trainer)}`}>
                      <span className="time">{ctx.t(entry.time)}</span>
                      <span className="name">{ctx.t(entry.name)}</span>
                      {ctx.t(entry.trainer) ? <span className="who">{ctx.t(entry.trainer)}</span> : null}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
          <Actions ctx={ctx} section={s} />
          {/* Leads to the seat booking pages; a button of a form, because the server answers that address, not a file. */}
          {ctx.site.server?.modules.includes("class-seats") && (ctx.site.seats?.classes.length ?? 0) > 0 ? (
            <form className="seatlink" action={ctx.pathUrl("seats")} method="get">
              <input type="hidden" name="lang" value={ctx.locale} />
              <button className="btn btn-solid" type="submit">
                {ctx.ui("seatsBook")}
              </button>
            </form>
          ) : null}
        </div>
      </section>
    );
  },
};
