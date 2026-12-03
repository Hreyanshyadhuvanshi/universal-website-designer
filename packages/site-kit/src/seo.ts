/** Search engine metadata. Only information supplied by the customer is emitted. */
import { pagePath, type RenderContext } from "./context";
import type { SiteConfig } from "./schema";

export function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function truncate(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 40))}…`;
}

export function absoluteUrl(site: SiteConfig, path: string): string {
  return site.seo.siteUrl ? `${site.seo.siteUrl.replace(/\/+$/, "")}/${path}` : "";
}

export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function businessJsonLd(ctx: RenderContext): Record<string, unknown> {
  const { site } = ctx;
  const b = site.business;
  const data: Record<string, unknown> = { "@context": "https://schema.org", "@type": site.seo.schemaType, name: b.name };
  const description = ctx.t(b.description);
  if (description) data.description = description;
  if (b.phone) data.telephone = b.phone;
  if (b.email) data.email = b.email;
  const street = ctx.t(b.address);
  if (street || b.city) {
    data.address = {
      "@type": "PostalAddress",
      ...(street && { streetAddress: street }),
      ...(b.city && { addressLocality: b.city }),
      ...(b.region && { addressRegion: b.region }),
      ...(b.postalCode && { postalCode: b.postalCode }),
      addressCountry: b.country,
    };
  }
  const url = absoluteUrl(site, "");
  if (url) data.url = url;
  if (b.mapUrl) data.hasMap = b.mapUrl;
  const sameAs = Object.values(b.social).filter(Boolean);
  if (sameAs.length) data.sameAs = sameAs;
  return data;
}

export function sitemapXml(site: SiteConfig, entries: { slug: string }[]): string {
  const urls = entries.flatMap(({ slug }) =>
    site.locales.list.map((locale) => {
      const alternates =
        site.locales.list.length > 1
          ? site.locales.list.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${escapeXml(absoluteUrl(site, pagePath(site, l, slug)))}"/>`).join("")
          : "";
      return `<url><loc>${escapeXml(absoluteUrl(site, pagePath(site, locale, slug)))}</loc>${alternates}</url>`;
    }),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
}

export function robotsTxt(site: SiteConfig): string {
  const sitemap = absoluteUrl(site, "sitemap.xml");
  return `User-agent: *\nAllow: /\n${sitemap ? `\nSitemap: ${sitemap}\n` : ""}`;
}
