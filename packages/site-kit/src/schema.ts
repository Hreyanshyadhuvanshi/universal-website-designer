/**
 * Website configuration schema (the contract between the engine, the visual editor
 * and every exported website). This file is copied into exported projects, so it may
 * only import from third-party packages listed in the export package.json.
 */
import { z } from "zod";

export const SITE_SCHEMA_VERSION = 1;

/** Plain text, or a per-locale map such as { en: "Services", hi: "सेवाएँ" }. */
export const textSchema = z.union([z.string(), z.record(z.string(), z.string())]);
export type LText = z.infer<typeof textSchema>;

const optionalText = textSchema.default("");
export const localeSchema = z.string().regex(/^[a-z]{2}$/, "locale must be a two letter code");
export const idSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "use lowercase letters, digits and hyphens");

/** Only http(s) URLs or empty. Blocks javascript:, data: and similar schemes. */
export const webUrlSchema = z
  .string()
  .refine((v) => v === "" || /^https?:\/\/[^\s"'<>]+$/i.test(v), "must start with http:// or https://");

export const emailSchema = z
  .string()
  .refine((v) => v === "" || /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(v), "invalid email address");

export const phoneSchema = z
  .string()
  .refine((v) => v === "" || /^\+?[0-9 ()-]{6,20}$/.test(v), "invalid phone number");

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "colour must look like #1a2b3c");

export const assetSchema = z.object({
  src: z.string().regex(/^assets\/[a-z0-9._-]+$/, "asset path must be inside assets/"),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  variants: z.array(z.object({ src: z.string().regex(/^assets\/[a-z0-9._-]+$/), width: z.number().int().positive() })).default([]),
  alt: optionalText,
  license: z.string().default("customer-supplied"),
  /** True when the picture has a transparent background (a cut-out). */
  cutout: z.boolean().default(false),
  /** The same picture as a JPEG of 1200 × 630, for messages that show a link to a page */
  share: z.string().regex(/^assets\/[a-z0-9._-]+$/).optional(),
});
export type Asset = z.infer<typeof assetSchema>;

const imageKey = z.string().default("");

export const businessSchema = z.object({
  name: z.string().trim().min(1, "business name is required"),
  tagline: optionalText,
  description: optionalText,
  logo: imageKey,
  phone: phoneSchema.default(""),
  whatsapp: phoneSchema.default(""),
  email: emailSchema.default(""),
  address: optionalText,
  city: z.string().default(""),
  region: z.string().default(""),
  postalCode: z.string().default(""),
  /** Two-letter country code of the business; decides the postal code rules and how numbers are written */
  country: z.string().default("IN"),
  /** Three-letter code of the money the website uses (ISO 4217), such as INR, USD or EUR */
  currency: z.string().regex(/^[A-Z]{3}$/, "currency is a three letter code such as INR or USD").default("INR"),
  mapUrl: webUrlSchema.default(""),
  hours: z.array(z.object({ days: textSchema, time: textSchema })).default([]),
  social: z.partialRecord(z.enum(["facebook", "instagram", "youtube", "linkedin", "x"]), webUrlSchema).default({}),
});
export type Business = z.infer<typeof businessSchema>;

export const serviceSchema = z.object({
  id: idSchema,
  name: textSchema,
  summary: optionalText,
  description: optionalText,
  price: optionalText,
  duration: optionalText,
  /** The business's own heading in a price list, such as "Hair" or "Skin" */
  category: optionalText,
  /** How many a room, package or vehicle is for, in the business's own words */
  capacity: optionalText,
  /** What is included, one point per line */
  features: optionalText,
  /** Papers a client should keep ready, one per line, exactly as the business lists them */
  documents: optionalText,
  image: imageKey,
});
export type Service = z.infer<typeof serviceSchema>;
/** Only what the business says; no stock is counted. */
export const AVAILABILITY = ["", "available", "order", "out"] as const;
export const productSchema = z.object({
  id: idSchema,
  name: textSchema,
  summary: optionalText,
  price: optionalText,
  category: optionalText,
  image: imageKey,
  description: optionalText,
  /** Sizes, colours or other choices, in the business's own words */
  options: optionalText,
  /** Item code exactly as the business uses it */
  code: z.string().default(""),
  /** One point per line */
  features: optionalText,
  availability: z.enum(AVAILABILITY).default(""),
});
export type Product = z.infer<typeof productSchema>;
/** Only the business may say what a dish contains; empty shows no mark. */
export const DIETS = ["", "veg", "nonveg", "egg"] as const;
export const menuGroupSchema = z.object({
  category: textSchema,
  items: z.array(z.object({ name: textSchema, price: optionalText, description: optionalText, diet: z.enum(DIETS).default("") })).min(1),
});
export const teamSchema = z.object({
  name: textSchema,
  role: optionalText,
  bio: optionalText,
  image: imageKey,
  /** Facts supplied by the customer, mainly for doctors and other professionals. Empty ones are not shown. */
  qualifications: optionalText,
  registration: z.string().default(""),
  timings: optionalText,
});
export const faqSchema = z.object({ q: textSchema, a: textSchema });
export const testimonialSchema = z.object({ quote: textSchema, name: textSchema, source: optionalText });
export const gallerySchema = z.object({ image: z.string().min(1), caption: optionalText });
export const highlightSchema = z.object({ title: textSchema, text: optionalText });

export const planSchema = z.object({
  name: textSchema,
  price: optionalText,
  /** What the price covers, such as "per month" */
  period: optionalText,
  summary: optionalText,
  /** What is included, one point per line */
  features: optionalText,
});
export const classSchema = z.object({ day: textSchema, time: textSchema, name: textSchema, trainer: optionalText });
/** A batch that can be joined. Every value is the institute's own wording; nothing is calculated from it. */
export const batchSchema = z.object({ name: textSchema, course: optionalText, starts: optionalText, days: optionalText, time: optionalText, teacher: optionalText, seats: z.string().regex(/^([1-9]\d{0,3})?$/).default("") });
/** An area or locality the business says it serves. Nothing is worked out from maps or distances. */
export const areaSchema = z.object({ name: textSchema, note: optionalText });

export const demoUrlSchema = z.string().max(300).regex(/^$|^demo\/[a-z0-9-]+\/$|^https:\/\/[^\s"<>]+$/, "a demo address is demo/name/ or an https address");
export const MAX_PHOTOS = 12;
/** A piece of work the business made. A video stays where it is published; only its address is kept. */
export const workSchema = z.object({
  id: idSchema,
  name: textSchema,
  category: optionalText,
  /** Date or year in the business's own words */
  when: optionalText,
  location: optionalText,
  summary: optionalText,
  description: optionalText,
  /** A live example of the piece: a folder of this website ("demo/name/") or an https address */
  url: demoUrlSchema.default(""),
  video: webUrlSchema.default(""),
  image: imageKey,
  /** Further pictures shown on the page of this piece */
  photos: z.array(z.string().min(1)).max(MAX_PHOTOS).default([]),
});
export type Work = z.infer<typeof workSchema>;

/** Empty means the business has not said; nothing is shown for it. */
export const PROPERTY_PURPOSES = ["", "sale", "rent"] as const;
export const PROPERTY_TYPES = ["", "apartment", "house", "plot", "shop", "office", "other"] as const;
export const PROPERTY_STATES = ["", "ready", "construction", "upcoming", "completed", "sold", "rented"] as const;
/** A property or project in the business's own words. Prices, areas and registration numbers are never calculated or invented. */
export const propertySchema = z.object({
  id: idSchema,
  name: textSchema,
  purpose: z.enum(PROPERTY_PURPOSES).default(""),
  type: z.enum(PROPERTY_TYPES).default(""),
  status: z.enum(PROPERTY_STATES).default(""),
  location: optionalText,
  price: optionalText,
  /** Area, such as "1,200 sq ft carpet" */
  size: optionalText,
  /** Layout, such as "2 BHK" */
  configuration: optionalText,
  summary: optionalText,
  description: optionalText,
  /** One point per line */
  features: optionalText,
  /** RERA or other registration number exactly as the business supplies it */
  registration: z.string().default(""),
  image: imageKey,
});
export type Property = z.infer<typeof propertySchema>;

/** A time of day, 24 hours */
export const clockSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "times look like 09:30");
export const calendarDaySchema = z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "dates look like 2026-12-25");

export const BOOKING_MODES = ["approval", "instant"] as const;
/** Working times one person may have on one day, such as a morning and an evening */
export const MAX_RANGES_PER_DAY = 2;
export const MAX_BOOKING_PEOPLE = 30;
export const bookingRulesSchema = z.object({
  /** approval: a time is held until staff confirm it. instant: it is confirmed at once. */
  mode: z.enum(BOOKING_MODES).default("approval"),
  /** Free times are offered every this many minutes */
  stepMinutes: z.number().int().min(5).max(120).default(30),
  /** How long before a time it can still be booked online */
  noticeHours: z.number().int().min(0).max(168).default(2),
  /** How long before the time a visitor can still cancel online */
  cancelHours: z.number().int().min(0).max(168).default(0),
  daysAhead: z.number().int().min(1).max(180).default(30),
  /** The business's own words about cancelling; empty shows nothing */
  policy: textSchema.default(""),
  /** How long a time is held while the advance payment is made (at least what the payment link needs) */
  holdMinutes: z.number().int().min(15).max(60).default(20),
});
export const bookingOfferBase = z.object({
    service: idSchema,
    minutes: z.number().int().min(5).max(480),
    buffer: z.number().int().min(0).max(240).default(0),
    /** Whole rupees, as the business states it; only used to work out a percentage */
    price: z.number().int().min(0).max(10_000_000).default(0),
    /** Whole rupees to pay in advance online. 0 means none. Not together with a percentage. */
    advanceFixed: z.number().int().min(0).max(10_000_000).default(0),
    /** Percent of the price to pay in advance online. Needs the price. */
    advancePercent: z.number().int().min(0).max(100).default(0),
});
/** The rules about an advance, for a bookable service with or without its name */
export const offerRules = (offer: { price: number; advanceFixed: number; advancePercent: number }, ctx: z.RefinementCtx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  if (offer.advanceFixed > 0 && offer.advancePercent > 0) fail("give an advance either as an amount or as a percentage, not both");
  if (offer.advancePercent > 0 && offer.price < 1) fail("an advance as a percentage needs the price");
  if (offer.advanceFixed > 0 && offer.price > 0 && offer.advanceFixed > offer.price) fail("the advance cannot be more than the price");
};
export const bookingOfferSchema = bookingOfferBase.superRefine(offerRules);
export const bookingHoursSchema = z.object({ day: z.number().int().min(0).max(6), from: clockSchema, to: clockSchema });
export const bookingClosedSchema = z.object({ from: calendarDaySchema, to: calendarDaySchema, person: z.string().default(""), note: z.string().max(200).default("") });
export const bookingPersonSchema = z.object({
  id: idSchema,
  name: textSchema,
  /** Empty means every bookable service */
  services: z.array(idSchema).default([]),
  /** Weekly working times; day 0 is Sunday */
  hours: z.array(bookingHoursSchema).default([]),
});
/** How appointments are booked. Every time, length and holiday comes from the business. */
export const bookingSchema = bookingRulesSchema
  .extend({
    services: z.array(bookingOfferSchema).max(300).default([]),
    people: z.array(bookingPersonSchema).max(MAX_BOOKING_PEOPLE).default([]),
    /** Holidays and leave; an empty person closes the whole business */
    closed: z.array(bookingClosedSchema).max(200).default([]),
  })
  .superRefine((booking, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const people = booking.people.map((p) => p.id);
    if (new Set(people).size !== people.length) fail("two people who take bookings have the same id");
    if (new Set(booking.services.map((s) => s.service)).size !== booking.services.length) fail("a service is listed twice for booking");
    for (const person of booking.people) {
      for (let day = 0; day < 7; day++) {
        const ranges = person.hours.filter((h) => h.day === day).sort((a, b) => a.from.localeCompare(b.from));
        if (ranges.length > MAX_RANGES_PER_DAY) fail(`${person.id}: at most ${MAX_RANGES_PER_DAY} working times on one day`);
        if (ranges.some((r, i) => r.to <= r.from || (i > 0 && r.from < (ranges[i - 1]?.to ?? "")))) fail(`${person.id}: working times must end after they start and must not overlap`);
      }
    }
    for (const closed of booking.closed) {
      if (closed.to < closed.from) fail("a closed period must not end before it starts");
      if (closed.person && !people.includes(closed.person)) fail(`a closed period names someone who is not listed: ${closed.person}`);
    }
  });
export type Booking = z.infer<typeof bookingSchema>;

/** Seats in a class or session: the business sets how many, and when it is held. */
export const SEAT_MODES = BOOKING_MODES;
export const MAX_SEAT_CLASSES = 60;
export const seatClassBase = z.object({
    id: idSchema,
    name: textSchema,
    /** Who takes the class, in the business's own words */
    trainer: textSchema.default(""),
    /** Days of the week it is held every week (0 is Sunday); empty when it is held once, on `date` */
    days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    /** The one day a single session is held */
    date: z.union([calendarDaySchema, z.literal("")]).default(""),
    time: clockSchema,
    minutes: z.number().int().min(5).max(480),
    /** How many seats there are in one session */
    seats: z.number().int().min(1).max(500),
    price: z.number().int().min(0).max(10_000_000).default(0),
    advanceFixed: z.number().int().min(0).max(10_000_000).default(0),
    advancePercent: z.number().int().min(0).max(100).default(0),
});
/** The rules a class must keep, for a class with or without its id */
export const seatClassRules = (entry: { days: number[]; date: string; price: number; advanceFixed: number; advancePercent: number }, ctx: z.RefinementCtx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  if (new Set(entry.days).size !== entry.days.length) fail("a day is listed twice");
  if (entry.days.length && entry.date) fail("a class is held either every week or once, not both");
  if (!entry.days.length && !entry.date) fail("give the days of the week, or the one day it is held");
  offerRules(entry, ctx);
};
export const seatClassSchema = seatClassBase.superRefine(seatClassRules);
export const seatClosedSchema = z.object({ from: calendarDaySchema, to: calendarDaySchema, class: z.string().default(""), note: z.string().max(200).default("") });
/** How seats are booked. Every time, number and price comes from the business. */
export const seatsBase = z.object({
  /** approval: a booking is held until staff confirm it. instant: it is confirmed at once. */
  mode: z.enum(SEAT_MODES).default("instant"),
  /** How long before a session it can still be booked online */
  noticeHours: z.number().int().min(0).max(168).default(1),
  /** How long before a session a visitor can still cancel online */
  cancelHours: z.number().int().min(0).max(168).default(2),
  daysAhead: z.number().int().min(1).max(90).default(14),
  /** Most seats one booking may take */
  perBooking: z.number().int().min(1).max(20).default(4),
  policy: textSchema.default(""),
  holdMinutes: z.number().int().min(15).max(60).default(20),
  classes: z.array(seatClassSchema).max(MAX_SEAT_CLASSES).default([]),
  /** Days on which a class (or every class, when empty) is not held */
  closed: z.array(seatClosedSchema).max(200).default([]),
});
export const seatsSchema = seatsBase.superRefine((seats, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  const ids = seats.classes.map((c) => c.id);
  if (new Set(ids).size !== ids.length) fail("two classes have the same id");
  for (const closed of seats.closed) {
    if (closed.to < closed.from) fail("a closed period must not end before it starts");
    if (closed.class && !ids.includes(closed.class)) fail(`a closed period names a class that is not listed: ${closed.class}`);
  }
});
export type Seats = z.infer<typeof seatsSchema>;
export type SeatClass = z.infer<typeof seatClassSchema>;

/** Tables of a restaurant: the business says which tables it has, when they can be booked and how long a party stays. */
export const TABLE_MODES = BOOKING_MODES;
export const MAX_TABLE_KINDS = 20;
export const tableKindSchema = z.object({
  id: idSchema,
  name: textSchema,
  /** How many guests fit at one such table */
  seats: z.number().int().min(1).max(50),
  /** How many such tables there are */
  count: z.number().int().min(1).max(100).default(1),
});
export const tableClosedSchema = z.object({ from: calendarDaySchema, to: calendarDaySchema, note: z.string().max(200).default("") });
export const tablesBase = z.object({
  mode: z.enum(TABLE_MODES).default("instant"),
  /** How long a party keeps its table, in minutes */
  stayMinutes: z.number().int().min(15).max(480).default(90),
  /** Times are offered every this many minutes */
  stepMinutes: z.number().int().min(5).max(120).default(30),
  noticeHours: z.number().int().min(0).max(168).default(2),
  cancelHours: z.number().int().min(0).max(168).default(2),
  daysAhead: z.number().int().min(1).max(90).default(30),
  /** Most guests one booking may have; bigger parties are asked to call */
  maxGuests: z.number().int().min(1).max(50).default(8),
  policy: textSchema.default(""),
  holdMinutes: z.number().int().min(15).max(60).default(20),
  /** Whole rupees to pay in advance for the booking, or for each guest; never both. 0 means none. */
  advanceFixed: z.number().int().min(0).max(10_000_000).default(0),
  advancePerGuest: z.number().int().min(0).max(1_000_000).default(0),
  /** The advance is asked only from this many guests on */
  advanceFromGuests: z.number().int().min(1).max(50).default(1),
  /** When tables can be booked, by weekday (0 is Sunday): the first time and the latest time a party may arrive */
  hours: z.array(bookingHoursSchema).max(14).default([]),
  tables: z.array(tableKindSchema).max(MAX_TABLE_KINDS).default([]),
  closed: z.array(tableClosedSchema).max(200).default([]),
});
export const tablesSchema = tablesBase.superRefine((tables, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  const ids = tables.tables.map((k) => k.id);
  if (new Set(ids).size !== ids.length) fail("two kinds of table have the same id");
  if (tables.advanceFixed > 0 && tables.advancePerGuest > 0) fail("give an advance either for the booking or for each guest, not both");
  for (let day = 0; day < 7; day++) {
    const ranges = tables.hours.filter((h) => h.day === day).sort((a, b) => a.from.localeCompare(b.from));
    if (ranges.length > MAX_RANGES_PER_DAY) fail(`at most ${MAX_RANGES_PER_DAY} booking times on one day`);
    if (ranges.some((r, i) => r.to < r.from || (i > 0 && r.from <= (ranges[i - 1]?.to ?? "")))) fail("booking times must not end before they start and must not overlap");
  }
  for (const closed of tables.closed) if (closed.to < closed.from) fail("a closed period must not end before it starts");
});
export type Tables = z.infer<typeof tablesSchema>;
export type TableKind = z.infer<typeof tableKindSchema>;

export const ROOM_MODES = BOOKING_MODES;
export const MAX_ROOM_TYPES = 20;
/** A kind of room, such as "Deluxe room": how many guests it holds, how many such rooms there are, and the price of a night */
export const roomTypeBase = z.object({
  id: idSchema,
  name: textSchema,
  /** Most guests one such room holds */
  guests: z.number().int().min(1).max(20),
  /** How many such rooms there are */
  count: z.number().int().min(1).max(200).default(1),
  /** Whole rupees for one night; 0 means no price is shown and no percentage can be worked out */
  price: z.number().int().min(0).max(10_000_000).default(0),
  /** Whole rupees to pay in advance for the booking, or a percentage of the price of the whole stay; never both */
  advanceFixed: z.number().int().min(0).max(10_000_000).default(0),
  advancePercent: z.number().int().min(0).max(100).default(0),
});
export const roomTypeRules = (room: { price: number; advanceFixed: number; advancePercent: number }, ctx: z.RefinementCtx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  if (room.advanceFixed > 0 && room.advancePercent > 0) fail("give an advance either as an amount or as a percentage, not both");
  if (room.advancePercent > 0 && room.price < 1) fail("an advance as a percentage needs the price of a night");
};
export const roomTypeSchema = roomTypeBase.superRefine(roomTypeRules);
/** Nights a room is not offered: every room, or one kind of room */
export const roomClosedSchema = z.object({ from: calendarDaySchema, to: calendarDaySchema, room: z.string().default(""), note: z.string().max(200).default("") });
export const roomsBase = z.object({
  /** approval: a room is held until staff confirm it. instant: it is confirmed at once. */
  mode: z.enum(ROOM_MODES).default("approval"),
  /** The first night that can be booked online is this many days from today (0 is tonight) */
  noticeDays: z.number().int().min(0).max(30).default(1),
  /** A visitor can cancel online until this many days before the first night (0 is until that day) */
  cancelDays: z.number().int().min(0).max(60).default(2),
  /** How far ahead the first night can be */
  daysAhead: z.number().int().min(1).max(365).default(180),
  minNights: z.number().int().min(1).max(30).default(1),
  maxNights: z.number().int().min(1).max(60).default(14),
  policy: textSchema.default(""),
  /** When guests may arrive and must leave, in the business's own words; shown only when given */
  checkInTime: textSchema.default(""),
  checkOutTime: textSchema.default(""),
  holdMinutes: z.number().int().min(15).max(60).default(20),
  rooms: z.array(roomTypeBase.superRefine(roomTypeRules)).max(MAX_ROOM_TYPES).default([]),
  closed: z.array(roomClosedSchema).max(200).default([]),
});
export const roomsSchema = roomsBase.superRefine((rooms, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  const ids = rooms.rooms.map((r) => r.id);
  if (new Set(ids).size !== ids.length) fail("two kinds of room have the same id");
  if (rooms.maxNights < rooms.minNights) fail("the most nights cannot be fewer than the fewest");
  for (const closed of rooms.closed) {
    if (closed.to < closed.from) fail("a closed period must not end before it starts");
    if (closed.room && !ids.includes(closed.room)) fail(`a closed period names a room that is not listed: ${closed.room}`);
  }
});
export type Rooms = z.infer<typeof roomsSchema>;
export type RoomType = z.infer<typeof roomTypeBase>;

export const MAX_STORE_PRODUCTS = 500;
export const MAX_STORE_CHOICES = 30;
export const MAX_COUPONS = 50;
/** An amount in the website's currency with at most two decimals, such as 19.99 */
export const moneyAmount = (least: number, most: number) =>
  z
    .number()
    .min(least)
    .max(most)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "an amount has at most two decimals");
