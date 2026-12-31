/**
 * Turns wizard input plus a template into a website configuration.
 * Rule: never invent facts. Missing information stays empty and is shown as a placeholder.
 */
import { join } from "node:path";
import { type Booking, bookingSchema, paidModules, parseSite, type Seats, seatsSchema, SITE_SCHEMA_VERSION, type Tables, tablesSchema, type Rooms, roomsSchema, type Store, storeSchema, type Asset, type LText, type Link, type Page, type SiteConfig } from "@uwe/site-kit/schema";
import { pick, ui } from "@uwe/site-kit/i18n";
import { withBrandColors } from "@uwe/site-kit/theme";
import { processImage, shareCard, shareImage } from "./assets";
import { installFonts } from "./fonts";
import { fillPhrases } from "./phrases";
import type { ProjectInput } from "./input";
import { slugify } from "./paths";
import { asBooking, assertModulesAvailable, AVAILABLE_MODES, getIndustry, getPack, getTemplate, resolveModules, retitle, type Template, withPack } from "./registries";

/** Server modules of a dynamic website when none was chosen explicitly. */
const DYNAMIC_DEFAULTS = ["enquiry-management", "notifications", "content-editing"];

export interface GenerateResult {
  site: SiteConfig;
  notes: string[];
  modules: string[];
}

function withIds<T extends { name: LText }>(items: T[], prefix: string): (T & { id: string })[] {
  const seen = new Set<string>();
  return items.map((item, i) => {
    const name = typeof item.name === "string" ? item.name : (item.name.en ?? "");
    const base = slugify(name, `${prefix}-${i + 1}`);
    let id = base;
    for (let n = 2; seen.has(id); n++) id = `${base}-${n}`;
    seen.add(id);
    return { ...item, id };
  });
}

const BOOKING_MODULE = "appointment-booking";
const SEATS_MODULE = "class-seats";
const TABLES_MODULE = "table-bookings";
const ROOMS_MODULE = "room-bookings";
const STORE_MODULE = "online-store";
const INVOICING_MODULE = "invoicing";
const REVIEWS_MODULE = "reviews";
const MEMBERSHIP_MODULE = "membership";
const QUOTATIONS_MODULE = "quotations";
const FORMS_MODULE = "custom-forms";
const PRIVACY_PAGE = "privacy";
const REFUNDS_PAGE = "refunds";

/** Every language's wording of a name, for finding what the customer meant. */
const spellings = (name: LText) => (typeof name === "string" ? [name] : Object.values(name)).map((n) => n.trim().toLowerCase());

/** The customer names services and people; the website refers to them by id. */
function bookingOf(input: NonNullable<ProjectInput["booking"]>, services: SiteConfig["content"]["services"]): Booking {
  const people = withIds(input.people, "person");
  const find = <T extends { id: string; name: LText }>(items: T[], name: string, what: string) => {
    const found = items.find((i) => spellings(i.name).includes(name.trim().toLowerCase()));
    if (!found) throw new Error(`Booking: no ${what} called "${name}"`);
    return found.id;
  };
  const result = bookingSchema.safeParse({
    ...input,
    services: input.services.map(({ name, ...offer }) => ({ ...offer, service: find(services, name, "service") })),
    people: people.map((p) => ({ ...p, services: p.services.map((name) => find(services, name, "service")) })),
    closed: input.closed.map((c) => ({ ...c, person: c.person.trim() ? find(people, c.person, "person who takes bookings") : "" })),
  });
  if (!result.success) throw new Error(`Booking: ${result.error.issues.map((i) => i.message).join("; ")}`);
  return result.data;
}

/** The customer names classes; the website refers to them by id. */
function seatsOf(input: NonNullable<ProjectInput["seats"]>): Seats {
  const classes = withIds(input.classes, "class");
  const result = seatsSchema.safeParse({
    ...input,
    classes,
    closed: input.closed.map((c) => {
      const found = c.class.trim() ? classes.find((k) => spellings(k.name).includes(c.class.trim().toLowerCase())) : undefined;
      if (c.class.trim() && !found) throw new Error(`Class seats: no class called "${c.class}"`);
      return { ...c, class: found?.id ?? "" };
    }),
  });
  if (!result.success) throw new Error(`Class seats: ${result.error.issues.map((i) => i.message).join("; ")}`);
  return result.data;
}

