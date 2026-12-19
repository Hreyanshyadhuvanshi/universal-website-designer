import { addressLine, type SectionDef } from "../context";
import { Placeholder, sectionClass } from "../parts";

const css = `
.legal-privacy .wrap{max-width:46rem}
.legal-privacy h2{font-size:1.25rem;margin:2rem 0 .5rem}
.legal-privacy p{margin:0 0 .75rem}
`;

/**
 * The privacy notice of a website that keeps what visitors send. It says only what this website really
 * does, taken from its own modules, and shows the business's own contact details. It is a draft to have
 * checked against the law that applies to the business; nothing here is legal advice.
 */
export const section: SectionDef = {
  type: "legal",
  version: "1.0.0",
  description: "Privacy notice written from what the website really does; only for websites with a server.",
  variants: ["privacy"],
  css,
  hasContent: (site) => Boolean(site.server),
  render(ctx, s) {
    const { business: b, server } = ctx.site;
    const has = (id: string) => Boolean(server?.modules.includes(id));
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
          <p>{b.email ? <a href={`mailto:${b.email}`}>{b.email}</a> : <Placeholder ctx={ctx} k="addEmail" />}</p>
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
