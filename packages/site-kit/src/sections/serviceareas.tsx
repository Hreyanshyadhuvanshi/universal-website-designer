/** The areas a business serves, exactly as it names them. Nothing is shown when none are listed. */
import type { SectionDef } from "../context";
import { Actions, Head, sectionClass } from "../parts";

const css = `
.serviceareas .head{margin-inline:auto;text-align:center}
.serviceareas ul{list-style:none;margin:0 auto;padding:0;display:flex;flex-wrap:wrap;justify-content:center;gap:.75rem;max-width:60rem}
.serviceareas li{display:grid;gap:.15rem;padding:.7rem 1.35rem;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);text-align:center;max-width:100%;overflow-wrap:anywhere}
.serviceareas li strong{font-size:1.05rem}
.serviceareas li span{font-size:.9rem;color:var(--muted)}
.serviceareas .after{text-align:center;margin:1.5rem 0 0}
.serviceareas .actions{justify-content:center}
`;

export const section: SectionDef = {
  type: "serviceareas",
  version: "1.0.0",
  description: "Areas or localities the business serves.",
  variants: ["chips"],
  css,
  hasContent: (site) => site.content.areas.length > 0,
  render(ctx, s) {
    return (
      <section className={sectionClass("serviceareas", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <ul>
            {ctx.site.content.areas.map((area, at) => (
              <li key={at}>
                <strong>{ctx.t(area.name)}</strong>
                {ctx.t(area.note) ? <span>{ctx.t(area.note)}</span> : null}
              </li>
            ))}
          </ul>
          <p className="muted after">{ctx.ui("areasNote")}</p>
          <Actions ctx={ctx} section={s} />
        </div>
      </section>
    );
  },
};