const couponDay = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).default("");
/** A code the customer types in the cart for a discount on the goods (not on delivery) */
export const couponBase = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,20}$/),
  /** percent: a share of the goods; amount: whole rupees off */
  kind: z.enum(["percent", "amount"]),
  /** percent: 1 to 90 (whole); amount: money in the website's currency */
  value: moneyAmount(0.01, 10_000_000),
  /** Money of goods the order needs; 0 means any */
  minOrder: moneyAmount(0, 10_000_000).default(0),
  /** Money; the most a percent discount takes off; 0 means no limit */
  maxDiscount: moneyAmount(0, 10_000_000).default(0),
  /** First and last day it can be used (YYYY-MM-DD, the business's day); empty means no limit */
  from: couponDay,
  to: couponDay,
  /** How many orders may use it in all; 0 means any number */
  maxUses: z.number().int().min(0).max(1_000_000).default(0),
  /** One order for each phone number */
  oncePerPhone: z.boolean().default(true),
  active: z.boolean().default(true),
});
export const couponSchema = couponBase.superRefine((c, ctx) => {
  if (c.kind === "percent" && !Number.isInteger(c.value)) ctx.addIssue({ code: "custom", message: `${c.code}: a percent discount is a whole number` });
  if (c.kind === "percent" && c.value > 90) ctx.addIssue({ code: "custom", message: `${c.code}: a percent discount is from 1 to 90` });
  if (c.from && c.to && c.to < c.from) ctx.addIssue({ code: "custom", message: `${c.code}: the last day is before the first` });
});
/** A choice of a product (a size, a colour) that has its own price or its own count. It is named as the business wrote it in the website's first language. */
export const storeChoiceSchema = z.object({
  option: z.string().trim().min(1).max(60),
  /** Money for one piece of this choice; null means the product's price */
  price: moneyAmount(0.01, 10_000_000).nullable().default(null),
  /** How many there are when the website first starts; null means this choice shares the product's count */
  stock: z.number().int().min(0).max(1_000_000).nullable().default(null),
});
/** A product the website sells: the price of one, in the website's currency, and how many there are when the business counts them */
export const storeProductSchema = z.object({
  /** The id of a product of the catalogue */
  id: idSchema,
  price: moneyAmount(0.01, 10_000_000),
  /** How many there are when the website first starts; null when the business does not count them. Later counts live in the database. */
  stock: z.number().int().min(0).max(1_000_000).nullable().default(null),
  /** Choices with their own price or count; the others use the product's */
  choices: z.array(storeChoiceSchema).max(MAX_STORE_CHOICES).default([]),
});
export const storeBase = z.object({
    products: z.array(storeProductSchema).max(MAX_STORE_PRODUCTS).default([]),
    /** Discount codes */
    coupons: z.array(couponSchema).max(MAX_COUPONS).default([]),
    /** Money added to an order that is delivered; 0 means delivery is free */
    deliveryCharge: moneyAmount(0, 100_000).default(0),
    /** An order of goods worth at least this much is delivered free; 0 means never */
    freeAbove: moneyAmount(0, 10_000_000).default(0),
    /** The visitor may collect the order from the shop instead */
    pickup: z.boolean().default(false),
    /** The visitor may pay when the order arrives (or at the shop) */
    cod: z.boolean().default(true),
    /** The visitor may pay the whole amount online, when the server has a payment account */
    online: z.boolean().default(true),
    /** Most pieces of one product in one order */
    maxQuantity: z.number().int().min(1).max(100).default(10),
    /** How long an order is kept while its online payment is made */
    holdMinutes: z.number().int().min(15).max(60).default(30),
    /** Shipping, returns and refunds in the business's own words; shown at checkout and on the order page */
    policy: textSchema.default(""),
    /** How long delivery takes, in the business's own words; shown only when given */
    deliveryTime: textSchema.default(""),
});
export const storeSchema = storeBase.superRefine((store, ctx) => {
  const ids = store.products.map((p) => p.id);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "a product is listed twice for sale" });
  const codes = store.coupons.map((c) => c.code);
  if (new Set(codes).size !== codes.length) ctx.addIssue({ code: "custom", message: "a discount code is listed twice" });
  for (const product of store.products) {
    const options = product.choices.map((c) => c.option);
    if (new Set(options).size !== options.length) ctx.addIssue({ code: "custom", message: `a choice of ${product.id} is listed twice` });
  }
  if (!store.cod && !store.online && !store.pickup) ctx.addIssue({ code: "custom", message: "choose at least one way to pay or collect" });
});
export type Store = z.infer<typeof storeSchema>;
export type StoreProduct = z.infer<typeof storeProductSchema>;
export type StoreChoice = z.infer<typeof storeChoiceSchema>;
export type Coupon = z.infer<typeof couponSchema>;

