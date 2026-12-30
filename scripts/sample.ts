/** Clearly fictional sample content used for template previews and tests. */
import { loadIndustries, type Template } from "@uwe/engine/registries";
import { BAKERY_PRODUCTS, bakeryArt } from "./bakery-art";
import { barberArt } from "./barber-art";
import { CLINIC_DESIGNS, clinicArt } from "./clinic-art";
import { gymArt } from "./gym-art";

const NAMES: Record<string, [string, string]> = {
  "bakery-celebration": ["Sample Cake Studio", "Cakes made for your special days"],
  "bakery-hearth": ["Sample Hearth Bakery", "Warm bread for every table"],
  "bakery-pop": ["Sample Crumbs", "Sweet things, boldly baked"],
  "bakery-cocoa": ["Sample Cocoa Oven", "Freshly baked goodness every day"],
  "clinic-calm": ["Sample Care Clinic", "Calm, clear care close to home"],
  "clinic-harbour": ["Sample Harbour Clinic", "Clear care for every stage of life"],
  "clinic-meadow": ["Sample Meadow Clinic", "Gentle care for your whole family"],
  "clinic-coral": ["Sample Smile Studio", "Dental care that feels at ease"],
  "counsel-classic": ["Sample & Associates", "Considered advice, plainly explained"],
  "gym-ironclad": ["Sample Iron Works", "Train stronger every week"],
  "barber-story": ["Sample Mirror Club", "Still you, only tidier"],
  "barber-chair": ["Sample Chair House", "A good cut, on time"],
  "atelier-salon": ["Sample Atelier", "Unhurried care for hair and skin"],
  "boutique-runway": ["Sample Runway", "Wear the whole look"],
  "boutique-saree": ["Sample Weaves", "Sarees chosen for every occasion"],
  "table-restaurant": ["Sample Kitchen", "Home-style food, freshly made"],
  "estate-prime": ["Sample Estates", "Homes and plots, shown honestly"],
  "academy-bright": ["Sample Academy", "Learning in small, steady steps"],
  "stay-resort": ["Sample Hill Stay", "Quiet rooms and slow mornings"],
  "voyage-trails": ["Sample Journeys", "Holidays planned around you"],
  "paper-studio": ["Sample Studio", "Websites and brands for small businesses"],
  "industry-forge": ["Sample Engineering Works", "Components made to your drawing"],
  "lens-portfolio": ["Sample Frames", "Photographs that keep the day"],
  "fix-pro": ["Sample Home Services", "Repairs done with care"],
  "business-modern": ["Sample Business", "Everyday support, in one place"],
};

