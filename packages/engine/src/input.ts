/** Data collected by the project creation wizard. Everything except the name may be missing. */
import {
  AVAILABILITY,
  emailSchema,
  faqSchema,
  FONT_IDS,
  localeSchema,
  areaSchema,
  MAX_PHOTOS,
  batchSchema,
  bookingClosedSchema,
  bookingHoursSchema,
  bookingOfferBase,
  offerRules,
  seatClassBase,
  seatClassRules,
  seatClosedSchema,
  seatsBase,
  roomClosedSchema,
  roomsBase,
  roomTypeBase,
  roomTypeRules,
  customFormSchema,
  demoUrlSchema,
  storeBase,
  storeProductSchema,
  tableKindSchema,
  tableClosedSchema,
  tablesBase,
  bookingRulesSchema,
  classSchema,
  highlightSchema,
  menuGroupSchema,
  phoneSchema,
  planSchema,
  productSchema,
  PROPERTY_PURPOSES,
  PROPERTY_STATES,
  PROPERTY_TYPES,
  propertySchema,
  testimonialSchema,
  textSchema,
  webUrlSchema,
} from "@uwe/site-kit/schema";
import { z } from "zod";
import { MODES } from "./registries";

const text = textSchema.default("");
/** A file name inside the project's originals/ folder. Paths are rejected. */
export const fileNameSchema = z
  .string()
  .refine((v) => v === "" || (/^[^\\/:*?"<>|]+$/.test(v) && v !== "." && v !== ".."), "image must be a plain file name");
const image = fileNameSchema.default("");
const color = z.string().regex(/^(#[0-9a-fA-F]{6})?$/, "colour must look like #1a2b3c").default("");

/** The words a person may type for the fixed choices of a listing; anything else is reported. */
const word = <T extends readonly [string, ...string[]]>(values: T, other: Record<string, T[number]>) =>
  z.preprocess((value) => (typeof value === "string" ? (other[value.trim().toLowerCase()] ?? value.trim().toLowerCase()) : value), z.enum(values).default("" as T[number]));
const property = propertySchema.omit({ id: true }).extend({
  purpose: word(PROPERTY_PURPOSES, { "for sale": "sale", sell: "sale", "for rent": "rent", rental: "rent" }),
  type: word(PROPERTY_TYPES, { flat: "apartment", villa: "house", land: "plot" }),
  status: word(PROPERTY_STATES, { "ready to move": "ready", "under construction": "construction", ongoing: "construction", "coming soon": "upcoming", "new launch": "upcoming", "rented out": "rented" }),
  image,
});
const product = productSchema.omit({ id: true }).extend({
  availability: word(AVAILABILITY, { "in stock": "available", "made to order": "order", "on order": "order", "out of stock": "out", "sold out": "out" }),
  image,
});

/** Booking times as the customer gives them: services and people are named, not numbered. */
const booking = bookingRulesSchema
  .extend({
    services: z.array(bookingOfferBase.omit({ service: true }).extend({ name: z.string().trim().min(1, "a bookable service needs its name") }).strict().superRefine(offerRules)).default([]),
    people: z.array(z.object({ name: textSchema, services: z.array(z.string().trim().min(1)).default([]), hours: z.array(bookingHoursSchema).default([]) }).strict()).default([]),
    closed: z.array(bookingClosedSchema).default([]),
  })
  .strict();

/** Class seats as the customer gives them: a holiday names its class, not an id. */
const seats = seatsBase
  .omit({ classes: true, closed: true })
  .extend({
    classes: z.array(seatClassBase.omit({ id: true }).strict().superRefine(seatClassRules)).max(60).default([]),
    closed: z.array(seatClosedSchema).max(200).default([]),
  })
  .strict();

/** Tables as the customer gives them: the website numbers the kinds of table itself. */
const tables = tablesBase
  .omit({ tables: true, closed: true })
  .extend({
    tables: z.array(tableKindSchema.omit({ id: true }).strict()).max(20).default([]),
    closed: z.array(tableClosedSchema).max(200).default([]),
  })
  .strict();

/** Products for sale as the customer gives them: each names a product of the catalogue, and the website finds its id. */
const store = storeBase
  .omit({ products: true })
  .extend({
    products: z.array(storeProductSchema.omit({ id: true }).extend({ product: z.string().min(1).max(200) }).strict()).max(500).default([]),
  })
  .strict();

/** Rooms as the customer gives them: the website numbers the kinds of room itself, and a closed period names its room kind. */
const rooms = roomsBase
  .omit({ rooms: true, closed: true })
  .extend({
    rooms: z.array(roomTypeBase.omit({ id: true }).strict().superRefine(roomTypeRules)).max(20).default([]),
    closed: z.array(roomClosedSchema).max(200).default([]),
  })
  .strict();

export const inputSchema = z
  .object({
    customerName: z.string().trim().min(1, "customer name is required"),
    businessName: z.string().trim().min(1, "business name is required"),
    industryId: z.string().min(1),
    customIndustryName: z.string().default(""),
    templateId: z.string().min(1),
    mode: z.enum(MODES).default("static"),
    tagline: text,
    description: text,
    logo: image,
    heroImage: image,
    aboutImage: image,
    phone: phoneSchema.default(""),
    whatsapp: phoneSchema.default(""),
    email: emailSchema.default(""),
    address: text,
    city: z.string().default(""),
    region: z.string().default(""),
    postalCode: z.string().default(""),
    country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "country is a two letter code such as IN or US").default("IN"),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "currency is a three letter code such as INR, USD or EUR").default("INR"),
    mapUrl: webUrlSchema.default(""),
    hours: z.array(z.object({ days: textSchema, time: textSchema })).default([]),
    social: z.partialRecord(z.enum(["facebook", "instagram", "youtube", "linkedin", "x"]), webUrlSchema).default({}),
    services: z.array(z.object({ name: textSchema, summary: text, description: text, price: text, duration: text, category: text, capacity: text, features: text, documents: text, image })).default([]),
    products: z.array(product).default([]),
    menu: z.array(menuGroupSchema).default([]),
    team: z.array(z.object({ name: textSchema, role: text, bio: text, image, qualifications: text, registration: z.string().default(""), timings: text })).default([]),
    faqs: z.array(faqSchema).default([]),
    testimonials: z.array(testimonialSchema).default([]),
    highlights: z.array(highlightSchema).default([]),
    plans: z.array(planSchema).default([]),
    classes: z.array(classSchema).default([]),
    batches: z.array(batchSchema).default([]),
    properties: z.array(property).default([]),
    areas: z.array(areaSchema).default([]),
    /** Only for dynamic clinic, salon and fitness websites that take bookings */
    booking: booking.optional(),
    /** Only for dynamic fitness websites that sell seats in the classes of the timetable */
    seats: seats.optional(),
    /** Only for dynamic dining websites that book tables for a time and a number of guests */
    tables: tables.optional(),
    /** Only for dynamic stay websites that book rooms by the night */
    rooms: rooms.optional(),
    /** Only for dynamic retail websites that sell the products of the catalogue online */
    store: store.optional(),
    /** Only for dynamic websites: staff write, issue and print invoices (the invoicing module) */
    invoicing: z.boolean().default(false),
    /** Only for dynamic websites: forms with questions of the business's own, each with a page of its own (the custom-forms module) */
    customForms: z.array(customFormSchema).max(20).default([]),
    /** Only for dynamic websites: visitors write reviews, staff approve them and only approved ones are shown (the reviews module) */
    reviews: z.boolean().default(false),
    /** Only for dynamic websites: staff keep a list of members with start and end dates and see who is about to expire (the membership module) */
    membership: z.boolean().default(false),
    /** Only for dynamic websites: staff write, issue and print quotations and make a draft invoice from an accepted one (the quotations module, which brings the invoicing module) */
    quotations: z.boolean().default(false),
    works: z.array(z.object({ name: textSchema, category: text, when: text, location: text, summary: text, description: text, video: webUrlSchema.default(""), url: demoUrlSchema.default(""), image, photos: z.array(fileNameSchema.refine(Boolean, "picture file name is required")).max(MAX_PHOTOS).default([]) })).default([]),
    gallery: z.array(z.object({ image: fileNameSchema.refine(Boolean, "gallery image is required"), caption: text, alt: text })).default([]),
    /** Template page ids to include; empty means all pages of the template. */
    pages: z.array(z.string()).default([]),
    modules: z.array(z.string()).default([]),
    brand: z.object({ primary: color, accent: color }).default({ primary: "", accent: "" }),
    fonts: z.object({ heading: z.enum(FONT_IDS).optional(), body: z.enum(FONT_IDS).optional() }).default({}),
    languages: z.array(localeSchema).min(1).max(12).default(["en"]),
    siteUrl: webUrlSchema.default(""),
    formEndpoint: webUrlSchema.default(""),
    domain: z.string().default(""),
    hostingPreference: z.string().default(""),
    requirements: z.string().default(""),
  })
  .strict();

export type ProjectInput = z.infer<typeof inputSchema>;

export function parseInput(raw: unknown): ProjectInput {
  const result = inputSchema.safeParse(raw);
  if (result.success) return result.data;
  throw new Error(`Invalid project details:\n${z.prettifyError(result.error)}`);
}