export const contentSchema = z.object({
  services: z.array(serviceSchema).default([]),
  products: z.array(productSchema).default([]),
  menu: z.array(menuGroupSchema).default([]),
  team: z.array(teamSchema).default([]),
  faqs: z.array(faqSchema).default([]),
  testimonials: z.array(testimonialSchema).default([]),
  gallery: z.array(gallerySchema).default([]),
  highlights: z.array(highlightSchema).default([]),
  plans: z.array(planSchema).default([]),
  classes: z.array(classSchema).default([]),
  batches: z.array(batchSchema).default([]),
  properties: z.array(propertySchema).default([]),
  areas: z.array(areaSchema).default([]),
  works: z.array(workSchema).default([]),
});
export type Content = z.infer<typeof contentSchema>;

export const FONT_IDS = [
  "inter",
  "manrope",
  "dm-sans",
  "playfair-display",
  "fraunces",
  "lora",
  "space-grotesk",
  "oswald",
] as const;
export type FontId = (typeof FONT_IDS)[number];

/** Fonts that ship a true italic, used for the accented words in headings. */
export const ACCENT_FONT_IDS = ["lora", "playfair-display", "fraunces"] as const;

export const themeSchema = z.object({
  mode: z.enum(["light", "dark"]).default("light"),
  colors: z.object({
    bg: colorSchema,
    surface: colorSchema,
    text: colorSchema,
    muted: colorSchema,
    primary: colorSchema,
    onPrimary: colorSchema,
    accent: colorSchema,
    border: colorSchema,
  }),
  fonts: z.object({ heading: z.enum(FONT_IDS), body: z.enum(FONT_IDS), accent: z.enum(ACCENT_FONT_IDS).optional() }),
  radius: z.number().min(0).max(32).default(10),
  shadow: z.enum(["none", "soft", "strong"]).default("soft"),
  density: z.enum(["compact", "comfortable", "airy"]).default("comfortable"),
  buttons: z.enum(["rounded", "pill", "square"]).default("rounded"),
  headingWeight: z.number().int().min(300).max(900).default(700),
  headingCase: z.enum(["none", "uppercase"]).default("none"),
  backdrop: z.enum(["plain", "dots", "grid", "glow", "studio", "care", "retreat", "dining", "boutique", "chambers", "barber"]).default("plain"),
});
export type Theme = z.infer<typeof themeSchema>;

