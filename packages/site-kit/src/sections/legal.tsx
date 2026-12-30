import { addressLine, type RenderContext, type SectionDef } from "../context";
import { Placeholder, sectionClass } from "../parts";
import type { LText } from "../schema";

const css = `
.legal .wrap{max-width:46rem}
main .legal .wrap h2{font-size:1.25rem;line-height:1.35;margin:2rem 0 .5rem}
main .legal .wrap h3{font-size:1rem;margin:1rem 0 .25rem}
.legal .wrap p{margin:0 0 .75rem}
.legal-refunds .policy{white-space:pre-line}
`;

/** Terms for an enquiry-based service. A draft to be checked, like the privacy notice: it promises nothing. */
const TERMS = [
  [{ en: "Enquiries", hi: "पूछताछ" }, { en: "Sending an enquiry does not make a contract and does not oblige either side to go ahead.", hi: "पूछताछ भेजने से कोई अनुबंध नहीं बनता और कोई भी पक्ष आगे बढ़ने के लिए बाध्य नहीं होता।" }],
  [{ en: "Scope and price", hi: "काम और कीमत" }, { en: "What will be built, the price, payment and timing are agreed in writing before work starts.", hi: "क्या बनेगा, कीमत, भुगतान और समय काम शुरू होने से पहले लिखित में तय होते हैं।" }],
  [{ en: "Demo websites", hi: "डेमो वेबसाइट" }, { en: "The demo websites are samples with made-up business names and details. Your website is made with your own details.", hi: "डेमो वेबसाइट काल्पनिक नामों और जानकारी वाले नमूने हैं। आपकी वेबसाइट आपकी अपनी जानकारी से बनती है।" }],
  [{ en: "Your content", hi: "आपकी सामग्री" }, { en: "You confirm that you may use the text, pictures and logos you give us.", hi: "आप पुष्टि करते हैं कि दिए गए लेख, तस्वीरें और लोगो इस्तेमाल करने का आपको अधिकार है।" }],
  [{ en: "Domain, hosting and support", hi: "डोमेन, होस्टिंग और सहायता" }, { en: "These are included only where the written agreement says so.", hi: "ये तभी शामिल हैं जब लिखित समझौते में हों।" }],
] as const;

/**
 * What the booking and shop modules really do about cancelling, read from their own settings, so that the
 * page follows every change made in the admin area, and the business's own words. No rule is made up: where
 * money is taken and the business has written none, the page asks for it.
 */
function refundRules(ctx: RenderContext) {
  const { server, booking, seats, tables, rooms, store } = ctx.site;
  const has = (id: string) => Boolean(server?.modules.includes(id));
  const paid = (offers: { advanceFixed: number; advancePercent?: number; advancePerGuest?: number }[]) => offers.some((o) => o.advanceFixed || o.advancePercent || o.advancePerGuest);
  const mode = (value: string) => ctx.ui(value === "instant" ? "ruleAtOnce" : "ruleByStaff");
  const hours = (n: number) => `${n ? `${ctx.ui("ruleCancelHours")} ${n}.` : ctx.ui("ruleCancelStart")} ${ctx.ui("ruleLate")}`;
  return [
    has("appointment-booking") && booking && { title: ctx.ui("ruleBooking"), facts: [mode(booking.mode), hours(booking.cancelHours)], policy: booking.policy, money: paid(booking.services) },
    has("class-seats") && seats && { title: ctx.ui("ruleSeats"), facts: [mode(seats.mode), hours(seats.cancelHours)], policy: seats.policy, money: paid(seats.classes) },
    has("table-bookings") && tables && { title: ctx.ui("ruleTables"), facts: [mode(tables.mode), hours(tables.cancelHours)], policy: tables.policy, money: paid([tables]) },
    // The day of check-in itself is always too late, so 0 and 1 mean the same.
    has("room-bookings") && rooms && { title: ctx.ui("ruleRooms"), facts: [mode(rooms.mode), `${ctx.ui("ruleCancelDays")} ${Math.max(1, rooms.cancelDays)}. ${ctx.ui("ruleLate")}`], policy: rooms.policy, money: paid(rooms.rooms) },
    has("online-store") && store && { title: ctx.ui("ruleStore"), facts: [ctx.ui("ruleCancelOrder")], policy: store.policy, money: true },
  ].filter((rule) => Boolean(rule)) as { title: string; facts: string[]; policy: LText; money: boolean }[];
}

