/** Header, footer and the floating WhatsApp button. */
import { addressLine, digitsForWhatsApp, pagePath, type RenderContext, slugOf } from "./context";
import { LOCALE_NAMES } from "./i18n";
import { Button, Placeholder } from "./parts";

function Brand({ ctx }: { ctx: RenderContext }) {
  const { business } = ctx.site;
  const logo = ctx.asset(business.logo);
  return (
    <a className="brand" href={ctx.pathUrl(pagePath(ctx.site, ctx.locale, ""))}>
      {logo ? <img src={logo.src} width={logo.width} height={logo.height} alt={business.name} /> : <span>{business.name}</span>}
    </a>
  );
}

function NavLinks({ ctx }: { ctx: RenderContext }) {
  return (
    <ul>
      {ctx.site.pages
        .filter((p) => p.inNav)
        .map((p) => (
          <li key={p.id}>
            <a href={ctx.pageUrl(p.id)} aria-current={ctx.page?.id === p.id ? "page" : undefined}>
              {ctx.t(p.navLabel)}
            </a>
          </li>
        ))}
    </ul>
  );
}

function Languages({ ctx }: { ctx: RenderContext }) {
  if (ctx.site.locales.list.length < 2) return null;
  return (
    <div className="langs">
      {ctx.site.locales.list.map((loc) => (
        <a key={loc} lang={loc} hrefLang={loc} aria-current={loc === ctx.locale ? "true" : undefined} href={ctx.pathUrl(pagePath(ctx.site, loc, slugOf(ctx)))}>
          {LOCALE_NAMES[loc] ?? loc}
        </a>
      ))}
    </div>
  );
}

/**
 * Roughly how many pixels the name, the menu, the languages and the button need side by side. Letters are
 * counted without the marks above and below them, so that Hindi is not taken for longer than it is.
 */
function headerWidth(ctx: RenderContext, cta: string): number {
  const letters = (text: string) => text.replace(/\p{M}/gu, "").length;
  const labels = ctx.site.pages.filter((p) => p.inNav).map((p) => ctx.t(p.navLabel));
  const languages = ctx.site.locales.list.length > 1 ? ctx.site.locales.list.map((loc) => LOCALE_NAMES[loc] ?? loc) : [];
  const name = ctx.site.business.logo ? 14 : letters(ctx.site.business.name);
  const sum = (list: string[], perLetter: number, gap: number) => list.reduce((all, text) => all + letters(text) * perLetter + gap, 0);
  return name * 11.5 + sum(labels, 8.2, 18) + sum(languages, 7.6, 12) + (cta ? letters(cta) * 9 + 55 : 0) + 60;
}