/** The customer names kinds of table; the website refers to them by id. */
function tablesOf(input: NonNullable<ProjectInput["tables"]>): Tables {
  const result = tablesSchema.safeParse({ ...input, tables: withIds(input.tables, "table") });
  if (!result.success) throw new Error(`Table bookings: ${result.error.issues.map((i) => i.message).join("; ")}`);
  return result.data;
}

/** The customer names kinds of room; the website refers to them by id, and a closed period names its kind of room. */
function roomsOf(input: NonNullable<ProjectInput["rooms"]>): Rooms {
  const kinds = withIds(input.rooms, "room");
  const result = roomsSchema.safeParse({
    ...input,
    rooms: kinds,
    closed: input.closed.map((c) => {
      const found = c.room.trim() ? kinds.find((k) => spellings(k.name).includes(c.room.trim().toLowerCase())) : undefined;
      if (c.room.trim() && !found) throw new Error(`Room bookings: no kind of room called "${c.room}"`);
      return { ...c, room: found?.id ?? "" };
    }),
  });
  if (!result.success) throw new Error(`Room bookings: ${result.error.issues.map((i) => i.message).join("; ")}`);
  return result.data;
}

/** The customer names the products that are sold; the website refers to them by id. */
function storeOf(input: NonNullable<ProjectInput["store"]>, products: SiteConfig["content"]["products"], firstLanguage: string): Store {
  const sold = input.products.map(({ product, ...sale }) => {
    const found = products.find((p) => spellings(p.name).includes(product.trim().toLowerCase()));
    if (!found) throw new Error(`Online store: no product called "${product}"`);
    // A choice with its own price or count is named as the product's choices are, in the first language.
    const written = typeof found.options === "string" ? found.options : (found.options?.[firstLanguage] ?? Object.values(found.options ?? {})[0] ?? "");
    const offered = written.split(/[\n,;]/).map((part) => part.trim());
    for (const choice of sale.choices ?? []) if (!offered.includes(choice.option.trim())) throw new Error(`Online store: "${product}" has no choice called "${choice.option}"`);
    return { ...sale, id: found.id };
  });
  const result = storeSchema.safeParse({ ...input, products: sold });
  if (!result.success) throw new Error(`Online store: ${result.error.issues.map((i) => i.message).join("; ")}`);
  return result.data;
}

export function selectPages(template: Template, input: ProjectInput, notes: string[]): Page[] {
  const wanted = new Set(input.pages);
  for (const id of wanted) if (!template.pages.some((p) => p.id === id)) notes.push(`Requested page "${id}" does not exist in template "${template.name}".`);
  const pages: Page[] = [];
  for (const source of template.pages) {
    const { requires, ...page } = structuredClone(source);
    const isHome = page.slug === "";
    if (wanted.size && !wanted.has(page.id) && !isHome) continue;
    if (requires && input[requires].length === 0) {
      notes.push(`Page "${page.id}" was left out because no ${requires} were supplied.`);
      continue;
    }
    pages.push(page);
  }
  return pages;
}

/** Point links at removed pages to the contact page, or drop them. */
function repairLink(link: Link | undefined, ids: Set<string>): Link | undefined {
  if (!link?.href.startsWith("page:") || ids.has(link.href.slice(5))) return link;
  return ids.has("contact") ? { ...link, href: "page:contact" } : undefined;
}