/**
 * The privacy notice of a website that keeps what visitors send. It says only what this website really
 * does, taken from its own modules, and shows the business's own contact details. It is a draft to have
 * checked against the law that applies to the business; nothing here is legal advice.
 */
export const section: SectionDef = {
  type: "legal",
  version: "1.1.0",
  description: "Privacy notice, and cancellation and refund rules, written from what the website really does; only for websites with a server.",
  variants: ["privacy", "terms", "refunds"],
  css,
  hasContent: (site) => Boolean(site.server),
  render(ctx, s) {
    const { business: b, server } = ctx.site;
    const has = (id: string) => Boolean(server?.modules.includes(id));
    if (s.variant === "terms")
      return (
        <section className={sectionClass("legal", s)}>
          <div className="wrap">
            {TERMS.map(([heading, body]) => (
              <div key={heading.en}>
                <h2>{ctx.t(heading)}</h2>
                <p>{ctx.t(body)}</p>
              </div>
            ))}
          </div>
        </section>
      );
    if (s.variant === "refunds") {
      const rules = refundRules(ctx);
      return (
        <section className={sectionClass("legal", s)}>
          <div className="wrap">
            <p>{ctx.ui("ruleIntro")}</p>
            {rules.map((rule) => (
              <div key={rule.title}>
                <h2>{rule.title}</h2>
                {rule.facts.map((fact) => (
                  <p key={fact}>{fact}</p>
                ))}
                {rule.money ? <p>{ctx.ui("ruleRefund")}</p> : null}
                {ctx.t(rule.policy) ? (
                  <>
                    <h3>{ctx.ui("rulePolicy")}</h3>
                    <p className="policy">{ctx.t(rule.policy)}</p>
                  </>
                ) : rule.money ? (
                  <p>
                    <Placeholder ctx={ctx} k="addPolicy" />
                  </p>
                ) : null}
              </div>
            ))}
            <h2>{ctx.ui("ruleContact")}</h2>
            <p>{b.phone ? <a href={ctx.telUrl()}>{b.phone}</a> : <Placeholder ctx={ctx} k="addPhone" />}</p>
            {b.email ? <p><a href={`mailto:${b.email}`}>{b.email}</a></p> : null}
          </div>
        </section>
      );
    }
    const address = addressLine(ctx.t(b.address), b.city, b.region, b.postalCode);
    const part = (heading: string, ...texts: string[]) => (
      <>
        <h2>{heading}</h2>
        {texts.filter(Boolean).map((text) => (
          <p key={text}>{text}</p>
        ))}
      </>
    );
    return (
      <section className={sectionClass("legal", s)}>
        <div className="wrap">
          <h2>{ctx.ui("legalWho")}</h2>
          <p>{b.name}</p>
          <p>{b.phone ? <a href={ctx.telUrl()}>{b.phone}</a> : <Placeholder ctx={ctx} k="addPhone" />}</p>
          {b.email ? <p><a href={`mailto:${b.email}`}>{b.email}</a></p> : b.phone ? null : <p><Placeholder ctx={ctx} k="addEmail" /></p>}
          <p>{address || <Placeholder ctx={ctx} k="addAddress" />}</p>
          {part(ctx.ui("legalWhat"), ctx.ui("legalWhatBody"), has("online-store") ? ctx.ui("legalWhatShop") : "")}
          {part(ctx.ui("legalWhy"), ctx.ui("legalWhyBody"))}
          {part(ctx.ui("legalSees"), ctx.ui("legalSeesBody"), has("notifications") ? ctx.ui("legalMessages") : "", has("payments") ? ctx.ui("legalPayments") : "")}
          {part(ctx.ui("legalKeep"), ctx.ui("legalKeepBody"))}
          {part(ctx.ui("legalRights"), ctx.ui("legalRightsBody"))}
          {part(ctx.ui("legalCookies"), ctx.ui("legalCookiesBody"), has("online-store") ? ctx.ui("legalCookiesShop") : "")}
        </div>
      </section>
    );
  },
};