export const linkSchema = z.object({
  label: textSchema,
  /** "page:<id>", "call", "whatsapp", "email" or an http(s) URL */
  href: z.string().regex(/^(page:[a-z0-9-]+|call|whatsapp|email|https?:\/\/[^\s"'<>]+)$/, "unsupported link"),
});
export type Link = z.infer<typeof linkSchema>;

/** The ways a catalogue section shows products as a shop floor (showroom.tsx) */
export const SHOWROOM_VARIANTS = ["ring", "walk", "queue", "look", "rail"];

export const sectionPropsSchema = z
  .object({
    eyebrow: textSchema,
    title: textSchema,
    text: textSchema,
    image: z.string(),
    primary: linkSchema,
    secondary: linkSchema,
    items: z.array(z.object({ title: textSchema, text: textSchema.optional() })),
    /** The id of one of the website's own forms (section "customform") */
    form: idSchema,
    limit: z.number().int().positive(),
    tone: z.enum(["default", "surface", "primary", "ink"]),
  })
  .partial()
  .strict();
export type SectionProps = z.infer<typeof sectionPropsSchema>;

export const sectionSchema = z.object({
  id: idSchema,
  type: idSchema,
  variant: idSchema,
  props: sectionPropsSchema.default({}),
});
export type Section = z.infer<typeof sectionSchema>;

export const pageSchema = z.object({
  id: idSchema,
  slug: z.string().regex(/^$|^[a-z0-9]+(-[a-z0-9]+)*$/, "slug may contain lowercase letters, digits and hyphens"),
  title: textSchema,
  navLabel: textSchema,
  description: optionalText,
  inNav: z.boolean().default(true),
  sections: z.array(sectionSchema).min(1),
});
export type Page = z.infer<typeof pageSchema>;

/** What a question of a form of the business's own asks for. */
export const FORM_FIELD_KINDS = ["text", "longtext", "email", "phone", "number", "date", "choice", "choices", "yesno"] as const;

export const customFormFieldSchema = z
  .object({
    id: idSchema.max(40),
    label: textSchema,
    kind: z.enum(FORM_FIELD_KINDS).default("text"),
    /** For "yesno" it means the box must be ticked, as for a consent */
    required: z.boolean().default(false),
    /** The answers to pick from, for "choice" (one) and "choices" (several) */
    options: z.array(textSchema).max(30).default([]),
  })
  .superRefine((field, ctx) => {
    const picks = field.kind === "choice" || field.kind === "choices";
    if (picks && field.options.length < 2) ctx.addIssue({ code: "custom", message: `question ${field.id} needs at least two options` });
    if (!picks && field.options.length) ctx.addIssue({ code: "custom", message: `question ${field.id} is not a choice and cannot have options` });
  });
export type CustomFormField = z.infer<typeof customFormFieldSchema>;

/** A form with the questions the business chose, for example the pet's name at a vet; answers are kept for staff by the custom-forms module. */
export const customFormSchema = z.object({
  /** Also the address of its page */
  id: idSchema.max(40),
  title: textSchema,
  intro: optionalText,
  /** Text of the button; empty uses the website's own "Send" */
  submit: optionalText,
  /** Shown after sending; empty uses the usual thank-you */
  thanks: optionalText,
  inNav: z.boolean().default(true),
  fields: z.array(customFormFieldSchema).min(1).max(30),
});
export type CustomForm = z.infer<typeof customFormSchema>;

/** Addresses the dynamic server answers itself. */
const SERVER_PATHS = ["admin", "enquiry", "custom-form", "appointment-request", "food-request", "admission-enquiry", "travel-request", "visit-request", "product-enquiry", "consultation-request", "service-request", "event-enquiry", "book", "pay", "seats", "tables", "rooms", "shop", "healthz"];

export const siteSchema = z
  .object({
    schemaVersion: z.literal(SITE_SCHEMA_VERSION),
    siteId: z.string().min(1),
    business: businessSchema,
    content: contentSchema,
    theme: themeSchema,
    header: z.object({ variant: z.enum(["classic", "centered", "bar", "minimal", "solid", "blend", "pill"]), cta: linkSchema.optional() }),
    footer: z.object({ variant: z.enum(["columns", "centered", "compact", "solid"]), note: optionalText }),
    locales: z.object({ default: localeSchema, list: z.array(localeSchema).min(1) }),
    seo: z.object({
      siteUrl: webUrlSchema.default(""),
      schemaType: z.string().regex(/^[A-Za-z]+$/).default("LocalBusiness"),
      /** A card with the name of the business (1200 × 630), for links to pages without a picture */
      share: z.string().regex(/^assets\/[a-z0-9._-]+$/).optional(),
    }),
    forms: z.object({ endpoint: webUrlSchema.default("") }).default({ endpoint: "" }),
    features: z
      .object({ whatsappButton: z.boolean().default(true), serviceDetailPages: z.boolean().default(false) })
      .default({ whatsappButton: true, serviceDetailPages: false }),
    assets: z.record(z.string(), assetSchema).default({}),
    /** Present only for dynamic websites: the server modules this website runs. */
    server: z.object({ modules: z.array(idSchema).min(1) }).optional(),
    /** Present only on websites that take bookings. The owner can change it in the admin area. */
    booking: bookingSchema.optional(),
    /** Present only on websites that sell seats in classes. The owner can change it in the admin area. */
    seats: seatsSchema.optional(),
    /** Present only on websites that book restaurant tables. The owner can change it in the admin area. */
    tables: tablesSchema.optional(),
    rooms: roomsSchema.optional(),
    /** Present only on websites that sell products. The owner can change it in the admin area. */
    store: storeSchema.optional(),
    /** Forms with questions of the business's own; only on websites that run the custom-forms module */
    customForms: z.array(customFormSchema).max(20).default([]),
    pages: z.array(pageSchema).min(1),
  })
  .superRefine((site, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!site.locales.list.includes(site.locales.default)) fail("default locale must be in the locale list");
    const unique = (values: string[], what: string) => {
      const seen = new Set<string>();
      for (const v of values) {
        if (seen.has(v)) fail(`duplicate ${what}: "${v}"`);
        seen.add(v);
      }
    };
    unique(site.customForms.map((f) => f.id), "form id");
    for (const form of site.customForms) unique(form.fields.map((f) => f.id), `question id in form ${form.id}`);
    if (site.customForms.length && !site.server?.modules.includes("custom-forms")) fail("forms of the business's own need the custom-forms server module");
    for (const section of site.pages.flatMap((p) => p.sections)) if (section.type === "customform" && !site.customForms.some((f) => f.id === section.props.form)) fail(`a page shows the form "${section.props.form}", which does not exist`);
    unique(site.pages.map((p) => p.id), "page id");
    unique(site.pages.map((p) => p.slug), "page slug");
    unique(site.content.services.map((s) => s.id), "service id");
    unique(site.content.products.map((s) => s.id), "product id");
    for (const sold of site.store?.products ?? []) if (!site.content.products.some((p) => p.id === sold.id)) fail(`the store sells a product that is not in the catalogue: ${sold.id}`);
    unique(site.content.properties.map((s) => s.id), "property id");
    unique(site.content.works.map((s) => s.id), "work id");
    for (const p of site.pages) {
      unique(p.sections.map((s) => s.id), `section id on page ${p.id}`);
      if (site.locales.list.includes(p.slug)) fail(`page slug "${p.slug}" collides with a language folder`);
    }
    if (!site.pages.some((p) => p.slug === "")) fail("a home page (empty slug) is required");
    if (site.server) {
      unique(site.server.modules, "server module");
      if (!site.server.modules.includes("customer-accounts")) fail("a dynamic website needs the customer-accounts module");
      for (const p of site.pages) if (SERVER_PATHS.includes(p.slug)) fail(`page slug "${p.slug}" is used by the server`);
      if (site.server.modules.includes("enquiry-management")) {
        if (site.forms.endpoint) fail("choose either stored enquiries or an external form service, not both");
        if (!site.pages.some((p) => p.sections.some((s) => s.type === "contact"))) fail("stored enquiries need a page with a contact section");
      }
      if (site.server.modules.includes("appointment-requests") && !site.pages.some((p) => p.sections.some((s) => s.type === "appointment"))) {
        fail("appointment requests need a page with an appointment section");
      }
      if (site.server.modules.includes("food-requests") && !site.pages.some((p) => p.sections.some((s) => s.type === "foodrequest"))) {
        fail("table and order requests need a page with a table or order request section");
      }
      if (site.server.modules.includes("admission-enquiries") && !site.pages.some((p) => p.sections.some((s) => s.type === "admission"))) {
        fail("admission enquiries need a page with an admission section");
      }
      if (site.server.modules.includes("travel-requests") && !site.pages.some((p) => p.sections.some((s) => s.type === "travelrequest"))) {
        fail("booking and trip requests need a page with a travel request section");
      }
      if (site.server.modules.includes("site-visits") && !site.pages.some((p) => p.sections.some((s) => s.type === "properties" && s.variant === "visit"))) {
        fail("site visit requests need a page with a site visit form");
      }
      if (site.server.modules.includes("product-enquiries") && !site.pages.some((p) => p.sections.some((s) => s.type === "catalogue" && s.variant === "request"))) {
        fail("product enquiries need a page with a product enquiry form");
      }
      if (site.server.modules.includes("consultation-requests") && !site.pages.some((p) => p.sections.some((s) => s.type === "consultation" && s.variant === "request"))) {
        fail("consultation requests need a page with a consultation form");
      }
      if (site.server.modules.includes("service-requests") && !site.pages.some((p) => p.sections.some((s) => s.type === "servicerequest"))) {
        fail("service requests need a page with a service request form");
      }
      if (site.server.modules.includes("event-enquiries") && !site.pages.some((p) => p.sections.some((s) => s.type === "eventenquiry"))) {
        fail("event and project enquiries need a page with an enquiry form");
      }
      if (site.server.modules.includes("class-seats") && !site.pages.some((p) => p.sections.some((s) => s.type === "timetable"))) {
        fail("class seats need a page with a class timetable");
      }
      if (site.server.modules.includes("table-bookings") && !site.pages.some((p) => p.sections.some((s) => s.type === "foodrequest" && s.variant === "table"))) {
        fail("table booking needs a page with a table request section");
      }
      if (site.server.modules.includes("room-bookings") && !site.pages.some((p) => p.sections.some((s) => s.type === "travelrequest" && s.variant === "stay"))) {
        fail("room booking needs a page with a stay request section");
      }
      if (site.server.modules.includes("online-store") && !site.pages.some((p) => p.sections.some((s) => s.type === "catalogue" && s.variant === "list"))) {
        fail("the online store needs a page with the product list");
      }
      if (site.server.modules.includes("appointment-booking") && !site.pages.some((p) => p.sections.some((s) => s.type === "booking"))) {
        fail("appointment booking needs a page with a booking section");
      }
    }
    const pageIds = new Set(site.pages.map((p) => p.id));
    const links = [site.header.cta, ...site.pages.flatMap((p) => p.sections.flatMap((s) => [s.props.primary, s.props.secondary]))];
    for (const link of links) {
      if (link?.href.startsWith("page:") && !pageIds.has(link.href.slice(5))) fail(`link points to a missing page: ${link.href}`);
    }
    const images = [
      site.business.logo,
      ...site.content.services.map((s) => s.image),
      ...site.content.products.map((s) => s.image),
      ...site.content.team.map((s) => s.image),
      ...site.content.gallery.map((s) => s.image),
      ...site.content.properties.map((s) => s.image),
      ...site.content.works.flatMap((w) => [w.image, ...w.photos]),
      ...site.pages.flatMap((p) => p.sections.map((s) => s.props.image ?? "")),
    ];
    for (const key of images) if (key && !site.assets[key]) fail(`image "${key}" is not listed in assets`);
  });

export type SiteConfig = z.infer<typeof siteSchema>;

/** The modules that take money on this website, each with the business's own words about cancelling. */
export function paidModules({ server, booking, seats, tables, rooms, store }: SiteConfig): { id: string; policy: LText }[] {
  const asks = (offers: { advanceFixed: number; advancePercent?: number; advancePerGuest?: number }[]) => offers.some((o) => o.advanceFixed || o.advancePercent || o.advancePerGuest);
  return [
    { id: "appointment-booking", policy: booking?.policy ?? "", paid: asks(booking?.services ?? []) },
    { id: "class-seats", policy: seats?.policy ?? "", paid: asks(seats?.classes ?? []) },
    { id: "table-bookings", policy: tables?.policy ?? "", paid: asks(tables ? [tables] : []) },
    { id: "room-bookings", policy: rooms?.policy ?? "", paid: asks(rooms?.rooms ?? []) },
    { id: "online-store", policy: store?.policy ?? "", paid: Boolean(store) },
  ].filter((m) => m.paid && server?.modules.includes(m.id));
}

export function parseSite(input: unknown): SiteConfig {
  const result = siteSchema.safeParse(input);
  if (result.success) return result.data;
  const lines = result.error.issues.map((i) => `  - ${i.path.join(".") || "(site)"}: ${i.message}`);
  throw new Error(`Invalid website configuration:\n${lines.join("\n")}`);
}
