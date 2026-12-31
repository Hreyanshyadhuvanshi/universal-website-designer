import { type FormEvent, useState } from "react";
import { api, readUpload } from "./api";
import { type BookingText, formatBooking, formatSeats, formatTables, formatRooms, formatStore, COUNTRIES, CURRENCIES, LANGUAGES, setTextLanguages, textLanguageOrder, formatList, formatMenu, fromText, type ListKey, listReplaced, parseBooking, parseList, parseMenu, parseRooms, parseSeats, parseStore, parseTables, type RoomsText, type SeatsText, type StoreText, type TablesText, toText } from "./form";

const LIST_FIELDS: [ListKey, string, string][] = [
  ["services", "Services", "Name | short summary | price | duration | image file | price list heading (such as Hair) | how many it is for (rooms, cars) | included point; next point | document to keep ready; next document"],
  ["works", "Work or projects (only your own)", "Title | category (such as Weddings) | date or year | place | short summary | cover picture file | more picture files; separated by ; | video link"],
  ["areas", "Areas served (only real ones)", "Area or locality | note"],
  ["properties", "Properties or projects (only real ones)", "Name | sale or rent | flat, house, plot, shop, office | locality | price | area | layout (such as 2 BHK) | ready, under construction, sold … | short summary | feature; next feature | RERA or registration number | image file"],
  ["products", "Products or listings", "Name | summary | price | category | image file | available, made to order, out of stock | sizes or colours | item code | detail; next detail"],
  ["team", "Team members, doctors or trainers", "Name | role | short bio | image file | qualifications | registration number | available days and times"],
  ["highlights", "Highlights (only true points)", "Title | text"],
  ["faqs", "Frequently asked questions", "Question | answer"],
  ["testimonials", "Real customer quotes", "Quote | customer name | source"],
  ["hours", "Business hours", "Monday to Saturday | 10:00 – 19:00"],
  ["plans", "Plans or packages (only real ones)", "Name | price | price covers | short summary | included point; next point"],
  ["classes", "Class timetable", "Day | time | class | trainer"],
  ["batches", "Batches (courses are entered as Services)", "Batch | course | starts | days | time | teacher"],
];
const BOOKING_FIELDS: [keyof BookingText, string, string][] = [
  ["services", "Services that can be booked (the customer's own durations)", "Service name as typed above | minutes it takes | minutes free after it"],
  ["people", "Who takes appointments, and when", "Name | days (Mon-Sat or Mon, Wed) | 10:00-13:00, 15:00-18:00 | services; separated (empty: all). Another line with the same name adds other days."],
  ["closed", "Holidays and leave", "first day (2026-12-25) | last day (empty: one day) | person (empty: whole business) | note for staff"],
];
const SEAT_FIELDS: [keyof SeatsText, string, string][] = [
  ["classes", "Classes and their seats", "Class name | days (Mon-Fri) or one day (2026-12-25) | start 06:00 | minutes | seats | trainer | price in {money} | advance for each seat ({money}, or 50%)"],
  ["closed", "Days with no class", "first day (2026-12-25) | last day (empty: one day) | class (empty: all classes) | note for staff"],
];
const TABLE_FIELDS: [keyof TablesText, string, string][] = [
  ["tables", "Kinds of table", "Name | guests at one table | how many such tables"],
  ["hours", "When tables can be booked", "days (Mon-Sun or Mon, Wed) | first-latest arrival, e.g. 12:00-14:30, 19:00-21:30 (up to two ranges)"],
  ["closed", "Days with no bookings", "first day (2026-12-25) | last day (empty: one day) | note for staff"],
];
const ROOM_FIELDS: [keyof RoomsText, string, string][] = [
  ["rooms", "Kinds of room", "Name | guests one room holds | how many such rooms | price of a night in {money} | advance ({money}, or 50% of the stay)"],
  ["closed", "Nights with no bookings", "first night (2026-12-25) | last night (empty: one night) | kind of room (empty: all rooms) | note for staff"],
];
const ROOM_RULES = [
  ["noticeDays", "Earliest check-in, days from today (0 is today)", 1],
  ["cancelDays", "Online cancelling ends this many days before check-in", 2],
  ["daysAhead", "Days ahead that can be booked", 180],
  ["minNights", "Fewest nights in one booking", 1],
  ["maxNights", "Most nights in one booking", 14],
] as const;
const STORE_RULES = [
  ["deliveryCharge", "Delivery charge in {money} (0: free delivery)", 0],
  ["freeAbove", "Free delivery from this much in {money} (0: never)", 0],
  ["maxQuantity", "Most pieces of one product in an order", 10],
] as const;
const TABLE_RULES = [
  ["stayMinutes", "How long a party keeps its table (minutes)", 90],
  ["stepMinutes", "Offer a time every (minutes)", 30],
  ["noticeHours", "Shortest notice (hours)", 2],
  ["daysAhead", "Days ahead that can be booked", 30],
  ["cancelHours", "Online cancelling ends this many hours before", 2],
  ["maxGuests", "Most guests in one online booking", 8],
] as const;
const SEAT_RULES = [
  ["noticeHours", "Shortest notice (hours)", 1],
  ["daysAhead", "Days ahead that can be booked", 14],
  ["cancelHours", "Online cancelling ends this many hours before", 2],
  ["perBooking", "Most seats in one booking", 4],
] as const;
const BOOKING_RULES = [
  ["noticeHours", "Shortest notice (hours)", 2],
  ["daysAhead", "Days ahead that can be booked", 30],
  ["cancelHours", "Online cancelling ends this many hours before", 0],
  ["stepMinutes", "Offer a time every (minutes)", 30],
] as const;
/** Boxes shown only when the profession pack of the chosen business has the matching section. */
const PACK_ONLY: Partial<Record<ListKey, string>> = { plans: "plans", classes: "timetable", batches: "batches", properties: "properties", areas: "serviceareas", works: "works" };
const SOCIAL = ["facebook", "instagram", "youtube", "linkedin", "x"] as const;
const MODE_LABELS: Record<string, string> = {
  static: "Static: pages only, any simple hosting",
  dynamic: "Dynamic: own server, owner sign-in, enquiries, content editing (plus appointment requests, or booking of free times, for clinics, salons and fitness, table and order requests for food businesses, admission enquiries for education, booking, trip and ride requests for hotels, travel agencies and taxis, site visit requests for property businesses, product enquiries for shops, consultation requests for professionals, service and pick-up requests for trades and transport, or date and project enquiries for creative and event work)",
  catalogue: "Catalogue: static pages with a product list",
};

