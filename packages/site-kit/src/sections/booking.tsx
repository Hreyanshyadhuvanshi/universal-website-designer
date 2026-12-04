/**
 * Appointment booking: the way in to the free times. The times themselves are worked out by
 * the website's server from the booking setup in content/site.json, or from the one saved in
 * the admin area. Used only on dynamic websites.
 */
import type { RenderContext, SectionDef } from "../context";
import { Head, Placeholder, requestCss, sectionClass } from "../parts";
import type { Booking, SiteConfig } from "../schema";

/** Services that can really be booked: given a length, and offered by somebody who has working times. */
export function bookable(site: SiteConfig, setup: Booking | undefined) {
  return (setup?.services ?? []).flatMap((offer) => {
    const service = site.content.services.find((s) => s.id === offer.service);
    const offered = setup?.people.some((p) => p.hours.length && (!p.services.length || p.services.includes(offer.service)));
    return service && offered ? [{ service, offer }] : [];
  });
}

/** Leads to the booking pages. A button of a form, because the server answers that address, not a file. */
export function BookingStart({ ctx }: { ctx: RenderContext }) {
  return (
    <form action={ctx.pathUrl("book")} method="get">
      <input type="hidden" name="lang" value={ctx.locale} />
      <button className="btn btn-solid" type="submit">
        {ctx.ui("bookSee")}
      </button>
    </form>
  );
}

const css = `${requestCss(".bookbox")}
.bookbox h1{font-size:clamp(1.9rem,4vw,2.75rem);margin:0 0 1.25rem}
.bookbox .flow{display:grid;gap:1.5rem;max-width:44rem}
.bookbox .daylist{display:flex;flex-wrap:wrap;gap:.5rem;list-style:none;margin:0;padding:0}
.bookbox .daylist a{display:flex;align-items:center;min-height:2.75rem;padding:.35rem 1rem;border:1px solid var(--muted);border-radius:var(--radius-button);color:var(--text);font-weight:600;text-decoration:none}
.bookbox .daylist a[aria-current]{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.bookbox fieldset{border:0;margin:0;padding:0;min-width:0}
.bookbox legend{padding:0;margin-bottom:.6rem;font-weight:700}
.bookbox .times{display:grid;grid-template-columns:repeat(auto-fill,minmax(7rem,1fr));gap:.5rem}
.bookbox .times label{position:relative;display:block}
.bookbox .times input{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;opacity:0;cursor:pointer}
.bookbox .times span{display:flex;align-items:center;justify-content:center;min-height:2.75rem;padding:.35rem;border:1px solid var(--muted);border-radius:var(--radius-button);background:var(--bg)}
.bookbox .times input:checked+span{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.bookbox .times input:focus-visible+span{outline:3px solid var(--link);outline-offset:3px}
.bookbox dl{display:grid;gap:.8rem;margin:0}
.bookbox dt{font-size:.8rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.bookbox dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.bookbox .policy{white-space:pre-line}
`;

export const section: SectionDef = {
  type: "booking",
  version: "1.0.0",
  description: "Appointment booking: leads to the free times on a dynamic website.",
  variants: ["clinic", "standard"],
  css,
  render(ctx, s) {
    const { hours } = ctx.site.business;
    const ready = bookable(ctx.site, ctx.site.booking).length > 0;
    return (
      <section className={sectionClass("booking", s, "bookbox")}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="cols">
            <div className="notes">
              {/* How a booking is confirmed is said on the booking pages, which follow the owner's current setting. */}
              <p>{ctx.ui("bookIntro")}</p>
              {s.variant === "clinic" ? <p className="warning">{ctx.ui("apptEmergency")}</p> : null}
              {hours.length ? (
                <div>
                  <p className="eyebrow">{ctx.ui("hours")}</p>
                  {hours.map((h) => (
                    <p key={ctx.t(h.days)}>
                      {ctx.t(h.days)}: {ctx.t(h.time)}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="box">
              <BookingStart ctx={ctx} />
              {ready ? null : <Placeholder ctx={ctx} k="addBooking" />}
            </div>
          </div>
        </div>
      </section>
    );
  },
};