export function sampleInput(template: Template): Record<string, unknown> {
  const [name, tagline] = NAMES[template.id] ?? ["Sample Business", "Fictional sample"];
  const industry = template.supportedIndustries.find((i) => i !== "*") ?? loadIndustries().find((i) => i.id === "general-business")?.id;
  const items = ["First sample item", "Second sample item", "Third sample item", "Fourth sample item"];
  const text = "Short fictional description used to preview this layout.";
  const bakery = BAKERY_PRODUCTS[template.id];
  const productNames = bakery?.map((p) => p.name) ?? items;
  const clinic = CLINIC_DESIGNS.includes(template.id);
  const barber = template.id.startsWith("barber-");
  const salon = barber || template.id === "atelier-salon";
  const gym = template.id === "gym-ironclad";
  const serviceNames = clinic ? ["General consultation", "Child health", "Dental care", "Skin care", "Physiotherapy"] : barber ? ["Haircut", "Skin fade", "Beard trim", "Hot towel shave"] : salon ? ["Haircut", "Hair colour", "Facial", "Manicure"] : gym ? ["Strength training", "Group classes", "Personal training", "Mobility"] : items;
  const points = clinic ? ["Clear explanations", "Time for questions", "Written instructions", "Follow-up reminders"] : bakery ? ["New flavour", "Order ahead", "Sample offer", ...(template.id === "bakery-cocoa" ? ["Gift boxes"] : [])] : ["Sample point one", "Sample point two", "Sample point three"];
  return {
    customerName: "Template preview",
    businessName: name,
    industryId: industry,
    templateId: template.id,
    tagline,
    description: `${name} is a fictional business used to preview this website design. Replace this text with the customer's own description.`,
    phone: "+91 00000 00000",
    whatsapp: "+91 00000 00000",
    email: "hello@example.com",
    address: "1 Sample Street",
    city: "Demo Nagar",
    hours: [{ days: "Monday to Saturday", time: "10:00 – 19:00" }],
    services: serviceNames.map((n, i) => ({ name: n, summary: text, price: "₹000", ...(template.id === "stay-resort" && { capacity: "Sample number of guests", features: "Sample facility one\nSample facility two" }), ...(salon && { duration: "00 minutes", category: i < 2 ? "Hair" : barber ? "Beard" : "Skin and nails" }), ...(template.id === "counsel-classic" && i < 3 && { documents: "Sample document one\nSample document two" }) })),
    ...(gym && { classes: ["Monday", "Wednesday", "Friday"].flatMap((day) => [{ day, time: "07:00", name: "Sample strength class" }, { day, time: "18:30", name: "Sample group class", trainer: "Sample Person One" }]) }),
    ...((salon || gym) && { plans: ["Sample package one", "Sample package two", "Sample package three"].map((n) => ({ name: n, price: "₹0,000", period: "sample period", features: "Sample point one\nSample point two" })) }),
    ...(template.id === "academy-bright" && { batches: ["Sample morning batch", "Sample evening batch", "Sample weekend batch"].map((n) => ({ name: n, course: "First sample item", starts: "Sample date", days: "Sample days", time: "00:00 – 00:00" })) }),
    ...(template.id === "lens-portfolio" && {
      works: [
        { name: "Sample celebration", category: "Sample weddings", when: "Sample year", location: "Sample Nagar", summary: text, description: text, image: "work-1.svg", photos: ["work-2.svg"] },
        { name: "Sample portrait set", category: "Sample portraits", summary: text, image: "work-3.svg" },
        { name: "Sample film", category: "Sample films", summary: text, image: "work-2.svg", video: "https://example.com/sample-video" },
      ],
    }),
    ...(template.id === "fix-pro" && { areas: [{ name: "Sample Nagar", note: "Sample note" }, { name: "Demo Vihar" }, { name: "Sample Colony" }, { name: "Demo Enclave" }] }),
    ...(template.id === "estate-prime" && {
      properties: [
        { name: "Sample two-bedroom flat", purpose: "sale", type: "apartment", status: "ready", location: "Sample Nagar", price: "₹00 lakh", size: "000 sq ft", configuration: "2 BHK", summary: text, description: text, features: "Sample feature one\nSample feature two", registration: "SAMPLE-0000", image: "work-1.svg" },
        { name: "Sample corner plot", purpose: "sale", type: "plot", location: "Demo Vihar", price: "₹00 lakh", size: "000 sq yd", summary: text, image: "work-2.svg" },
        { name: "Sample shop on rent", purpose: "rent", type: "shop", location: "Sample Nagar", price: "₹0,000 per month", size: "000 sq ft", summary: text },
        { name: "Sample independent house", purpose: "sale", type: "house", status: "sold", location: "Demo Vihar", configuration: "3 BHK", summary: text, image: "work-3.svg" },
      ],
    }),
    products: productNames.map((n, i) => ({
      name: n,
      summary: text,
      price: "₹0,000",
      category: "Sample",
      ...(template.id.startsWith("boutique-") && { category: i < 2 ? "Silk" : "Cotton", availability: ["available", "order", "available", "out"][i], options: "Sample colours", code: `SAMPLE-${i + 1}`, description: text, features: "Sample point one\nSample point two", image: template.id === "boutique-runway" ? `product-${i + 1}.svg` : ["work-1.svg", "work-2.svg", "work-3.svg", ""][i] }),
    })),
    // Marks only on the food designs; every dish and mark here is a fictional sample.
    menu: ["Starters", "Mains"].map((category) => ({ category, items: items.slice(0, 3).map((n, i) => ({ name: n, price: "₹000", description: text, diet: ["veg", "nonveg", "egg"][i] })) })),
    team: ["Sample Person One", "Sample Person Two", "Sample Person Three"].map((n) => ({
      name: n,
      role: "Sample role",
      bio: text,
      ...((clinic || template.id === "clinic-calm") && { qualifications: "Sample qualification (fictional)", registration: "SAMPLE-0000", timings: "Sample days, 00:00 – 00:00" }),
    })),
    faqs: [{ q: "Is this a real business?", a: "No. It is fictional preview content." }, { q: "Can the text be changed?", a: "Yes, every text comes from the project details." }],
    highlights: points.map((title) => ({ title, text })),
    siteUrl: "https://www.example.com",
  };
}

export function sampleArt(template: Template): [string, string][] {
  const drawings = [...bakeryArt(template.id), ...gymArt(template.id), ...barberArt(template.id), ...clinicArt(template.id, template.theme.colors)];
  if (drawings.length) return drawings;
  const { primary, accent, surface } = template.theme.colors;
  const art = (w: number, h: number, seed: number) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${surface}"/><stop offset="1" stop-color="${primary}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${(w * ((seed * 37) % 100)) / 100}" cy="${h * 0.34}" r="${h * 0.27}" fill="${accent}" opacity=".75"/><path d="M0 ${h * 0.72} Q ${w * 0.35} ${h * (0.5 + (seed % 3) / 12)} ${w * 0.65} ${h * 0.72} T ${w} ${h * 0.66} V ${h} H 0 Z" fill="${primary}" opacity=".85"/></svg>`;
  return [["hero.svg", art(1600, 1100, 2)], ["about.svg", art(1200, 960, 5)], ["work-1.svg", art(1000, 1000, 7)], ["work-2.svg", art(1000, 750, 11)], ["work-3.svg", art(1000, 1250, 13)], ...(template.id === "boutique-runway" ? ["#7a1f2b", "#27466e", "#b9822f", "#2f5a45"].map((c, i): [string, string] => [`product-${i + 1}.svg`, figureArt(c)]) : [])];
}

/** A standing figure in one colour on a transparent ground, for designs that need cut-out pictures. */
const figureArt = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="1400"><ellipse cx="300" cy="1370" rx="170" ry="22" fill="#000" opacity=".12"/><circle cx="300" cy="150" r="92" fill="#3a241c"/><circle cx="300" cy="172" r="70" fill="#b98062"/><rect x="272" y="230" width="56" height="60" fill="#b98062"/><path d="M200 300 Q300 260 400 300 L440 640 L396 650 L370 420 L360 620 L470 1300 Q300 1350 130 1300 L240 620 L230 420 L204 650 L160 640 Z" fill="${color}"/><path d="M215 300 L395 640 L350 670 L190 340 Z" fill="#e0b85a" opacity=".85"/><rect x="235" y="1325" width="45" height="40" fill="#3a241c"/><rect x="320" y="1325" width="45" height="40" fill="#3a241c"/></svg>`;