export function Wizard({ registry, initial, projectId, onSaved }: { registry: any; initial?: any; projectId?: string; onSaved: (detail: any) => void }) {
  const [data, setData] = useState<any>(initial ?? { industryId: "general-business", templateId: "business-modern", languages: ["en"], mode: "static" });
  const [lists, setLists] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(LIST_FIELDS.map(([k]) => [k, formatList(k, initial?.[k])])), menu: formatMenu(initial?.menu) }));
  const [bookingText, setBookingText] = useState<BookingText>(() => formatBooking(initial?.booking));
  const [seatsText, setSeatsText] = useState<SeatsText>(() => formatSeats(initial?.seats));
  const [tablesText, setTablesText] = useState<TablesText>(() => formatTables(initial?.tables));
  const [roomsText, setRoomsText] = useState<RoomsText>(() => formatRooms(initial?.rooms));
  const [storeText, setStoreText] = useState<StoreText>(() => formatStore(initial?.store));
  const [files, setFiles] = useState<Record<string, File[]>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const cur: string = data.currency ?? "INR";
  const [otherLanguage, setOtherLanguage] = useState("");
  setTextLanguages(data.languages ?? ["en"]);
  const set = (key: string, value: unknown) => setData((d: any) => ({ ...d, [key]: value }));
  const industry = registry.industries.find((i: any) => i.id === data.industryId);
  const pack = registry.packs?.find((p: any) => p.id === industry?.pack);
  const packUses = (type?: string) => pack?.inserts?.some((i: any) => i.sections.some((s: any) => s.type === type)) ?? false;
  const canBook = Boolean(pack?.booking) && data.mode === "dynamic";
  const setRule = (key: string, value: unknown) => set("booking", { ...data.booking, [key]: value });
  const canSell = Boolean(pack?.seats) && data.mode === "dynamic";
  const setSeatRule = (key: string, value: unknown) => set("seats", { ...data.seats, [key]: value });
  const canTable = Boolean(pack?.tables) && data.mode === "dynamic";
  const setTableRule = (key: string, value: unknown) => set("tables", { ...data.tables, [key]: value });
  const canRoom = Boolean(pack?.rooms) && data.mode === "dynamic";
  const setRoomRule = (key: string, value: unknown) => set("rooms", { ...data.rooms, [key]: value });
  const canStore = Boolean(pack?.store) && data.mode === "dynamic";
  const setStoreRule = (key: string, value: unknown) => set("store", { ...data.store, [key]: value });
  const templates = [...registry.templates].sort((a: any, b: any) => rank(a.id) - rank(b.id));
  function rank(id: string) {
    const i = industry?.templates.indexOf(id) ?? -1;
    return i < 0 ? 99 : i;
  }
  const categories = [...new Set<string>(registry.industries.map((i: any) => i.category))];

  const field = (key: string, label: string, props: Record<string, unknown> = {}) => (
    <label>
      {label}
      <input value={data[key] ?? ""} onChange={(e) => set(key, e.target.value)} {...props} />
    </label>
  );
  const textField = (key: string, label: string, multiline = false) => (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is the conditional child
    <label className={multiline ? "wide" : undefined}>
      {label}
      {multiline ? <textarea rows={3} value={fromText(data[key])} onChange={(e) => set(key, e.target.value)} /> : <input value={fromText(data[key])} onChange={(e) => set(key, e.target.value)} />}
    </label>
  );
  const fileField = (key: string, label: string, multiple = false) => (
    <label>
      {label}
      <input type="file" accept="image/*" multiple={multiple} onChange={(e) => setFiles((f) => ({ ...f, [key]: [...(e.target.files ?? [])] }))} />
      {!multiple && data[key] ? <small>Current: {data[key]}</small> : null}
    </label>
  );

  async function importJson(file: File | undefined) {
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      setData((d: any) => ({ ...d, ...json }));
      setLists((l) => ({ ...l, ...Object.fromEntries(LIST_FIELDS.filter(([k]) => json[k]).map(([k]) => [k, formatList(k, json[k])])), ...(json.menu && { menu: formatMenu(json.menu) }) }));
      if (json.booking) setBookingText(formatBooking(json.booking));
      if (json.seats) setSeatsText(formatSeats(json.seats));
      if (json.tables) setTablesText(formatTables(json.tables));
      if (json.rooms) setRoomsText(formatRooms(json.rooms));
      if (json.store) setStoreText(formatStore(json.store));
      setError("");
    } catch (e) {
      setError(`Could not read JSON: ${(e as Error).message}`);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const input: any = { ...data, menu: parseMenu(lists.menu ?? "") };
      for (const [key] of LIST_FIELDS) input[key] = parseList(key, lists[key] ?? "", data[key]);
      for (const key of ["tagline", "description", "address"]) input[key] = toText(fromText(data[key]));
      if (canBook) {
        const booking = { ...data.booking, ...parseBooking(bookingText), policy: toText(fromText(data.booking?.policy)) };
        if (data.booking || booking.services.length || booking.people.length || booking.closed.length) input.booking = booking;
      }
      if (canSell) {
        const seats = { ...data.seats, ...parseSeats(seatsText), policy: toText(fromText(data.seats?.policy)) };
        if (data.seats || seats.classes.length || seats.closed.length) input.seats = seats;
      }
      if (canTable) {
        const tables = { ...data.tables, ...parseTables(tablesText), policy: toText(fromText(data.tables?.policy)) };
        if (data.tables || tables.tables.length || tables.hours.length || tables.closed.length) input.tables = tables;
      }
      if (canRoom) {
        const rooms = { ...data.rooms, ...parseRooms(roomsText), policy: toText(fromText(data.rooms?.policy)), checkInTime: toText(fromText(data.rooms?.checkInTime)), checkOutTime: toText(fromText(data.rooms?.checkOutTime)) };
        if (data.rooms || rooms.rooms.length || rooms.closed.length) input.rooms = rooms;
      }
      if (canStore) {
        const store = { ...data.store, ...parseStore(storeText), policy: toText(fromText(data.store?.policy)), deliveryTime: toText(fromText(data.store?.deliveryTime)) };
        if (data.store || store.products.length || store.coupons.length) input.store = store;
      }
      const uploads = [];
      for (const [key, selected] of Object.entries(files)) {
        const read = await Promise.all(selected.map(readUpload));
        uploads.push(...read);
        if (key === "gallery") input.gallery = [...(data.gallery ?? []), ...read.map((u) => ({ image: u.name }))];
        else if (key !== "other" && read[0]) input[key] = read[0].name;
      }
      const detail = projectId ? await api(`projects/${projectId}/input`, "PUT", { input, uploads }) : await api("projects", "POST", { input, uploads });
      onSaved(detail);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="wizard">
      <p className="hint">
        Only enter facts the customer supplied. Missing details stay as clearly marked placeholders. For more than one language write the texts in the order shown under Website languages, separated by <code>{" // "}</code>.
      </p>
      {!projectId ? (
        <label className="import">
          Import details from a JSON file
          <input type="file" accept=".json,application/json" onChange={(e) => importJson(e.target.files?.[0])} />
        </label>
      ) : null}
      <fieldset>
        <legend>1. Customer and business</legend>
        {field("customerName", "Customer name *", { required: true })}
        {field("businessName", "Business name *", { required: true })}
        <label>
          Business category
          <select value={data.industryId} onChange={(e) => setData((d: any) => ({ ...d, industryId: e.target.value, templateId: registry.industries.find((i: any) => i.id === e.target.value).templates[0] }))}>
            {categories.map((c) => (
              <optgroup label={c} key={c}>
                {registry.industries.filter((i: any) => i.category === c).map((i: any) => (
                  <option value={i.id} key={i.id}>
                    {i.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {data.industryId === "custom" ? field("customIndustryName", "Custom category name") : null}
        {textField("tagline", "Tagline")}
        {textField("description", "Business description", true)}
        {pack ? (
          <p className="hint wide">
            <strong>{pack.name}:</strong> {pack.description}
          </p>
        ) : null}
        {industry?.complianceNotes.length ? <p className="warn wide">{industry.complianceNotes.join(" ")}</p> : null}
      </fieldset>
      <fieldset>
        <legend>2. Design</legend>
        <div className="templates wide">
          {templates.map((t: any) => (
            <button type="button" key={t.id} className={data.templateId === t.id ? "template selected" : "template"} aria-pressed={data.templateId === t.id} onClick={() => set("templateId", t.id)}>
              {t.preview ? <img src={t.preview} alt="" loading="lazy" /> : <span className="noimg" />}
              <strong>{t.name}</strong>
              <small>{rank(t.id) < 99 ? "Recommended · " : ""}{t.style}</small>
            </button>
          ))}
        </div>
        <label>
          Brand colour
          <span className="color">
            <input type="color" value={data.brand?.primary || "#1d4ed8"} onChange={(e) => set("brand", { ...data.brand, primary: e.target.value })} />
            <button type="button" onClick={() => set("brand", { primary: "", accent: "" })}>
              {data.brand?.primary ? "Use template colour" : "Template colour in use"}
            </button>
          </span>
        </label>
        {(["heading", "body"] as const).map((k) => (
          <label key={k}>
            {k === "heading" ? "Heading font" : "Body font"}
            <select value={data.fonts?.[k] ?? ""} onChange={(e) => set("fonts", { ...data.fonts, [k]: e.target.value || undefined })}>
              <option value="">Template default</option>
              {registry.fonts.map((f: string) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
        ))}
        <div className="wide">
          <span>Website languages</span>
          {LANGUAGES.map(([l, name]) => (
            <label className="check" key={l}>
              <input type="checkbox" checked={data.languages?.includes(l) ?? false} onChange={(e) => set("languages", e.target.checked ? [...(data.languages ?? []), l] : (data.languages ?? []).filter((x: string) => x !== l))} />
              {name}
            </label>
          ))}
          {(data.languages ?? []).filter((l: string) => !LANGUAGES.some(([code]) => code === l)).map((l: string) => (
            <label className="check" key={l}>
              <input type="checkbox" checked onChange={() => set("languages", data.languages.filter((x: string) => x !== l))} />
              Other language: {l}
            </label>
          ))}
          <label>
            Another language (two-letter code, such as pt or sw)
            <input
              maxLength={2}
              value={otherLanguage}
              placeholder="pt"
              onChange={(e) => {
                const code = e.target.value.toLowerCase().replace(/[^a-z]/g, "");
                setOtherLanguage(code);
                if (code.length === 2 && !(data.languages ?? []).includes(code)) {
                  set("languages", [...(data.languages ?? []), code]);
                  setOtherLanguage("");
                }
              }}
            />
          </label>
          <p className="hint">Texts are written for each language as <code>{textLanguageOrder().slice(0, Math.max(2, data.languages?.length ?? 1)).map((l) => LANGUAGES.find(([code]) => code === l)?.[1] ?? l).join(" // ")}</code>. The website's own buttons and messages exist in English and Hindi only; in any other language they show in English until a language pack is added. Check the pages in each language before delivery.</p>
        </div>
      </fieldset>
      <fieldset>
        <legend>3. Contact</legend>
        {field("phone", "Contact number")}
        {field("whatsapp", "WhatsApp number")}
        {field("email", "Email address", { type: "email" })}
        {textField("address", "Business address")}
        {field("city", "City")}
        {field("region", "State or region")}
        {field("postalCode", (data.country ?? "IN") === "IN" ? "PIN code" : "Postal code")}
        <label>
          Country
          <select value={data.country ?? "IN"} onChange={(e) => set("country", e.target.value)}>
            {COUNTRIES.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Currency of prices
          <select value={data.currency ?? "INR"} onChange={(e) => set("currency", e.target.value)}>
            {CURRENCIES.map(([code, name]) => (
              <option key={code} value={code}>
                {code} — {name}
              </option>
            ))}
          </select>
        </label>
        {field("mapUrl", "Google Maps link", { type: "url" })}
        {SOCIAL.map((s) => (
          <label key={s}>
            {s} link
            <input type="url" value={data.social?.[s] ?? ""} onChange={(e) => set("social", { ...data.social, [s]: e.target.value })} />
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>4. Content (one item per line)</legend>
        {LIST_FIELDS.filter(([key]) => lists[key] || (!listReplaced(pack, key) && (!PACK_ONLY[key] || packUses(PACK_ONLY[key])))).map(([key, label, format]) => (
          <label className="wide" key={key}>
            {label} <small>{format.replaceAll("{money}", data.currency ?? "INR")}</small>
            <textarea rows={3} value={lists[key] ?? ""} onChange={(e) => setLists((l) => ({ ...l, [key]: e.target.value }))} />
          </label>
        ))}
        <label className="wide">
          Menu <small># Category, then: Item | price | description | veg, non-veg or egg (only if the customer says)</small>
          <textarea rows={4} value={lists.menu ?? ""} onChange={(e) => setLists((l) => ({ ...l, menu: e.target.value }))} />
        </label>
      </fieldset>
      <fieldset>
        <legend>5. Images (customer-owned or properly licensed only)</legend>
        {fileField("logo", "Logo")}
        {fileField("heroImage", "Main (hero) image")}
        {fileField("aboutImage", "About image")}
        {fileField("gallery", "Add gallery images", true)}
        {fileField("other", "Other images named in the lists above", true)}
        {data.gallery?.length ? (
          <p className="wide">
            Gallery has {data.gallery.length} images.{" "}
            <button type="button" onClick={() => set("gallery", [])}>
              Clear gallery
            </button>
          </p>
        ) : null}
      </fieldset>
      <fieldset>
        <legend>6. Publishing and notes</legend>
        <label>
          Website type
          <select value={data.mode ?? "static"} onChange={(e) => set("mode", e.target.value)}>
            {registry.availableModes.map((m: string) => (
              <option value={m} key={m}>
                {MODE_LABELS[m] ?? m}
              </option>
            ))}
          </select>
        </label>
        {data.mode === "dynamic" ? (
          <p className="warn wide">
            A dynamic website needs Node.js 24 hosting with a persistent disk. It receives enquiries itself, so leave the form service address empty. To try its admin area, run <code>npm run uwe -- preview {projectId ?? "<project id>"}</code>.
          </p>
        ) : null}
        {field("siteUrl", "Website address (https://…)", { type: "url" })}
        {field("formEndpoint", "Enquiry form service address (optional)", { type: "url" })}
        {field("domain", "Domain details")}
        {field("hostingPreference", "Hosting preference")}
        <label className="wide">
          Customer-specific requirements (agency note, not published)
          <textarea rows={3} value={data.requirements ?? ""} onChange={(e) => set("requirements", e.target.value)} />
        </label>
      </fieldset>
      {canBook ? (
        <fieldset>
          <legend>7. Online booking (optional)</legend>
          <p className="hint wide">Visitors can book a free time once at least one person has working times. Enter only what the customer gave you; without it the website keeps the appointment request form. The owner can change all of this in the admin area.</p>
          {BOOKING_FIELDS.map(([key, label, format]) => (
            <label className="wide" key={key}>
              {label} <small>{format.replaceAll("{money}", data.currency ?? "INR")}</small>
              <textarea rows={3} value={bookingText[key]} onChange={(e) => setBookingText((t) => ({ ...t, [key]: e.target.value }))} />
            </label>
          ))}
          <label>
            When somebody books
            <select value={data.booking?.mode ?? "approval"} onChange={(e) => setRule("mode", e.target.value)}>
              <option value="approval">Staff confirm each booking</option>
              <option value="instant">Confirmed at once</option>
            </select>
          </label>
          {BOOKING_RULES.map(([key, label, usual]) => (
            <label key={key}>
              {label}
              <input type="number" min={0} value={data.booking?.[key] ?? usual} onChange={(e) => setRule(key, e.target.value === "" ? undefined : Number(e.target.value))} />
            </label>
          ))}
          <label className="wide">
            Cancellation and refund rules, in the customer's own words (needed when an advance is asked)
            <textarea rows={2} value={fromText(data.booking?.policy)} onChange={(e) => setRule("policy", e.target.value)} />
          </label>
        </fieldset>
      ) : null}
      {canSell ? (
        <fieldset>
          <legend>8. Class seats (optional)</legend>
          <p className="hint wide">Visitors can book seats of a class when at least one class is listed here. The class names, times, seats and prices must come from the customer. Without it the timetable stays a plain list. The owner can change all of this in the admin area.</p>
          {SEAT_FIELDS.map(([key, label, format]) => (
            <label className="wide" key={key}>
              {label} <small>{format.replaceAll("{money}", data.currency ?? "INR")}</small>
              <textarea rows={3} value={seatsText[key]} onChange={(e) => setSeatsText((t) => ({ ...t, [key]: e.target.value }))} />
            </label>
          ))}
          <label>
            When somebody books
            <select value={data.seats?.mode ?? "instant"} onChange={(e) => setSeatRule("mode", e.target.value)}>
              <option value="instant">Confirmed at once</option>
              <option value="approval">Staff confirm each booking</option>
            </select>
          </label>
          {SEAT_RULES.map(([key, label, usual]) => (
            <label key={key}>
              {label}
              <input type="number" min={0} value={data.seats?.[key] ?? usual} onChange={(e) => setSeatRule(key, e.target.value === "" ? undefined : Number(e.target.value))} />
            </label>
          ))}
          <label className="wide">
            Cancellation and refund rules, in the customer's own words (needed when an advance is asked)
            <textarea rows={2} value={fromText(data.seats?.policy)} onChange={(e) => setSeatRule("policy", e.target.value)} />
          </label>
        </fieldset>
      ) : null}
      {canTable ? (
        <fieldset>
          <legend>9. Table bookings (optional)</legend>
          <p className="hint wide">Visitors can book a table when at least one kind of table and one day's booking times are listed here. The tables, seats and times must come from the customer. Without it the table section stays a request form. The owner can change all of this in the admin area.</p>
          {TABLE_FIELDS.map(([key, label, format]) => (
            <label className="wide" key={key}>
              {label} <small>{format.replaceAll("{money}", data.currency ?? "INR")}</small>
              <textarea rows={3} value={tablesText[key]} onChange={(e) => setTablesText((t) => ({ ...t, [key]: e.target.value }))} />
            </label>
          ))}
          <label>
            When somebody books
            <select value={data.tables?.mode ?? "instant"} onChange={(e) => setTableRule("mode", e.target.value)}>
              <option value="instant">Confirmed at once</option>
              <option value="approval">Staff confirm each booking</option>
            </select>
          </label>
          {TABLE_RULES.map(([key, label, usual]) => (
            <label key={key}>
              {label}
              <input type="number" min={0} value={data.tables?.[key] ?? usual} onChange={(e) => setTableRule(key, e.target.value === "" ? undefined : Number(e.target.value))} />
            </label>
          ))}
          <label className="wide">
            Cancellation and refund rules, in the customer's own words (needed when an advance is asked)
            <textarea rows={2} value={fromText(data.tables?.policy)} onChange={(e) => setTableRule("policy", e.target.value)} />
          </label>
        </fieldset>
      ) : null}
      {canRoom ? (
        <fieldset>
          <legend>10. Room bookings (optional)</legend>
          <p className="hint wide">Visitors can book a room by the night when at least one kind of room is listed here. The rooms, guests and prices must come from the customer; a price is optional. Without it the stay section stays a request form. The owner can change all of this in the admin area.</p>
          {ROOM_FIELDS.map(([key, label, format]) => (
            <label className="wide" key={key}>
              {label} <small>{format.replaceAll("{money}", data.currency ?? "INR")}</small>
              <textarea rows={3} value={roomsText[key]} onChange={(e) => setRoomsText((t) => ({ ...t, [key]: e.target.value }))} />
            </label>
          ))}
          <label>
            When somebody books
            <select value={data.rooms?.mode ?? "approval"} onChange={(e) => setRoomRule("mode", e.target.value)}>
              <option value="approval">Staff confirm each booking</option>
              <option value="instant">Confirmed at once</option>
            </select>
          </label>
          {ROOM_RULES.map(([key, label, usual]) => (
            <label key={key}>
              {label}
              <input type="number" min={0} value={data.rooms?.[key] ?? usual} onChange={(e) => setRoomRule(key, e.target.value === "" ? undefined : Number(e.target.value))} />
            </label>
          ))}
          <label>
            Check-in time, in the customer's words (optional)
            <input value={fromText(data.rooms?.checkInTime)} onChange={(e) => setRoomRule("checkInTime", e.target.value)} />
          </label>
          <label>
            Check-out time, in the customer's words (optional)
            <input value={fromText(data.rooms?.checkOutTime)} onChange={(e) => setRoomRule("checkOutTime", e.target.value)} />
          </label>
          <label className="wide">
            Cancellation and refund rules, in the customer's own words (needed when an advance is asked)
            <textarea rows={2} value={fromText(data.rooms?.policy)} onChange={(e) => setRoomRule("policy", e.target.value)} />
          </label>
        </fieldset>
      ) : null}
      {canStore ? (
        <fieldset>
          <legend>11. Online store (optional)</legend>
          <p className="hint wide">Visitors can order products online when at least one product has a price here. List each product exactly as in the product list above; the price is in {cur} (up to two decimals, like 19.99) and must come from the customer. Pieces in stock are optional: leave them empty for a product that is not counted. Without prices the website keeps only the product enquiry. The owner can change all of this in the admin area.</p>
          <label className="wide">
            Products for sale <small>Name of a product | price in {cur} | pieces in stock (optional)</small>
            <textarea rows={4} value={storeText.products} onChange={(e) => setStoreText({ ...storeText, products: e.target.value })} />
          </label>
          <label className="wide">
            Choices with their own price or pieces (optional) <small>Product | choice, written as in the product's list of options | price in {cur} (empty: the product's) | pieces in stock (empty: shares the product's)</small>
            <textarea rows={3} value={storeText.choices} onChange={(e) => setStoreText({ ...storeText, choices: e.target.value })} />
          </label>
          <label className="wide">
            Discount codes (optional) <small>Code | 10% or an amount in {cur} | smallest order | most a percent takes off | first day (YYYY-MM-DD) | last day | orders allowed in all | one order for each phone (yes or no) | on (yes or no). Empty cells mean no limit; only offer discounts the customer really gives.</small>
            <textarea rows={3} value={storeText.coupons} onChange={(e) => setStoreText({ ...storeText, coupons: e.target.value })} />
          </label>
          {STORE_RULES.map(([key, label, usual]) => (
            <label key={key}>
              {label.replace("{money}", cur)}
              <input type="number" min={0} step={key === "maxQuantity" ? 1 : 0.01} value={data.store?.[key] ?? usual} onChange={(e) => setStoreRule(key, e.target.value === "" ? undefined : Number(e.target.value))} />
            </label>
          ))}
          <label>
            <input type="checkbox" checked={data.store?.cod ?? true} onChange={(e) => setStoreRule("cod", e.target.checked)} /> Customers may pay when the order arrives
          </label>
          <label>
            <input type="checkbox" checked={data.store?.pickup ?? false} onChange={(e) => setStoreRule("pickup", e.target.checked)} /> Customers may collect from the shop and pay there
          </label>
          <label>
            <input type="checkbox" checked={data.store?.online ?? true} onChange={(e) => setStoreRule("online", e.target.checked)} /> Customers may pay online (needs the customer's own payment account: Razorpay or Stripe)
          </label>
          <label>
            How long delivery takes, in the customer's words (optional)
            <input value={fromText(data.store?.deliveryTime)} onChange={(e) => setStoreRule("deliveryTime", e.target.value)} />
          </label>
          <label className="wide">
            Delivery, returns and refunds, in the customer's own words (needed before delivery)
            <textarea rows={2} value={fromText(data.store?.policy)} onChange={(e) => setStoreRule("policy", e.target.value)} />
          </label>
        </fieldset>
      ) : null}
      {data.mode === "dynamic" ? (
        <fieldset>
          <legend>12. Invoices (optional)</legend>
          <label className="check">
            <input type="checkbox" checked={Boolean(data.invoicing)} onChange={(e) => set("invoicing", e.target.checked)} /> Staff write, issue and print invoices (the owner types the tax number and wording in the website's own invoice settings)
          </label>
        </fieldset>
      ) : null}
      {error ? (
        <pre className="error" role="alert">
          {error}
        </pre>
      ) : null}
      <button type="submit" className="primary" disabled={saving}>
        {saving ? "Saving…" : projectId ? "Save details" : "Create project"}
      </button>
    </form>
  );
}
