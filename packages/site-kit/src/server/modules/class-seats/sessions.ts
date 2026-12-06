/**
 * Which classes are held on a day. Pure rules, no database. A class is held every week on
 * its days, or once on one day; a closed day (holiday, for one class or all) removes it.
 */
import type { SeatClass, Seats } from "../../../schema";
import { moment, toMinutes, weekday } from "./clock";

export const classOf = (setup: Seats, id: string) => setup.classes.find((c) => c.id === id);

export const closedOn = (setup: Seats, id: string, date: string) => setup.closed.find((c) => (!c.class || c.class === id) && c.from <= date && date <= c.to);

/** True when the class takes place on that day. */
export const heldOn = (setup: Seats, entry: SeatClass, date: string): boolean => (entry.date ? entry.date === date : entry.days.includes(weekday(date))) && !closedOn(setup, entry.id, date);

/** The classes held on a day, earliest first. */
export const classesOn = (setup: Seats, date: string): SeatClass[] => setup.classes.filter((c) => heldOn(setup, c, date)).sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id));

/** Whether a session can still be booked online: it starts late enough and within the days ahead. */
export const bookableAt = (entry: SeatClass, date: string, earliest: number) => moment(date, toMinutes(entry.time)) >= earliest;

/** The seats of one person's booking, in one price: for each seat, in paise */
export function perSeat(entry: Pick<SeatClass, "price" | "advanceFixed" | "advancePercent">): number {
  const amount = entry.advanceFixed > 0 ? entry.advanceFixed * 100 : entry.advancePercent > 0 ? Math.round(entry.price * entry.advancePercent) : 0;
  // Under one rupee is not worth a payment
  return amount >= 100 ? amount : 0;
}
