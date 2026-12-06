/**
 * Which tables a party can be given, and at which times. Pure rules, no database. Every
 * table is one numbered unit of a kind ("Table for two", number 3); a party gets the smallest
 * free table that holds it, and keeps it for the stay.
 */
import type { Tables } from "../../../schema";
import { moment, toMinutes, weekday } from "./clock";

type Kind = Tables["tables"][number];

export interface Unit {
  kind: Kind;
  unit: number;
}

export interface Busy {
  table_id: string;
  unit: number;
  start: number;
  until: number;
}

export const kindOf = (setup: Tables, id: string) => setup.tables.find((k) => k.id === id);

/** Every table, the smallest first, so that a small party does not take a big table. */
export const units = (setup: Tables): Unit[] => [...setup.tables].sort((a, b) => a.seats - b.seats || a.id.localeCompare(b.id)).flatMap((kind) => Array.from({ length: kind.count }, (_, i) => ({ kind, unit: i + 1 })));

/** The tables that hold this many guests, best fit first. */
export const fitting = (setup: Tables, guests: number): Unit[] => units(setup).filter((u) => u.kind.seats >= guests);

/** The most guests one booking may have online: what the business allows, and what its biggest table holds. */
export const mostGuests = (setup: Tables) => Math.min(setup.maxGuests, Math.max(0, ...setup.tables.map((k) => k.seats)));

export const closedOn = (setup: Tables, date: string) => setup.closed.find((c) => c.from <= date && date <= c.to);

/** The times (minutes after midnight) a party may arrive on a day, earliest first. */
export function timesOn(setup: Tables, date: string): number[] {
  if (closedOn(setup, date)) return [];
  const times = new Set<number>();
  for (const hours of setup.hours.filter((h) => h.day === weekday(date))) for (let at = toMinutes(hours.from); at <= toMinutes(hours.to); at += setup.stepMinutes) times.add(at);
  return [...times].sort((a, b) => a - b);
}

/** True when no booking holds the table at any moment of the stay. */
export const isFree = (busy: Busy[], u: Unit, start: number, until: number) => !busy.some((b) => b.table_id === u.kind.id && b.unit === u.unit && b.start < until && b.until > start);

/** The tables free for a party arriving at `start`, best fit first. */
export const freeTables = (setup: Tables, busy: Busy[], guests: number, start: number): Unit[] => fitting(setup, guests).filter((u) => isFree(busy, u, start, start + setup.stayMinutes));

/** The times of a day at which some table is free for the party and the notice is long enough. */
export const freeTimes = (setup: Tables, busy: Busy[], date: string, guests: number, earliest: number): number[] => timesOn(setup, date).filter((at) => moment(date, at) >= earliest && freeTables(setup, busy, guests, at).length > 0);

/** The advance for a booking, in paise; 0 when none is asked. Under one rupee is not worth a payment. */
export function advanceOf(setup: Pick<Tables, "advanceFixed" | "advancePerGuest" | "advanceFromGuests">, guests: number): number {
  if (guests < setup.advanceFromGuests) return 0;
  const amount = setup.advanceFixed > 0 ? setup.advanceFixed * 100 : setup.advancePerGuest * 100 * guests;
  return amount >= 100 ? amount : 0;
}
