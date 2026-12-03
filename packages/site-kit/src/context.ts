/** Rendering context shared by the layout and all section components. */
import { isUntranslated, pick, type UiKey, ui } from "./i18n";
import type { Asset, LText, Link, Page, Section, SiteConfig } from "./schema";

export interface ResolvedImage {
  src: string;
  srcSet?: string;
  width: number;
  height: number;
  alt: string;
  cutout: boolean;
}

export interface RenderContext {
  site: SiteConfig;
  locale: string;
  page: Page | null;
  /** Path of the current page, e.g. "" or "hi/contact/" */
  path: string;
  t: (value: LText | undefined) => string;
  ui: (key: UiKey) => string;
  /** URL of another page (by id) in the current locale */
  pageUrl: (pageId: string, locale?: string) => string;
  pathUrl: (path: string) => string;
  asset: (key: string | undefined) => ResolvedImage | null;
  file: (publicPath: string) => string;
  link: (link: Link | undefined) => { href: string; label: string; external: boolean } | null;
  whatsappUrl: (text?: string) => string;
  telUrl: () => string;
}

/** A page of its own that a section adds for each of its items, such as one per property. */
export interface DetailPage {
  /** Address below the language folder, such as "property/sample-flat" */
  slug: string;
  image: string;
  title: (ctx: RenderContext) => string;
  description: (ctx: RenderContext) => string;
  render: (ctx: RenderContext) => React.ReactNode;
}

export interface SectionDef {
  type: string;
  version: string;
  description: string;
  variants: readonly string[];
  css: string;
  /** Return false to leave the section out (for example no testimonials supplied). */
  hasContent?: (site: SiteConfig, section: Section) => boolean;
  render: (ctx: RenderContext, section: Section) => React.ReactNode;
  /** Pages added to a website that uses this section */
  details?: (site: SiteConfig) => DetailPage[];
}

export function digitsForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return digits;
}

export function pagePath(site: SiteConfig, locale: string, slug: string): string {
  const parts = [locale === site.locales.default ? "" : locale, slug].filter(Boolean);
  return parts.length ? `${parts.join("/")}/` : "";
}

/** Address line without repeating a city or region that the street text already contains. */
export function addressLine(street: string, ...parts: string[]): string {
  const lower = street.toLowerCase();
  return [street, ...parts.filter((p) => p && !lower.includes(p.toLowerCase()))].filter(Boolean).join(", ");
}

/** The address of the page being shown, without the language folder and the closing slash. */
export const slugOf = (ctx: RenderContext) => (ctx.locale === ctx.site.locales.default ? ctx.path : ctx.path.slice(ctx.locale.length + 1)).replace(/\/$/, "");

export function createContext(site: SiteConfig, locale: string, page: Page | null, path: string, root: string): RenderContext {
  const fallback = site.locales.default;
  const t = (value: LText | undefined) => pick(value, locale, fallback);
  const file = (publicPath: string) => `${root}${publicPath}`;
  const pathUrl = (p: string) => `${root}${p}` || "./";
  const pageUrl = (pageId: string, loc = locale) => {
    const target = site.pages.find((p) => p.id === pageId);
    return pathUrl(pagePath(site, loc, target?.slug ?? ""));
  };
  const whatsappUrl = (text?: string) => {
    const number = digitsForWhatsApp(site.business.whatsapp);
    return number ? `https://wa.me/${number}?text=${encodeURIComponent(text ?? ui(locale, "waText"))}` : "";
  };
  const telUrl = () => (site.business.phone ? `tel:${site.business.phone.replace(/[^\d+]/g, "")}` : "");
  const asset = (key: string | undefined): ResolvedImage | null => {
    const a: Asset | undefined = key ? site.assets[key] : undefined;
    if (!a) return null;
    const srcSet = a.variants.length ? a.variants.map((v) => `${file(v.src)} ${v.width}w`).join(", ") : undefined;
    return { src: file(a.src), srcSet, width: a.width, height: a.height, alt: pick(a.alt, locale, fallback), cutout: a.cutout };
  };
  const link: RenderContext["link"] = (l) => {
    if (!l) return null;
    const label = t(l.label);
    if (l.href.startsWith("page:")) return { href: pageUrl(l.href.slice(5)), label, external: false };
    if (l.href === "call") return telUrl() ? { href: telUrl(), label, external: false } : null;
    if (l.href === "whatsapp") return whatsappUrl() ? { href: whatsappUrl(), label, external: true } : null;
    if (l.href === "email") return site.business.email ? { href: `mailto:${site.business.email}`, label, external: false } : null;
    return { href: l.href, label, external: true };
  };
  return { site, locale, page, path, t, ui: (key) => ui(locale, key), pageUrl, pathUrl, asset, file, link, whatsappUrl, telUrl };
}

export { isUntranslated };
