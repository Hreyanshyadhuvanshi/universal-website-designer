/** Calendar days at the business, and the one-line text check shared by the public request forms. */
import { dateFormat } from "../formats";
import { z } from "zod";
import type { AppContext } from "./app";
import { formatPrice } from "../regions";
import { noControls } from "./security";

const DAY = 86_400_000;

export const oneLine = (max: number) => z.string().trim().max(max).refine(noControls).refine((v) => !/[\r\n]/.test(v));

/** The calendar day at the business, as yyyy-mm-dd. */
export const today = (app: AppContext) => dateFormat("en-CA", { timeZone: app.config.env.DISPLAY_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(app.now());
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && addDays(value, 0) === value;
}

/** A time of day as a time field sends it. */
export const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export const formatDay = (date: string, locale = "en") => dateFormat(`${locale}-IN`, { dateStyle: "medium", timeZone: "UTC" }).format(Date.parse(`${date}T00:00:00Z`));
export const formatMoment = (app: AppContext, at: number) => dateFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: app.config.env.DISPLAY_TIME_ZONE }).format(at);

/** An amount held in the smallest unit (paise or cents) as people read it, for example "₹500" or "$19.99"; the country decides how the number is written (India when none is given). */
export const formatMoney = (amount: number, currency: string, locale = "en", country = "IN") => formatPrice(amount / 100, currency, locale, country);
