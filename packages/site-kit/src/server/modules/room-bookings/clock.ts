/**
 * Days and times as people read them, and the business's own clock. Minutes count from
 * midnight at the business; a day is a calendar date such as 2026-12-25.
 */
export const formatTime = (minutes: number, locale = "en") => new Intl.DateTimeFormat(`${locale}-IN`, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(minutes * 60_000);
export const formatDate = (date: string, locale = "en") => new Intl.DateTimeFormat(`${locale}-IN`, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${date}T00:00:00Z`));
export const shortDate = (date: string, locale: string) => new Intl.DateTimeFormat(`${locale}-IN`, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(Date.parse(`${date}T00:00:00Z`));

export const toMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
export const toClock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
/** 0 is Sunday */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
/** One number for a day and a time on the business's clock, for comparing across midnight */
export const moment = (date: string, minutes: number) => Date.parse(`${date}T00:00:00Z`) / 60_000 + minutes;

/** The present moment on the business's clock. */
export function wallClock(timeZone: string, now: number): { date: string; minutes: number } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** The nights from `checkIn` up to `checkOut`: a stay from the 4th to the 6th is two nights. */
export const nightsBetween = (checkIn: string, checkOut: string) => Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000);
/** A stay as people say it: "Fri, 4 Dec 2026 – Sun, 6 Dec 2026". */
export const formatStay = (checkIn: string, checkOut: string, locale = "en") => `${formatDate(checkIn, locale)} – ${formatDate(checkOut, locale)}`;