export async function generateSite(input: ProjectInput, options: { projectId: string; siteDir: string; originalsDir: string }): Promise<GenerateResult> {
  const notes: string[] = [];
  const industry = getIndustry(input.industryId);
  const template = getTemplate(input.templateId);
  if (!AVAILABLE_MODES.includes(input.mode)) throw new Error(`Website mode "${input.mode}" is not built yet. Available now: ${AVAILABLE_MODES.join(", ")}.`);
  if (!template.supportedIndustries.includes("*") && !template.supportedIndustries.includes(industry.id)) {
    notes.push(`Template "${template.name}" was not designed for ${industry.name}; check the wording and layout carefully.`);
  }
  const pack = industry.pack ? getPack(industry.pack) : null;
  // Booking needs the website's own server. Modules chosen by hand decide for themselves.
  const handChosen = resolveModules(input.modules).some((m) => m.server);
  const books = input.mode === "dynamic" && Boolean(pack?.booking) && (handChosen ? input.modules.includes(BOOKING_MODULE) : Boolean(input.booking?.people.length));
  // A hand-made page selection that leaves the pack's page out leaves the whole pack out.
  const packed = pack && (!input.pages.length || input.pages.includes(pack.page.id)) ? withPack(template, pack) : template;
  const design = pack && books ? asBooking(packed, pack) : packed;
  const pages = selectPages(design, input, notes);
  const inUse = books ? pack?.booking : pack;
  const packInUse = pack && inUse && pages.some((p) => p.sections.some((s) => s.type === inUse.sectionType)) ? { name: pack.name, dynamicModules: inUse.dynamicModules } : null;
  const hasTimetable = pages.some((p) => p.sections.some((s) => s.type === "timetable"));
  const sellsSeats = input.mode === "dynamic" && Boolean(pack?.seats) && hasTimetable && (handChosen ? input.modules.includes(SEATS_MODULE) : Boolean(input.seats?.classes.length));
  const hasTableRequest = pages.some((p) => p.sections.some((s) => s.type === "foodrequest" && s.variant === "table"));
  const sellsTables = input.mode === "dynamic" && Boolean(pack?.tables) && hasTableRequest && (handChosen ? input.modules.includes(TABLES_MODULE) : Boolean(input.tables?.tables.length));
  const hasStayRequest = pages.some((p) => p.sections.some((s) => s.type === "travelrequest" && s.variant === "stay"));
  const sellsRooms = input.mode === "dynamic" && Boolean(pack?.rooms) && hasStayRequest && (handChosen ? input.modules.includes(ROOMS_MODULE) : Boolean(input.rooms?.rooms.length));
  if (pack && ((sellsTables && input.tables?.tables.length) || (sellsRooms && input.rooms?.rooms.length))) retitle({ header: design.header, pages }, pack.onlineRetitle);
  const hasProductList = pages.some((p) => p.sections.some((s) => s.type === "catalogue" && s.variant === "list"));
  const sellsStore = input.mode === "dynamic" && Boolean(pack?.store) && hasProductList && (handChosen ? input.modules.includes(STORE_MODULE) : Boolean(input.store?.products.length));
  const requested = [...input.modules];
  if (input.mode === "dynamic") {
    if (input.formEndpoint) throw new Error("A dynamic website receives enquiries itself. Remove the external form address, or use static mode.");
    if (!resolveModules(requested).some((m) => m.server)) {
      requested.push(...DYNAMIC_DEFAULTS, ...(packInUse?.dynamicModules ?? []), ...(sellsSeats ? [SEATS_MODULE] : []), ...(sellsTables ? [TABLES_MODULE] : []), ...(sellsRooms ? [ROOMS_MODULE] : []), ...(sellsStore ? [STORE_MODULE] : []), ...(input.invoicing ? [INVOICING_MODULE] : []), ...(input.reviews ? [REVIEWS_MODULE] : []), ...(input.membership ? [MEMBERSHIP_MODULE] : []), ...(input.quotations ? [QUOTATIONS_MODULE] : []), ...(input.customForms.length ? [FORMS_MODULE] : []));
      notes.push("Dynamic website: owner sign-in, stored enquiries, messages to the business and basic content editing were added.");
      if (packInUse?.dynamicModules.length) notes.push(`${packInUse.name}: added ${packInUse.dynamicModules.join(", ")}.`);
    }
  }
  const modules = resolveModules(requested);
  assertModulesAvailable(modules);
  const serverIds = modules.filter((m) => m.server).map((m) => m.id);
  // A website that keeps what visitors send says so on a page of its own, written from what it really does.
  // One that takes bookings or orders also says how they are cancelled.
  const legalPage = (id: string, key: "legalPrivacy" | "ruleTitle") => {
    if (pages.some((p) => p.id === id)) return;
    const title = Object.fromEntries(input.languages.map((l) => [l, ui(l, key)]));
    pages.push({ id, slug: id, title, navLabel: title, description: "", inNav: false, sections: [{ id: "head", type: "pagehead", variant: "simple", props: { title } }, { id, type: "legal", variant: id, props: {} }] });
  };
  if (serverIds.length) legalPage(PRIVACY_PAGE, "legalPrivacy");
  if ([BOOKING_MODULE, SEATS_MODULE, TABLES_MODULE, ROOMS_MODULE, STORE_MODULE].some((id) => serverIds.includes(id))) legalPage(REFUNDS_PAGE, "ruleTitle");
  // Each form of the business's own has a page of its own, before the contact page.
  const takesForms = serverIds.includes(FORMS_MODULE);
  if (input.customForms.length && !takesForms) notes.push("Forms were entered but ignored: they need a dynamic website, and the custom-forms module if modules are chosen by hand.");
  if (takesForms) {
    const at = pages.findIndex((p) => p.sections.some((s) => s.type === "contact"));
    const made: Page[] = input.customForms.map((form) => {
      if (pages.some((p) => p.slug === form.id)) throw new Error(`The form "${form.id}" has the same address as a page of the website; give the form another id.`);
      return { id: `form-${form.id}`, slug: form.id, title: form.title, navLabel: form.title, description: form.intro, inNav: form.inNav, sections: [{ id: "head", type: "pagehead", variant: "simple", props: { title: form.title, text: form.intro } }, { id: "form", type: "customform", variant: "simple", props: { form: form.id } }] };
    });
    pages.splice(at < 0 ? pages.length : at, 0, ...made);
  }
  const takesBookings = serverIds.includes(BOOKING_MODULE);
  if (input.booking && !takesBookings) notes.push("Booking times were entered but ignored: booking needs a dynamic clinic, salon or fitness website with at least one person who takes bookings, and the appointment-booking module if modules are chosen by hand.");
  const takesSeats = serverIds.includes(SEATS_MODULE);
  if (input.seats && !takesSeats) notes.push("Class seats were entered but ignored: selling seats needs a dynamic fitness website with a class timetable, at least one class with its time and seats, and the class-seats module if modules are chosen by hand.");
  const takesTables = serverIds.includes(TABLES_MODULE);
  if (input.tables && !takesTables) notes.push("Tables were entered but ignored: booking tables needs a dynamic dining website with a table request, at least one kind of table, and the table-bookings module if modules are chosen by hand.");
  const takesRooms = serverIds.includes(ROOMS_MODULE);
  if (input.rooms && !takesRooms) notes.push("Rooms were entered but ignored: booking rooms needs a dynamic stay website with a booking request, at least one kind of room, and the room-bookings module if modules are chosen by hand.");
  const takesStore = serverIds.includes(STORE_MODULE);
  if (input.store && !takesStore) notes.push("Products for sale were entered but ignored: selling online needs a dynamic retail website with a product list, at least one product with a price, and the online-store module if modules are chosen by hand.");
  if (input.quotations && !serverIds.includes(QUOTATIONS_MODULE)) notes.push("Quotations were asked for but ignored: they need a dynamic website, and the quotations module if modules are chosen by hand.");
  if (input.membership && !serverIds.includes(MEMBERSHIP_MODULE)) notes.push("A member list was asked for but ignored: it needs a dynamic website, and the membership module if modules are chosen by hand.");
  if (input.reviews && !serverIds.includes(REVIEWS_MODULE)) notes.push("Reviews were asked for but ignored: they need a dynamic website, and the reviews module if modules are chosen by hand.");
  if (input.invoicing && !serverIds.includes(INVOICING_MODULE)) notes.push("Invoicing was asked for but ignored: it needs a dynamic website, and the invoicing module if modules are chosen by hand.");
  if (serverIds.length && input.mode !== "dynamic") throw new Error(`These modules need a dynamic website: ${serverIds.join(", ")}`);
  const unsupported = modules.filter((m) => !m.modes.includes(input.mode));
  if (unsupported.length) notes.push(`Modules not designed for ${input.mode} websites: ${unsupported.map((m) => m.id).join(", ")}`);
  if (!template.supportedModes.includes(input.mode)) notes.push(`Template "${template.name}" was not checked for ${input.mode} websites.`);

  const publicDir = join(options.siteDir, "public");
  const assets: Record<string, Asset> = {};
  const addImage = async (file: string, alt: LText, maxWidth?: number): Promise<string> => {
    if (!file) return "";
    const { key, asset } = await processImage(options.originalsDir, file, publicDir, alt, maxWidth);
    assets[key] ??= asset;
    // The same picture may be used first without a description, such as in the opening section.
    assets[key].alt ||= alt;
    return key;
  };
  const withImages = async <T extends { image: string; name: LText }>(items: T[]) => {
    const out: T[] = [];
    for (const item of items) out.push({ ...item, image: await addImage(item.image, item.name) });
    return out;
  };

  const logo = await addImage(input.logo, input.businessName, 480);
  const heroImage = await addImage(input.heroImage, "");
  const aboutImage = await addImage(input.aboutImage, "");
  const services = await withImages(withIds(input.services, "service"));
  const products = await withImages(withIds(input.products, "product"));
  const team = await withImages(input.team);
  const properties = await withImages(withIds(input.properties, "property"));
  const works: SiteConfig["content"]["works"] = [];
  for (const work of await withImages(withIds(input.works, "work"))) {
    const photos: string[] = [];
    for (const photo of work.photos) photos.push(await addImage(photo, work.name));
    // The cover is not repeated among the further pictures.
    works.push({ ...work, photos: [...new Set(photos)].filter((p) => p !== work.image) });
  }
  const gallery: SiteConfig["content"]["gallery"] = [];
  for (const g of input.gallery) gallery.push({ image: await addImage(g.image, g.alt || g.caption), caption: g.caption });
  const uniqueGallery = gallery.filter((g, i) => gallery.findIndex((x) => x.image === g.image) === i);

  const shows = (type: string) => pages.some((p) => p.sections.some((s) => s.type === type));
  if (input.products.length && !shows("products") && !shows("catalogue")) notes.push(`Products were entered but this website has no product list${shows("properties") ? "; enter listings as properties or projects" : ""}.`);
  if (input.properties.length && !shows("properties")) notes.push("Properties were entered but this website has no property list; choose a property or construction business.");
  if (input.works.length && !shows("works")) notes.push("Pieces of work were entered but this website does not show them; choose a creative or event business, or use the gallery.");
  if (input.areas.length && !shows("serviceareas") && !shows("servicerequest")) notes.push("Areas served were entered but this website does not show them; choose a trades, repair or transport business.");

  const ids = new Set(pages.map((p) => p.id));
  for (const page of pages) {
    for (const section of page.sections) {
      section.props.primary = repairLink(section.props.primary, ids);
      section.props.secondary = repairLink(section.props.secondary, ids);
      if (!section.props.primary) delete section.props.primary;
      if (!section.props.secondary) delete section.props.secondary;
      if (section.type === "hero" && page.slug === "" && heroImage) section.props.image = heroImage;
      if (section.type === "about" && aboutImage) section.props.image = aboutImage;
    }
  }

  let theme = withBrandColors(template.theme, input.brand);
  theme = { ...theme, fonts: { ...theme.fonts, heading: input.fonts.heading ?? theme.fonts.heading, body: input.fonts.body ?? theme.fonts.body } };
  const cta = repairLink(design.header.cta, ids);

  const booking = takesBookings && input.booking ? bookingOf(input.booking, services) : undefined;
  if (takesBookings && !(booking?.services.length && booking.people.some((p) => p.hours.length))) notes.push("Booking: give at least one service its length and one person working times. Until then the website cannot be delivered.");

  const seats = takesSeats && input.seats ? seatsOf(input.seats) : undefined;
  if (takesSeats && !seats?.classes.length) notes.push("Class seats: give at least one class its days or day, time, length and seats. Until then the website cannot be delivered.");

  const tables = takesTables && input.tables ? tablesOf(input.tables) : undefined;
  if (takesTables && !(tables?.tables.length && tables.hours.length)) notes.push("Table bookings: give at least one kind of table with its seats and the times of at least one day. Until then the website cannot be delivered.");

  const rooms = takesRooms && input.rooms ? roomsOf(input.rooms) : undefined;
  if (takesRooms && !rooms?.rooms.length) notes.push("Room bookings: give at least one kind of room with the guests it holds. Until then the website cannot be delivered.");

  const store = takesStore && input.store ? storeOf(input.store, products, input.languages[0] ?? "en") : undefined;
  if (takesStore && !store?.products.length) notes.push("Online store: give at least one product of the catalogue a price. Until then the website cannot be delivered.");

  const site = parseSite({
    schemaVersion: SITE_SCHEMA_VERSION,
    siteId: options.projectId,
    business: {
      name: input.businessName,
      tagline: input.tagline,
      description: input.description,
      logo,
      phone: input.phone,
      whatsapp: input.whatsapp,
      email: input.email,
      address: input.address,
      city: input.city,
      region: input.region,
      postalCode: input.postalCode,
      country: input.country,
      currency: input.currency,
      mapUrl: input.mapUrl,
      hours: input.hours,
      social: input.social,
    },
    content: {
      services,
      products,
      menu: input.menu,
      team,
      faqs: input.faqs,
      testimonials: input.testimonials,
      gallery: uniqueGallery,
      highlights: input.highlights,
      plans: input.plans,
      classes: input.classes,
      batches: input.batches,
      properties,
      areas: input.areas,
      works,
    },
    theme,
    header: { variant: template.header.variant, ...(cta && { cta: fillPhrases(cta, input.languages) }) },
    footer: template.footer,
    locales: { default: input.languages[0], list: [...new Set(input.languages)] },
    seo: { siteUrl: input.siteUrl, schemaType: industry.schemaType },
    forms: { endpoint: input.formEndpoint },
    features: { whatsappButton: true, serviceDetailPages: template.features.serviceDetailPages && services.length > 0 },
    ...(serverIds.length && { server: { modules: serverIds } }),
    ...(booking && { booking }),
    ...(seats && { seats }),
    ...(tables && { tables }),
    ...(rooms && { rooms }),
    ...(store && { store }),
    ...(takesForms && { customForms: input.customForms }),
    assets,
    pages: fillPhrases(pages, input.languages),
  });

  installFonts(site, publicDir);

  // Every picture a page can be shared with; the photographs of a gallery are not among them.
  const shared = [site.business.logo, ...site.pages.flatMap((p) => p.sections.map((s) => s.props.image)), ...[site.content.services, site.content.products, site.content.properties, site.content.works].flatMap((list) => list.map((x) => x.image))];
  for (const key of new Set(shared)) {
    const asset = key ? site.assets[key] : undefined;
    if (asset) asset.share = await shareImage(publicDir, asset, site.theme.colors.bg);
  }

  if (!site.business.logo) site.seo.share = await shareCard(publicDir, site.business.name, pick(site.business.tagline, site.locales.default, site.locales.default), site.theme.colors);

  const unwritten = paidModules(site).filter((m) => !pick(m.policy, site.locales.default, site.locales.default).trim());
  if (unwritten.length) notes.push(`Cancellation and refunds: ${unwritten.map((m) => m.id).join(", ")} takes money, but the business has given no rules in its own words. Until then the website cannot be delivered.`);

  if (!input.siteUrl) notes.push("No website address yet: canonical URLs, social image links and sitemap.xml are skipped until seo.siteUrl is set.");
  for (const note of industry.complianceNotes) notes.push(`Compliance review: ${note}`);
  return { site, notes, modules: modules.map((m) => m.id) };
}
