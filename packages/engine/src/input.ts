/** Data collected by the project creation wizard. Everything except the name may be missing. */
import {
  emailSchema,
  faqSchema,
  FONT_IDS,
  batchSchema,
  classSchema,
  highlightSchema,
  menuGroupSchema,
  phoneSchema,
  planSchema,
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
    country: z.string().default("IN"),
    mapUrl: webUrlSchema.default(""),
    hours: z.array(z.object({ days: textSchema, time: textSchema })).default([]),
    social: z.partialRecord(z.enum(["facebook", "instagram", "youtube", "linkedin", "x"]), webUrlSchema).default({}),
    services: z.array(z.object({ name: textSchema, summary: text, description: text, price: text, duration: text, category: text, capacity: text, features: text, image })).default([]),
    products: z.array(z.object({ name: textSchema, summary: text, price: text, category: text, image })).default([]),
    menu: z.array(menuGroupSchema).default([]),
    team: z.array(z.object({ name: textSchema, role: text, bio: text, image, qualifications: text, registration: z.string().default(""), timings: text })).default([]),
    faqs: z.array(faqSchema).default([]),
    testimonials: z.array(testimonialSchema).default([]),
    highlights: z.array(highlightSchema).default([]),
    plans: z.array(planSchema).default([]),
    classes: z.array(classSchema).default([]),
    batches: z.array(batchSchema).default([]),
    gallery: z.array(z.object({ image: fileNameSchema.refine(Boolean, "gallery image is required"), caption: text, alt: text })).default([]),
    /** Template page ids to include; empty means all pages of the template. */
    pages: z.array(z.string()).default([]),
    modules: z.array(z.string()).default([]),
    brand: z.object({ primary: color, accent: color }).default({ primary: "", accent: "" }),
    fonts: z.object({ heading: z.enum(FONT_IDS).optional(), body: z.enum(FONT_IDS).optional() }).default({}),
    languages: z.array(z.enum(["en", "hi"])).min(1).default(["en"]),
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
