/** Batches or sessions that can be joined, exactly as the institute describes them. */
import type { SectionDef } from "../context";
import type { UiKey } from "../i18n";
import { Actions, Head, sectionClass } from "../parts";

const css = `
.batches .head{margin-inline:auto;text-align:center}
.batches .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));max-width:70rem;margin-inline:auto;align-items:stretch}
.batches .batch{display:flex;flex-direction:column;gap:.75rem;background:var(--bg);color:var(--text);border:1px solid var(--border);border-left:4px solid var(--primary);border-radius:calc(var(--radius) * 1.2);padding:clamp(1.25rem,2.5vw,1.75rem);box-shadow:var(--shadow)}
.batches h3{margin:0;font-size:1.25rem;overflow-wrap:anywhere}
.batches .course{margin:0;font-weight:700;font-size:.92rem;color:var(--link);overflow-wrap:anywhere}
.batches dl{margin:0;display:grid;gap:.4rem}
.batches dl div{display:grid;grid-template-columns:6.5rem 1fr;gap:.75rem;border-top:1px solid var(--border);padding-top:.4rem}
.batches dt{color:var(--muted);font-size:.92rem}
.batches dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.batches .btn{margin-top:auto;align-self:start}
.batches .actions{justify-content:center}
`;

const FACTS: ["starts" | "days" | "time" | "teacher" | "seats", UiKey][] = [
  ["starts", "batchStarts"],
  ["days", "batchDays"],
  ["time", "batchTime"],
  ["teacher", "batchTeacher"],
  ["seats", "batchSeats"],
];

export const section: SectionDef = {
  type: "batches",
  version: "1.1.0",
  description: "Batches with course, start date, days, time, teacher and seats.",
  variants: ["cards"],
  css,
  hasContent: (site) => site.content.batches.length > 0,
  render(ctx, s) {
    const target = ["admission", "contact"].map((type) => ctx.site.pages.find((p) => p.sections.some((x) => x.type === type))).find(Boolean);
    return (
      <section className={sectionClass("batches", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="grid">
            {ctx.site.content.batches.map((batch, at) => (
              <article className="batch" key={at}>
                {ctx.t(batch.course) ? <p className="course">{ctx.t(batch.course)}</p> : null}
                <h3>{ctx.t(batch.name)}</h3>
                <dl>
                  {FACTS.filter(([key]) => ctx.t(batch[key])).map(([key, label]) => (
                    <div key={key}>
                      <dt>{ctx.ui(label)}</dt>
                      <dd>{ctx.t(batch[key])}</dd>
                    </div>
                  ))}
                </dl>
                {target ? (
                  <a className="btn btn-ghost" href={ctx.pageUrl(target.id)} aria-label={`${ctx.ui("batchAsk")}: ${[ctx.t(batch.name), ctx.t(batch.course)].filter(Boolean).join(", ")}`}>
                    {ctx.ui("batchAsk")}
                  </a>
                ) : null}
              </article>
            ))}
          </div>
          <Actions ctx={ctx} section={s} />
        </div>
      </section>
    );
  },
};
