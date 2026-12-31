/**
 * Which times are free. Pure rules, no database: all times are the business's own wall
 * clock, kept as a calendar day and minutes after midnight.
 */
import { dateFormat } from "../../../formats";
import type { Booking } from "../../../schema";

export type Offer = Booking["services"][number];
export type Person = Booking["people"][number];
/** Time somebody is already busy: from the start until the end of the gap after it */
export interface Busy {
  person: string;
  date: string;
  start: number;
  until: number;
}

export const toMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
export const toClock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
/** 0 is Sunday */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
/** One number for a day and a time on the business's clock, for comparing across midnight */
export const moment = (date: string, minutes: number) => Date.parse(`${date}T00:00:00Z`) / 60_000 + minutes;

/** The present moment on the business's clock. */
export function wallClock(timeZone: string, now: number): { date: string; minutes: number } {
  const parts = Object.fromEntries(dateFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

export const offerOf = (setup: Booking, service: string) => setup.services.find((o) => o.service === service);
export const offers = (person: Person, service: string) => !person.services.length || person.services.includes(service);
export const peopleFor = (setup: Booking, service: string) => setup.people.filter((p) => p.hours.length && offers(p, service));
export const closedOn = (setup: Booking, person: string, date: string) => setup.closed.find((c) => (!c.person || c.person === person) && c.from <= date && date <= c.to);
export const hoursOn = (person: Person, date: string) => person.hours.filter((h) => h.day === weekday(date)).sort((a, b) => a.from.localeCompare(b.from));

export const overlaps = (busy: Busy, person: string, date: string, start: number, until: number) => busy.person === person && busy.date === date && start < busy.until && busy.start < until;

/**
 * Start times that are free on one day, each with the people who could take it. The
 * appointment itself must end within working hours; the gap after it may run past them.
 */
export function freeTimes(setup: Booking, offer: Offer, people: Person[], date: string, busy: Busy[], earliest: number): Map<number, string[]> {
  const free = new Map<number, string[]>();
  for (const person of people) {
    if (closedOn(setup, person.id, date)) continue;
    for (const range of hoursOn(person, date)) {
      for (let start = toMinutes(range.from); start + offer.minutes <= toMinutes(range.to); start += setup.stepMinutes) {
        if (moment(date, start) < earliest) continue;
        if (busy.some((b) => overlaps(b, person.id, date, start, start + offer.minutes + offer.buffer))) continue;
        free.set(start, [...(free.get(start) ?? []), person.id]);
      }
    }
  }
  return new Map([...free].sort((a, b) => a[0] - b[0]));
}

/** Whoever has the fewest appointments that day comes first, so that work is shared. */
export const byLoad = (people: string[], date: string, busy: Busy[]) => {
  const load = (id: string) => busy.filter((b) => b.person === id && b.date === date).length;
  return [...people].sort((a, b) => load(a) - load(b));
};
