/**
 * Reviews written by visitors. The page that lists them is served by the reviews module (it needs the
 * database), so this section is a way in: a button to that page. Every review shown there was read and
 * approved by the business; nothing here is written by the agency.
 */
import type { RenderContext, SectionDef } from "../context";
import { Head, sectionClass } from "../parts";

export interface ReviewRow {
  name: string;
  rating: number;
  body: string;
  date: string;
}
export interface ReviewValues {
  name: string;
  rating: string;
  body: string;
  consent: string;
}
export type ReviewErrors = Partial<Record<keyof ReviewValues, boolean>>;

const css = `
.reviewbox{max-width:46rem}
.reviewbox h1{font-size:clamp(1.9rem,4vw,2.75rem);margin:0 0 1rem}
.reviewbox .summary{font-weight:700;margin:0 0 1.5rem}
.reviewbox .stars{color:var(--link);letter-spacing:.1em;white-space:nowrap}
.reviewbox ul{list-style:none;margin:0 0 2.5rem;padding:0;display:grid;gap:1rem}
.reviewbox li{background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);padding:1.1rem 1.25rem}
.reviewbox blockquote{margin:.4rem 0;white-space:pre-line;overflow-wrap:anywhere}
.reviewbox cite{font-style:normal;font-weight:700}
.reviewbox .when{font-size:.9rem}
.reviewbox form{display:grid;gap:1rem}
.reviewbox label,.reviewbox legend{display:grid;gap:.35rem;font-weight:600;font-size:.95rem}
.reviewbox fieldset{border:0;margin:0;padding:0;min-width:0}
.reviewbox .pick{display:flex;flex-wrap:wrap;gap:.5rem}
.reviewbox .pick label{position:relative;display:block}
.reviewbox .pick input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.reviewbox .pick span{display:flex;align-items:center;justify-content:center;min-width:2.75rem;min-height:2.75rem;padding:.35rem .8rem;border:1px solid var(--muted);border-radius:var(--radius-button);background:var(--bg)}
.reviewbox .pick input:checked+span{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.reviewbox .pick input:focus-visible+span{outline:3px solid var(--link);outline-offset:3px}
.reviewbox input:not([type=radio],[type=checkbox]),.reviewbox textarea{font:inherit;color:var(--text);background:var(--bg);border:1px solid var(--muted);border-radius:var(--radius);padding:.7rem .85rem;width:100%}
.reviewbox [aria-invalid]{border:2px solid var(--link)}
.reviewbox .field-error{font-weight:700;color:var(--text)}
.reviewbox .field-error::before{content:"⚠ "}
.reviewbox .consent{display:flex;gap:.6rem;align-items:flex-start;font-weight:400}
.reviewbox .thanks{padding:1rem 1.25rem;border:2px solid var(--primary);border-radius:var(--radius);font-weight:600}
`;

export function Stars({ ctx, rating }: { ctx: RenderContext; rating: number }) {
  const n = Math.min(5, Math.max(0, Math.round(rating)));
  return (
    <span className="stars" role="img" aria-label={`${n} / 5`}>
      {"★".repeat(n)}
      {"☆".repeat(5 - n)}
    </span>
  );
}

/** The whole reviews page: what people said, and the form to write one. */
export function ReviewsView({ ctx, rows, count, average, values, errors, sent }: { ctx: RenderContext; rows: ReviewRow[]; count: number; average: number; values?: ReviewValues; errors?: ReviewErrors; sent?: boolean }) {
  const invalid = (key: keyof ReviewValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof ReviewValues, text: "errName" | "errRating" | "errReview" | "errReviewConsent") =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(text)}
      </span>
    ) : null;
  return (
    <section className="section reviewbox-wrap">
      <div className="wrap reviewbox">
        <h1>{ctx.ui("reviewsTitle")}</h1>
        {sent ? (
          <p className="thanks" role="status">
            {ctx.ui("reviewsThanks")}
          </p>
        ) : null}
        {count ? (
          <>
            <p className="summary">
              {ctx.ui("reviewsAverage")}: <Stars ctx={ctx} rating={average} /> {average.toFixed(1)} / 5 · {count} {ctx.ui("reviewsCount")}
            </p>
            <ul>
              {rows.map((r) => (
                <li key={`${r.date}-${r.name}-${r.body.length}`}>
                  <Stars ctx={ctx} rating={r.rating} />
                  <blockquote>{r.body}</blockquote>
                  <p className="muted when">
                    <cite>{r.name}</cite> · {r.date}
                  </p>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>{ctx.ui("reviewsNone")}</p>
        )}
        <h2>{ctx.ui("reviewsWrite")}</h2>
        <form action={ctx.pathUrl("reviews")} method="post">
          <label>
            {ctx.ui("yourName")}
            <input name="name" required maxLength={100} autoComplete="name" defaultValue={values?.name} aria-invalid={invalid("name")} />
            {problem("name", "errName")}
          </label>
          <fieldset>
            <legend>{ctx.ui("reviewsRating")}</legend>
            <div className="pick">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n}>
                  <input type="radio" name="rating" value={String(n)} required defaultChecked={values?.rating === String(n)} />
                  <span>{n} ★</span>
                </label>
              ))}
            </div>
            {problem("rating", "errRating")}
          </fieldset>
          <label>
            {ctx.ui("reviewsText")}
            <textarea name="body" rows={5} required maxLength={1000} defaultValue={values?.body} aria-invalid={invalid("body")} />
            {problem("body", "errReview")}
          </label>
          <input type="hidden" name="locale" value={ctx.locale} />
          {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
          <div className="sr-only" aria-hidden="true">
            <input name="company_url" tabIndex={-1} autoComplete="off" />
          </div>
          <label className="consent">
            <input type="checkbox" name="consent" value="yes" required defaultChecked={values?.consent === "yes"} aria-invalid={invalid("consent")} />
            <span>{ctx.ui("reviewsConsent")}</span>
          </label>
          {problem("consent", "errReviewConsent")}
          <button className="btn btn-solid" type="submit">
            {ctx.ui("reviewsSend")}
          </button>
        </form>
      </div>
    </section>
  );
}

export const section: SectionDef = {
  type: "reviews",
  version: "1.0.0",
  description: "A button to the page where visitors read the approved reviews and write their own; only for websites with the reviews module.",
  variants: ["link"],
  css,
  hasContent: (site) => Boolean(site.server?.modules.includes("reviews")),
  render(ctx, s) {
    return (
      <section className={sectionClass("reviews", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <form action={ctx.pathUrl("reviews")} method="get">
            <input type="hidden" name="lang" value={ctx.locale} />
            <button className="btn btn-solid" type="submit">
              {ctx.ui("reviewsTitle")}
            </button>
          </form>
        </div>
      </section>
    );
  },
};