export function Header({ ctx }: { ctx: RenderContext }) {
  const { header, business } = ctx.site;
  const cta = header.variant === "minimal" ? undefined : header.cta;
  // The pill is judged on a small computer screen; the studio design has wider pages than the others.
  const room = header.variant === "pill" ? 900 : ctx.site.theme.backdrop === "studio" ? 1250 : 1190;
  return (
    <header className={`site-header header-${header.variant}${headerWidth(ctx, ctx.t(cta?.label ?? "")) > room ? " header-long" : ""}`}>
      {header.variant === "bar" ? (
        <div className="topbar">
          <div className="wrap">
            <span>{business.phone ? <a href={ctx.telUrl()}>{business.phone}</a> : <Placeholder ctx={ctx} k="addPhone" />}</span>
            <span>{business.email ? <a href={`mailto:${business.email}`}>{business.email}</a> : null}</span>
          </div>
        </div>
      ) : null}
      <div className="wrap header-row">
        <Brand ctx={ctx} />
        <nav className="nav-wide" aria-label={ctx.ui("pages")}>
          <NavLinks ctx={ctx} />
        </nav>
        <div className="header-tools">
          <Languages ctx={ctx} />
          <Button ctx={ctx} link={cta} />
          <details className="nav-mobile">
            <summary>{ctx.ui("menu")}</summary>
            <nav aria-label={ctx.ui("menu")}>
              <NavLinks ctx={ctx} />
              <Button ctx={ctx} link={cta} />
              <Languages ctx={ctx} />
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

export function Footer({ ctx, year }: { ctx: RenderContext; year: number }) {
  const { footer, business } = ctx.site;
  const social = Object.entries(business.social).filter(([, url]) => url);
  const socialList = social.length ? (
    <ul className="social">
      {social.map(([name, url]) => (
        <li key={name}>
          <a href={url} target="_blank" rel="noopener noreferrer">
            {name === "x" ? "X" : name.charAt(0).toUpperCase() + name.slice(1)}
          </a>
        </li>
      ))}
    </ul>
  ) : null;
  const legal = (
    <p className="legal">
      <span>
        © {year} {business.name}. {ctx.ui("rights")} {ctx.t(footer.note)}
      </span>
      {ctx.site.pages.some((p) => p.id === "privacy") ? (
        <>
          {" "}
          <a href={ctx.pageUrl("privacy")}>{ctx.ui("legalPrivacy")}</a>
        </>
      ) : null}
      {ctx.site.pages.some((p) => p.id === "refunds") ? (
        <>
          {" "}
          <a href={ctx.pageUrl("refunds")}>{ctx.ui("ruleTitle")}</a>
        </>
      ) : null}
      {ctx.site.pages.some((p) => p.id === "terms") ? (
        <>
          {" "}
          <a href={ctx.pageUrl("terms")}>{ctx.locale === "hi" ? "नियम और शर्तें" : "Terms and Conditions"}</a>
        </>
      ) : null}
      {ctx.site.server?.modules.includes("reviews") ? (
        <>
          {" "}
          {/* A form, like the other ways into a server page: the address is answered by the server, so it is not a file to check. */}
          <form className="to-server" action={ctx.pathUrl("reviews")} method="get">
            <input type="hidden" name="lang" value={ctx.locale} />
            <button type="submit">{ctx.ui("reviewsTitle")}</button>
          </form>
        </>
      ) : null}
    </p>
  );
  if (footer.variant === "compact") {
    return (
      <footer className="site-footer footer-compact">
        <div className="wrap">
          {legal}
          {socialList}
        </div>
      </footer>
    );
  }
  if (footer.variant === "centered") {
    return (
      <footer className="site-footer footer-centered">
        <div className="wrap">
          <Brand ctx={ctx} />
          <nav aria-label={ctx.ui("footerNav")}>
            <NavLinks ctx={ctx} />
          </nav>
          {socialList}
          {legal}
        </div>
      </footer>
    );
  }
  // A website that shows openable designs (an agency) also lists its services and design types.
  const demoTypes = ctx.site.content.works.some((w) => w.url) ? [...new Set(ctx.site.content.works.filter((w) => w.url).map((w) => ctx.t(w.category)))].filter(Boolean) : [];
  return (
    <footer className={footer.variant === "solid" ? "site-footer footer-columns footer-solid" : "site-footer footer-columns"}>
      <div className="wrap">
        <div className="cols">
          <div>
            <Brand ctx={ctx} />
            <p>{ctx.t(business.tagline)}</p>
          </div>
          <nav aria-label={ctx.ui("footerNav")}>
            <h2>{ctx.ui("pages")}</h2>
            <NavLinks ctx={ctx} />
          </nav>
          {demoTypes.length ? (
            <>
              <div>
                <h2>{ctx.locale === "hi" ? "सेवाएँ" : "Services"}</h2>
                <ul>
                  {ctx.site.content.services.map((s) => (
                    <li key={s.id}>{ctx.t(s.name)}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h2>{ctx.locale === "hi" ? "डेमो के प्रकार" : "Demo types"}</h2>
                <ul>
                  {demoTypes.map((type) => (
                    <li key={type}>{type}</li>
                  ))}
                </ul>
              </div>
            </>
          ) : null}
          <div>
            <h2>{ctx.ui("contact")}</h2>
            <p>{business.phone ? <a href={ctx.telUrl()}>{business.phone}</a> : <Placeholder ctx={ctx} k="addPhone" />}</p>
            {business.email ? (
              <p>
                <a href={`mailto:${business.email}`}>{business.email}</a>
              </p>
            ) : null}
            <p>{addressLine(ctx.t(business.address), business.city)}</p>
            {socialList}
          </div>
        </div>
        {legal}
      </div>
    </footer>
  );
}

/** Floating actions: WhatsApp everywhere; on a phone also a bar with Call and Map. Nothing needs a script. */
export function WhatsAppFloat({ ctx }: { ctx: RenderContext }) {
  if (!ctx.site.features.whatsappButton) return null;
  const { phone, mapUrl } = ctx.site.business;
  const hasWhatsApp = Boolean(digitsForWhatsApp(ctx.site.business.whatsapp));
  if (!hasWhatsApp && !phone && !mapUrl) return null;
  return (
    <aside className="quick" aria-label={ctx.ui("whatsapp")}>
      {phone ? (
        <a className="quick-call" href={ctx.telUrl()}>
          {ctx.ui("call")}
        </a>
      ) : null}
      {hasWhatsApp ? (
        <a className="wa-float" href={ctx.whatsappUrl()} target="_blank" rel="noopener noreferrer">
          {ctx.ui("whatsapp")}
        </a>
      ) : null}
      {mapUrl ? (
        <a className="quick-map" href={mapUrl} target="_blank" rel="noopener noreferrer" aria-label={ctx.ui("directions")}>
          {ctx.ui("map")}
        </a>
      ) : null}
    </aside>
  );
}
