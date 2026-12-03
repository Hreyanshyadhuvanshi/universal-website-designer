/** A weekly class timetable, grouped by the day as the business writes it. */
import type { SectionDef } from "../context";
import { Actions, Head, sectionClass } from "../parts";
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
`;

type Class = SiteConfig["content"]["classes"][number];

export const section: SectionDef = {
  type: "timetable",
  version: "1.0.0",
  description: "Weekly class timetable with day, time, class and trainer.",
  variants: ["week"],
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
        </div>
      </section>
    );
  },
};
