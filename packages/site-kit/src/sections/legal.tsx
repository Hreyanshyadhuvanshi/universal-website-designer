import { addressLine, type SectionDef } from "../context";
import { Placeholder, sectionClass } from "../parts";

const css = `
.legal-terms .wrap{max-width:46rem}
.legal-terms h2{font-size:1.25rem;margin:2rem 0 .5rem}
.legal-privacy .wrap{max-width:46rem}
.legal-privacy h2{font-size:1.25rem;margin:2rem 0 .5rem}
.legal-privacy p{margin:0 0 .75rem}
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
 * The privacy notice of a website that keeps what visitors send. It says only what this website really
 * does, taken from its own modules, and shows the business's own contact details. It is a draft to have
 * checked against the law that applies to the business; nothing here is legal advice.
 */
export const section: SectionDef = {
  type: "legal",
  version: "1.0.0",
  description: "Privacy notice written from what the website really does; only for websites with a server.",
  variants: ["privacy", "terms"],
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
