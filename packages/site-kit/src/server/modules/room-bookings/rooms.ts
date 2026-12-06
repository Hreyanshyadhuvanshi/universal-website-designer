/**
 * Which rooms a stay can be given. Pure rules, no database. Every room is one numbered unit of
 * a kind ("Deluxe room", number 3); a stay holds it for the nights from check-in up to, not
 * including, check-out.
 */
import type { Rooms } from "../../../schema";
import { nightsBetween } from "./clock";

export type RoomKind = Rooms["rooms"][number];

export interface Busy {
  room_id: string;
  unit: number;
  check_in: string;
  check_out: string;
}

export const kindOf = (setup: Rooms, id: string) => setup.rooms.find((r) => r.id === id);

/** The kinds of room that hold this many guests, in the order the business listed them. */
export const fitting = (setup: Rooms, guests: number): RoomKind[] => setup.rooms.filter((r) => r.guests >= guests);

/** The most guests one booking may have: what the biggest room holds. */
export const mostGuests = (setup: Rooms) => Math.max(0, ...setup.rooms.map((r) => r.guests));

/** A closed period that touches a night of the stay and applies to this kind of room. */
export const closedFor = (setup: Rooms, roomId: string, checkIn: string, checkOut: string) => setup.closed.find((c) => (c.room === "" || c.room === roomId) && c.from < checkOut && c.to >= checkIn);

/** True when no booking holds the room on any night of the stay. */
export const isFree = (busy: Busy[], roomId: string, unit: number, checkIn: string, checkOut: string) => !busy.some((b) => b.room_id === roomId && b.unit === unit && b.check_in < checkOut && b.check_out > checkIn);

/** The numbers of the rooms of this kind that are free for the stay, lowest first. */
export const freeUnits = (kind: RoomKind, busy: Busy[], checkIn: string, checkOut: string): number[] => Array.from({ length: kind.count }, (_, i) => i + 1).filter((unit) => isFree(busy, kind.id, unit, checkIn, checkOut));

/** The kinds of room that can be offered for the stay and the party, with their free rooms. */
export const available = (setup: Rooms, busy: Busy[], guests: number, checkIn: string, checkOut: string): { kind: RoomKind; units: number[] }[] =>
  fitting(setup, guests)
    .filter((kind) => !closedFor(setup, kind.id, checkIn, checkOut))
    .map((kind) => ({ kind, units: freeUnits(kind, busy, checkIn, checkOut) }))
    .filter((entry) => entry.units.length > 0);

/** Whether the number of nights is one the business accepts. */
export const nightsOk = (setup: Rooms, checkIn: string, checkOut: string) => {
  const nights = nightsBetween(checkIn, checkOut);
  return nights >= setup.minNights && nights <= setup.maxNights;
};

/** The price of the whole stay in paise; 0 when the business gave no price. */
export const totalOf = (kind: Pick<RoomKind, "price">, nights: number) => kind.price * 100 * nights;

/** The advance for a stay, in paise; 0 when none is asked. Under one rupee is not worth a payment. */
export function advanceOf(kind: Pick<RoomKind, "price" | "advanceFixed" | "advancePercent">, nights: number): number {
  const amount = kind.advanceFixed > 0 ? kind.advanceFixed * 100 : Math.round((totalOf(kind, nights) * kind.advancePercent) / 100);
  return amount >= 100 ? amount : 0;
}
