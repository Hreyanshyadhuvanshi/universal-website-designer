/** Design tokens: turns a theme object into CSS custom properties. */
import type { FontId, Theme } from "./schema";

export interface FontInfo {
  family: string;
  fallback: "sans-serif" | "serif";
  /** Width of ordinary English text against Arial, in percent: regular, bold (measured in Chrome) */
  width: [number, number];
}

export const FONTS: Record<FontId, FontInfo> = {
  inter: { family: "Inter Variable", fallback: "sans-serif", width: [106.8, 101.8] },
  manrope: { family: "Manrope Variable", fallback: "sans-serif", width: [102, 99.7] },
  "dm-sans": { family: "DM Sans Variable", fallback: "sans-serif", width: [103.7, 101.6] },
  "playfair-display": { family: "Playfair Display Variable", fallback: "serif", width: [100.4, 95.2] },
  fraunces: { family: "Fraunces Variable", fallback: "serif", width: [103.9, 102.5] },
  lora: { family: "Lora Variable", fallback: "serif", width: [104.3, 99.3] },
  "space-grotesk": { family: "Space Grotesk Variable", fallback: "sans-serif", width: [109.1, 101.5] },
  oswald: { family: "Oswald Variable", fallback: "sans-serif", width: [80.9, 85.3] },
};

const DEVANAGARI = "Noto Sans Devanagari Variable";

function fontStack(id: FontId): string {
  const f = FONTS[id];
  return `"${f.family}", "${f.family} Fallback", "${DEVANAGARI}", "Devanagari Fallback", system-ui, ${f.fallback}`;
}

/** The same for Hindi on Windows, measured on the Hindi words of the interface. Android's own Hindi font is the real one already. */
const HINDI = [["100 500", "", 91.9], ["600 900", " Bold", 91]].map(([weight, bold, width]) => `@font-face{font-family:"Devanagari Fallback";font-weight:${weight};src:local("Nirmala UI${bold}");size-adjust:${width}%}`);

/** The phone's own font at the width of the real one, so that lines do not break anew when the real one arrives. */
export function fallbackFaces(theme: Theme): string {
  const face = (family: string, weight: string, bold: string, width: number) =>
    `@font-face{font-family:"${family} Fallback";font-weight:${weight};src:local("Arial${bold}"),local("Roboto${bold}");size-adjust:${width}%;unicode-range:U+20-7E,U+A0-FF,U+2013-2026}`;
  return [...new Set([theme.fonts.heading, theme.fonts.body, ...(theme.fonts.accent ? [theme.fonts.accent] : [])])]
    .map((id) => FONTS[id])
    .map((f) => face(f.family, "100 500", "", f.width[0]) + face(f.family, "600 900", " Bold", f.width[1]))
    .concat(HINDI)
    .join("");
}

export function relativeLuminance(hex: string): number {
  const channel = (i: number) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export function mix(a: string, b: string, weight: number): string {
  const part = (i: number) => {
    const v = Number.parseInt(a.slice(i, i + 2), 16) * (1 - weight) + Number.parseInt(b.slice(i, i + 2), 16) * weight;
    return Math.round(v).toString(16).padStart(2, "0");
  };
  return `#${part(1)}${part(3)}${part(5)}`;
}

/** Adjust a colour until it reads on the given background (WCAG AA by default). */
export function readableOn(color: string, background: string, ratio = 4.5): string {
  const target = relativeLuminance(background) > 0.4 ? "#000000" : "#ffffff";
  for (let step = 0; step <= 20; step++) {
    const candidate = mix(color, target, step / 20);
    if (contrastRatio(candidate, background) >= ratio) return candidate;
  }
  return target;
}

export function bestTextOn(background: string): "#ffffff" | "#111111" {
  return contrastRatio("#ffffff", background) >= contrastRatio("#111111", background) ? "#ffffff" : "#111111";
}

/** Apply a customer's brand colour to a theme while keeping text readable. */
export function withBrandColors(theme: Theme, brand: { primary?: string; accent?: string }): Theme {
  const colors = { ...theme.colors };
  if (brand.primary) {
    colors.primary = brand.primary.toLowerCase();
    colors.onPrimary = bestTextOn(colors.primary);
    if (contrastRatio(colors.onPrimary, colors.primary) < 4.5) colors.primary = readableOn(colors.primary, colors.onPrimary);
  }
  if (brand.accent) colors.accent = brand.accent.toLowerCase();
  return { ...theme, colors };
}

export function themeCss(theme: Theme): string {
  const c = theme.colors;
  const space = { compact: "clamp(2.75rem, 6vw, 4.5rem)", comfortable: "clamp(3.25rem, 6.5vw, 5.25rem)", airy: "clamp(4rem, 8vw, 7rem)" }[theme.density];
  const shadow = {
    none: "none",
    soft: "0 1px 2px rgb(0 0 0 / .05), 0 10px 30px -14px rgb(0 0 0 / .22)",
    strong: "0 2px 4px rgb(0 0 0 / .1), 0 24px 50px -20px rgb(0 0 0 / .45)",
  }[theme.shadow];
  const buttonRadius = { rounded: `${theme.radius}px`, pill: "999px", square: "0px" }[theme.buttons];
  // Link and eyebrow colours must stay readable even when the brand colour is light.
  const link = readableOn(c.primary, c.surface);
  const linkOnBg = readableOn(link, c.bg);
  const muted = readableOn(readableOn(c.muted, c.surface), c.bg);
  const vars: Record<string, string> = {
    "--bg": c.bg,
    "--surface": c.surface,
    "--text": c.text,
    "--muted": muted,
    "--primary": c.primary,
    "--on-primary": c.onPrimary,
    "--link": linkOnBg,
    "--accent": c.accent,
    "--on-accent": bestTextOn(c.accent),
    "--accent-on-primary": readableOn(c.accent, c.primary),
    "--border": c.border,
    "--font-heading": fontStack(theme.fonts.heading),
    "--font-body": fontStack(theme.fonts.body),
    ...(theme.fonts.accent && { "--font-accent": fontStack(theme.fonts.accent) }),
    "--radius": `${theme.radius}px`,
    "--radius-button": buttonRadius,
    "--shadow": shadow,
    "--space": space,
    "--heading-weight": String(theme.headingWeight),
    "--heading-case": theme.headingCase,
  };
  const body = Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
  return `:root{${body};color-scheme:${theme.mode}}`;
}
