/**
 * The language of the admin screens.
 *
 * The screens are written in English. A finished admin page is translated here, text by text, from a phrase table of
 * the chosen language (`staff-es.ts`, `staff-fr.ts`, `staff-hi.ts`): a text that has no phrase stays English, so a missing phrase is never
 * an error. Names and messages typed by customers are never in the table, so they are never changed.
 *
 * A phrase is the English text. `{}` stands for a part that changes (a number, a name); the translation writes it as
 * `{1}`, `{2}` in the order of the English text, so that the parts can change places.
 */
import type { AppContext } from "./app";
import { cookieName, type AppRequest } from "./http";
import { STAFF_ES } from "./staff-es";
import { STAFF_FR } from "./staff-fr";
import { STAFF_HI } from "./staff-hi";

const PACKS: Record<string, Record<string, string>> = { es: STAFF_ES, fr: STAFF_FR, hi: STAFF_HI };
/** Languages the admin screens exist in (English is the original) */
export const STAFF_LANGUAGES = ["en", ...Object.keys(PACKS)];
export const STAFF_LANGUAGE_NAMES: Record<string, string> = { en: "English", es: "Español", fr: "Français", hi: "हिन्दी" };
export const STAFF_COOKIE = "staff_lang";

/** Set by the tests to learn which texts no phrase covers */
export const staffProbe: { seen?: (text: string) => void } = {};

export const staffLocale = (app: AppContext, request: Pick<AppRequest, "cookies" | "secure">): string => {
  const chosen = request.cookies[cookieName(STAFF_COOKIE, request.secure)] ?? "";
  if (STAFF_LANGUAGES.includes(chosen)) return chosen;
  const set = app.config.env.STAFF_LANGUAGE;
  if (typeof set === "string" && STAFF_LANGUAGES.includes(set)) return set;
  const main = app.website.current().locales.default;
  return STAFF_LANGUAGES.includes(main) ? main : "en";
};

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const decodeHtml = (text: string) =>
  text
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

interface Index {
  exact: Map<string, string>;
  patterns: { regex: RegExp; to: string }[];
}
const indexes = new Map<string, Index>();
const indexOf = (locale: string): Index | undefined => {
  const pack = PACKS[locale];
  if (!pack) return undefined;
  let index = indexes.get(locale);
  if (!index) {
    index = { exact: new Map(), patterns: [] };
    for (const [from, to] of Object.entries(pack)) {
      if (from.includes("{}")) {
        const source = from
          .split("{}")
          .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
          .join("(.+?)");
        index.patterns.push({ regex: new RegExp(`^${source}$`, "s"), to });
      } else index.exact.set(from, to);
    }
    // The longer the fixed part of a pattern, the more exact it is.
    index.patterns.sort((a, b) => b.regex.source.length - a.regex.source.length);
    indexes.set(locale, index);
  }
  return index;
};

/** Names of days and months in the dates the screens write (3 Dec 2026, Fri, 4 Dec …) */
const DATE_WORDS: Record<string, Record<string, string>> = {
  es: { Mon: "lun", Tue: "mar", Wed: "mié", Thu: "jue", Fri: "vie", Sat: "sáb", Sun: "dom", Jan: "ene", Feb: "feb", Mar: "mar", Apr: "abr", May: "may", Jun: "jun", Jul: "jul", Aug: "ago", Sep: "sep", Oct: "oct", Nov: "nov", Dec: "dic" },
  fr: { Mon: "lun.", Tue: "mar.", Wed: "mer.", Thu: "jeu.", Fri: "ven.", Sat: "sam.", Sun: "dim.", Jan: "janv.", Feb: "févr.", Mar: "mars", Apr: "avr.", May: "mai", Jun: "juin", Jul: "juil.", Aug: "août", Sep: "sept.", Oct: "oct.", Nov: "nov.", Dec: "déc." },
  hi: { Mon: "सोम", Tue: "मंगल", Wed: "बुध", Thu: "गुरु", Fri: "शुक्र", Sat: "शनि", Sun: "रवि", Jan: "जनवरी", Feb: "फ़रवरी", Mar: "मार्च", Apr: "अप्रैल", May: "मई", Jun: "जून", Jul: "जुलाई", Aug: "अगस्त", Sep: "सितंबर", Oct: "अक्टूबर", Nov: "नवंबर", Dec: "दिसंबर" },
};
const MONTHS = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";
const DAYS = "Mon|Tue|Wed|Thu|Fri|Sat|Sun";
const DATE_LIKE = new RegExp(`\\b\\d{1,2} (?:${MONTHS})\\b|^(?:${DAYS}),`);
const DATE_WORD = new RegExp(`\\b(?:${DAYS}|${MONTHS})\\b`, "g");
/** The same date with the names of the language, or undefined when the text is no date */
function dateText(locale: string, text: string): string | undefined {
  const words = DATE_WORDS[locale];
  if (!words || !DATE_LIKE.test(text)) return undefined;
  return text.replace(DATE_WORD, (word) => words[word] ?? word);
}

/** The translation of one text, or undefined when the table has none */
export function staffPhrase(locale: string, text: string): string | undefined {
  const index = indexOf(locale);
  if (!index) return undefined;
  const found = index.exact.get(text);
  if (found !== undefined) return found;
  for (const { regex, to } of index.patterns) {
    const match = regex.exec(text);
    // The changing parts are translated too where they can be ("Orders" in a page title), and left as they are otherwise.
    if (match) return to.replace(/\{(\d+)\}/g, (_, n: string) => staffPhrase(locale, match[Number(n)] ?? "") ?? match[Number(n)] ?? "");
  }
  return dateText(locale, text);
}

const SKIPPED = new Set(["style", "script", "textarea", "pre", "code"]);
// A WhatsApp wording shown in the language it is written for (class "words") stays as it is.
const ATTRIBUTES = /(\s(?:title|placeholder|aria-label|alt)=")([^"]*)(")/g;

function text(locale: string, raw: string): string {
  const decoded = decodeHtml(raw).replace(/\s+/g, " ").trim();
  if (!decoded || !/\p{L}/u.test(decoded)) return raw;
  const found = staffPhrase(locale, decoded);
  if (found === undefined) {
    staffProbe.seen?.(decoded);
    return raw;
  }
  const lead = /^\s*/.exec(raw)?.[0] ?? "";
  const trail = /\s*$/.exec(raw)?.[0] ?? "";
  return lead + escapeHtml(found) + trail;
}

/** An admin page in the chosen language; English (or a language with no table) is returned as it is */
export function translateStaff(markup: string, locale: string): string {
  if (!indexOf(locale)) return markup;
  let out = "";
  let skipping = "";
  for (const part of markup.match(/<!--[\s\S]*?-->|<[^>]*>|[^<]+/g) ?? []) {
    if (part.startsWith("<!--")) out += part;
    else if (part.startsWith("<")) {
      const name = /^<\/?([a-zA-Z][\w-]*)/.exec(part)?.[1]?.toLowerCase() ?? "";
      if (skipping) {
        if (part.startsWith("</") && name === skipping) skipping = "";
      } else if (!part.startsWith("</") && (SKIPPED.has(name) || part.includes('class="words"')) && !part.endsWith("/>")) skipping = name;
      out += skipping || part.startsWith("</") ? part : part.replace(ATTRIBUTES, (_all, open: string, value: string, close: string) => open + text(locale, value).replace(/"/g, "&quot;") + close);
    } else out += skipping ? part : text(locale, part);
  }
  return out;
}
