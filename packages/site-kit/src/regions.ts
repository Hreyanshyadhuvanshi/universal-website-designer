/**
 * What depends on the country and the money of a website: how numbers and money are written, and the
 * postal codes a delivery address may have. Pure functions; no server needed.
 */
import { numberFormat } from "./formats";

/** The country as a two letter upper case code, or "" when it is not one. */
export const regionOf = (country: string): string => (/^[A-Za-z]{2}$/.test(country.trim()) ? country.trim().toUpperCase() : "");

/** A language tag for numbers, money and dates: the language with the country, when the browser knows both. */
export function numberLocale(locale: string, country = "IN"): string {
  const region = regionOf(country);
  if (!region) return locale;
  const tag = `${locale}-${region}`;
  try {
    return Intl.NumberFormat.supportedLocalesOf(tag).length ? tag : locale;
  } catch {
    return locale;
  }
}

/** An amount in whole units of the currency, with at most two decimals, as people read it, for example "₹500" or "$19.99". */
export function formatPrice(amount: number, currency: string, locale = "en", country = "IN"): string {
  const whole = Math.round(amount * 100) % 100 === 0;
  return numberFormat(numberLocale(locale, country), { style: "currency", currency, minimumFractionDigits: whole ? 0 : 2 }).format(amount);
}

export interface PostalRule {
  /** pin: "PIN code"; postal: "Postal code" (or ZIP code) */
  label: "pin" | "postal";
  pattern: RegExp;
  /** The address needs one */
  required: boolean;
  maxLength: number;
}

const GENERIC = /^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/;
const RULES: Record<string, RegExp> = {
  IN: /^\d{6}$/,
  US: /^\d{5}(-\d{4})?$/,
  CA: /^[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d$/,
  GB: /^[A-Za-z]{1,2}\d[A-Za-z\d]? ?\d[A-Za-z]{2}$/,
  NL: /^\d{4} ?[A-Za-z]{2}$/,
  BR: /^\d{5}-?\d{3}$/,
  JP: /^\d{3}-?\d{4}$/,
  PL: /^\d{2}-\d{3}$/,
  PT: /^\d{4}-\d{3}$/,
  SE: /^\d{3} ?\d{2}$/,
  CZ: /^\d{3} ?\d{2}$/,
  IE: /^[A-Za-z]\d[\dWw] ?[A-Za-z\d]{4}$/,
};
for (const code of ["DE", "FR", "ES", "IT", "MX", "TR", "TH", "MY", "ID", "KR", "FI", "EG", "PK", "LK", "NP", "UA", "RU"]) RULES[code] = /^\d{5}$/;
for (const code of ["AU", "NZ", "CH", "AT", "BE", "DK", "NO", "HU", "BD", "ZA", "SG", "PH", "VN", "SA", "BG", "LU"]) RULES[code] = /^\d{4,6}$/;
/** Countries where addresses have no postal code (or it is rarely used) */
const NONE = new Set(["AE", "HK", "QA", "KE", "NG", "GH", "ZW", "TZ", "UG", "BS", "FJ", "PA"]);

export function postalRule(country: string): PostalRule {
  const region = regionOf(country);
  if (region && NONE.has(region)) return { label: "postal", pattern: GENERIC, required: false, maxLength: 12 };
  const known = region ? RULES[region] : undefined;
  return { label: region === "IN" ? "pin" : "postal", pattern: known ?? GENERIC, required: !!known, maxLength: region === "IN" ? 6 : 12 };
}

/** True when the text is a postal code this country allows (empty is allowed where none is needed) */
export function postalOk(country: string, text: string): boolean {
  const rule = postalRule(country);
  const value = text.trim();
  if (!value) return !rule.required;
  return rule.pattern.test(value);
}

/** A made-up postal code the country accepts; the automatic checks use it to fill the address form */
export function postalSample(country: string): string {
  return ["560001", "94105", "12345", "SW1A 1AA", "K1A 0B1", "1234 AB", "123-4567", "12-345", "1234-567", "123 45", "A65 F4E2", "1234"].find((code) => postalOk(country, code)) ?? "";
}
