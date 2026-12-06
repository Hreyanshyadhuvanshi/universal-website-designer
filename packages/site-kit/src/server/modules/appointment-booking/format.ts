/** Days and times as people read them. `minutes` count from midnight at the business. */
export const formatTime = (minutes: number, locale = "en") => new Intl.DateTimeFormat(`${locale}-IN`, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(minutes * 60_000);
export const formatDate = (date: string, locale = "en") => new Intl.DateTimeFormat(`${locale}-IN`, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${date}T00:00:00Z`));
export const shortDate = (date: string, locale: string) => new Intl.DateTimeFormat(`${locale}-IN`, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(Date.parse(`${date}T00:00:00Z`));
