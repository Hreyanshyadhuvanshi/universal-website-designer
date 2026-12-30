/**
 * End-to-end demonstration with a clearly fictional business:
 * create → generate → quality check → draft export → independent verification,
 * once as a static website, once as a dynamic one, once as a clinic, a gym, a restaurant, a coaching institute, a hotel, a property agency, a saree shop, a firm of accountants, an electrician, a photographer, a salon that takes bookings, a gym that sells class seats, a restaurant that books tables and a hotel that books rooms and a shop that sells online.
 * All exports stay drafts because only a person may approve a website.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { exportProject } from "@uwe/export-engine";
import { ENGINE_ROOT, writeJson } from "@uwe/engine/paths";
import { createProject, generate, importFiles, listProjects, originalsDir, updateInput } from "@uwe/engine/project";
import { runQc } from "@uwe/quality-engine";

const demoDir = join(ENGINE_ROOT, "assets", "shared", "demo");
const L = (en: string, hi: string) => ({ en, hi });

/** Abstract artwork made here, so the demo needs no third-party photographs. */
function artwork(width: number, height: number, a: string, b: string, c: string, seed: number): string {
  const shapes = Array.from({ length: 7 }, (_, i) => {
    const x = ((seed * 97 + i * 233) % 100) / 100;
    const y = ((seed * 53 + i * 149) % 100) / 100;
    const size = Math.round(height * (0.18 + ((i * 37 + seed) % 30) / 100));
    return i % 2
      ? `<circle cx="${Math.round(x * width)}" cy="${Math.round(y * height)}" r="${size / 1.6}" fill="${i % 3 ? b : c}" opacity="0.55"/>`
      : `<rect x="${Math.round(x * width - size / 2)}" y="${Math.round(y * height - size / 2)}" width="${size}" height="${size}" rx="${size / 6}" fill="${c}" opacity="0.4" transform="rotate(${(i * 23 + seed * 11) % 70} ${Math.round(x * width)} ${Math.round(y * height)})"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${a}"/>${shapes}</svg>`;
}

export function writeDemoInput(dir = demoDir): string {
  mkdirSync(dir, { recursive: true });
  const art = [
    ["hero.svg", artwork(1600, 1900, "#dbe6fb", "#1d4ed8", "#14b8a6", 3)],
    ["about.svg", artwork(1500, 1200, "#e6f4f1", "#14b8a6", "#1d4ed8", 8)],
    ["work-1.svg", artwork(1200, 1200, "#eef1f8", "#1d4ed8", "#f59e0b", 5)],
    ["work-2.svg", artwork(1200, 900, "#fdf2e3", "#f59e0b", "#14b8a6", 12)],
    ["work-3.svg", artwork(1200, 1500, "#ecebfb", "#6d5bd0", "#1d4ed8", 17)],
  ] as const;
  for (const [name, svg] of art) writeFileSync(join(dir, name), svg);
  writeFileSync(
    join(dir, "services.csv"),
    [
      "name,name_hi,summary,summary_hi,price,duration",
      'Document assistance,दस्तावेज़ सहायता,"Help with preparing, copying and organising everyday paperwork.","रोज़ के कागज़ात तैयार करने, कॉपी करने और व्यवस्थित रखने में मदद।",,',
      'Office supplies,ऑफ़िस सामान,"Stationery and consumables for small offices and homes.","छोटे दफ़्तरों और घरों के लिए स्टेशनरी और ज़रूरी सामान।",,',
      'Printing and binding,प्रिंटिंग और बाइंडिंग,"Black and white or colour printing with simple binding.","साधारण बाइंडिंग के साथ ब्लैक एंड व्हाइट या रंगीन प्रिंटिंग।",,',
      'Local delivery,लोकल डिलीवरी,"Delivery of orders within the local area, by arrangement.","पहले से तय करने पर आसपास के क्षेत्र में ऑर्डर की डिलीवरी।",,',
    ].join("\n"),
  );
  const input = {
    customerName: "Demo customer (fictional)",
    businessName: "Navkiran Business Services",
    industryId: "general-business",
    templateId: "business-modern",
    tagline: L("Everyday business support, in one place", "रोज़मर्रा की कारोबारी मदद, एक ही जगह"),
    description: L(
      "Navkiran Business Services is a fictional shop used to demonstrate this website engine. It offers paperwork help, printing and office supplies.",
      "नवकिरण बिज़नेस सर्विसेज़ इस वेबसाइट इंजन को दिखाने के लिए बनाया गया एक काल्पनिक व्यवसाय है। यहाँ कागज़ात में मदद, प्रिंटिंग और ऑफ़िस का सामान मिलता है।",
    ),
    phone: "+91 00000 00000",
    whatsapp: "+91 00000 00000",
    email: "hello@example.com",
    address: L("12 Example Market", "12 एग्ज़ाम्पल मार्केट"),
    city: "Demo Nagar",
    region: "Haryana",
    postalCode: "000000",
    hours: [
      { days: L("Monday to Saturday", "सोमवार से शनिवार"), time: "10:00 – 19:00" },
      { days: L("Sunday", "रविवार"), time: L("Closed", "बंद") },
    ],
    servicesCsv: "services.csv",
    highlights: [
      { title: L("One counter", "एक ही काउंटर"), text: L("Paperwork, printing and supplies together.", "कागज़ात, प्रिंटिंग और सामान एक साथ।") },
      { title: L("Order by message", "संदेश से ऑर्डर"), text: L("Send your requirement on WhatsApp.", "अपनी ज़रूरत व्हाट्सऐप पर भेजें।") },
      { title: L("Prices first", "पहले कीमत"), text: L("Rates are confirmed before work begins.", "काम शुरू होने से पहले दाम तय होते हैं।") },
    ],
    faqs: [
      { q: L("Can I send files before visiting?", "क्या आने से पहले फ़ाइल भेज सकते हैं?"), a: L("Yes, share them on WhatsApp or email and mention how many copies you need.", "हाँ, उन्हें व्हाट्सऐप या ईमेल पर भेजें और बताएँ कि कितनी कॉपी चाहिए।") },
      { q: L("Do you deliver?", "क्या डिलीवरी होती है?"), a: L("Local delivery can be arranged. Ask when you place the order.", "लोकल डिलीवरी तय की जा सकती है। ऑर्डर देते समय पूछें।") },
    ],
    heroImage: "hero.svg",
    aboutImage: "about.svg",
    gallery: [
      { image: "work-1.svg", caption: L("Demonstration artwork 1", "प्रदर्शन चित्र 1") },
      { image: "work-2.svg", caption: L("Demonstration artwork 2", "प्रदर्शन चित्र 2") },
      { image: "work-3.svg", caption: L("Demonstration artwork 3", "प्रदर्शन चित्र 3") },
    ],
    modules: ["contact-enquiry", "services", "portfolio"],
    languages: ["en", "hi"],
    siteUrl: "https://www.example.com",
  };
  const file = join(dir, "demo-input.json");
  writeJson(file, input);
  return file;
}

const file = writeDemoInput();
const { readJson } = await import("@uwe/engine/paths");
const input = readJson(file) as Record<string, unknown>;

// DEMO_PART=1/2 and 2/2, each with its own UWE_DATA_DIR, share the demos between two runs.
const [part = 1, parts = 1] = (process.env.DEMO_PART ?? "1/1").split("/").map(Number);
let turn = 0;
async function deliver(customerName: string, data: Record<string, unknown>): Promise<boolean> {
  if (turn++ % parts !== part - 1) return true;
  const existing = listProjects().find((p) => p.customerName === customerName && !p.archived);
  // A demo made before keeps its own input; it is brought up to date so that it shows what the demo now says.
  const record = existing ? updateInput(existing.id, importFiles({ ...data, customerName }, demoDir, originalsDir(existing.id))) : createProject({ ...data, customerName }, { importFrom: demoDir });
  console.log(`Project: ${record.id}${existing ? " (reused)" : " (created)"} — ${customerName}`);

  const generated = await generate(record.id, { overwrite: true });
  console.log(`Generated in ${generated.timings.generationMs} ms`);

  const qc = await runQc(record.id);
  console.log(`Quality check in ${(qc.durationMs / 1000).toFixed(1)} s`);
  for (const c of qc.checks) console.log(`  ${c.result.padEnd(14)} ${c.name}${c.result === "PASS" ? "" : ` — ${c.detail}`}`);

  const exported = await exportProject(record.id, { draft: true });
  console.log(`Draft export in ${(exported.durationMs / 1000).toFixed(1)} s`);
  for (const c of exported.checks) console.log(`  ${c.result.padEnd(14)} ${c.name} — ${c.detail}`);
  console.log(`Package: ${exported.zip}`);
  const ready = qc.deliveryReady && exported.verified;
  console.log(`Automated delivery readiness: ${ready ? "YES (still needs human approval)" : "NO"}
`);
  return ready;
}

console.log("Static website");
const staticReady = await deliver("Demo customer (fictional)", input);
console.log("Dynamic website (own server, database, sign-in, enquiries, content editing)");
const dynamicReady = await deliver("Demo customer (fictional, dynamic)", { ...input, mode: "dynamic" });
console.log("Clinic website (clinic pack: appointment requests, doctor details)");
const clinicReady = await deliver("Demo customer (fictional, clinic)", {
  ...input,
  mode: "dynamic",
  businessName: "Sample Sehat Clinic",
  industryId: "clinic",
  templateId: "clinic-calm",
  tagline: L("A fictional clinic for demonstration", "प्रदर्शन के लिए एक काल्पनिक क्लिनिक"),
  description: L(
    "Sample Sehat Clinic is a fictional clinic used to demonstrate this website engine. Its doctors, qualifications and numbers are made-up samples.",
    "सैंपल सेहत क्लिनिक इस वेबसाइट इंजन को दिखाने के लिए बनाया गया एक काल्पनिक क्लिनिक है। इसके डॉक्टर, योग्यता और नंबर सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [
    { name: L("General consultation", "सामान्य परामर्श"), summary: L("Sample service.", "नमूना सेवा।") },
    { name: L("Follow-up visit", "दोबारा जाँच"), summary: L("Sample service.", "नमूना सेवा।") },
  ],
  team: ["One", "Two"].map((n, i) => ({
    name: L(`Sample Doctor ${n}`, `नमूना डॉक्टर ${i + 1}`),
    role: L("Sample role", "नमूना पद"),
    qualifications: L("Sample qualification (fictional)", "नमूना योग्यता (काल्पनिक)"),
    registration: `SAMPLE-000${i + 1}`,
    timings: L("Monday to Saturday, 10:00 – 13:00", "सोमवार से शनिवार, 10:00 – 13:00"),
  })),
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real clinic?", "क्या यह असली क्लिनिक है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
});
console.log("Fitness website (fitness pack: plans, class timetable, appointment requests)");
const fitnessData = {
  ...input,
  mode: "dynamic",
  businessName: "Sample Kadam Fitness",
  industryId: "gym",
  templateId: "atelier-salon",
  tagline: L("A fictional gym for demonstration", "प्रदर्शन के लिए एक काल्पनिक जिम"),
  description: L(
    "Sample Kadam Fitness is a fictional gym used to demonstrate this website engine. Its trainers, classes and prices are made-up samples.",
    "सैंपल कदम फ़िटनेस इस वेबसाइट इंजन को दिखाने के लिए बनाया गया एक काल्पनिक जिम है। इसके ट्रेनर, क्लास और दाम सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [
    { name: L("Strength training", "ताक़त की ट्रेनिंग"), summary: L("Sample service.", "नमूना सेवा।") },
    { name: L("Yoga class", "योग क्लास"), summary: L("Sample service.", "नमूना सेवा।") },
  ],
  team: [{ name: L("Sample Trainer", "नमूना ट्रेनर"), role: L("Sample role", "नमूना पद"), timings: L("Monday to Saturday, 06:00 – 10:00", "सोमवार से शनिवार, 06:00 – 10:00") }],
  plans: [
    { name: L("Sample monthly plan", "नमूना मासिक प्लान"), price: "₹000", period: L("per month", "प्रति माह"), features: L("Sample point one\nSample point two", "नमूना बात एक\nनमूना बात दो") },
    { name: L("Sample quarterly plan", "नमूना तिमाही प्लान"), price: "₹0,000", period: L("for three months", "तीन महीने के लिए"), features: L("Sample point one", "नमूना बात एक") },
  ],
  classes: [
    { day: L("Monday", "सोमवार"), time: "06:00 – 07:00", name: L("Sample class", "नमूना क्लास"), trainer: L("Sample Trainer", "नमूना ट्रेनर") },
    { day: L("Wednesday", "बुधवार"), time: "18:00 – 19:00", name: L("Sample class", "नमूना क्लास"), trainer: L("Sample Trainer", "नमूना ट्रेनर") },
  ],
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real gym?", "क्या यह असली जिम है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
};
const fitnessReady = await deliver("Demo customer (fictional, fitness)", fitnessData);
console.log("Restaurant website (dining pack: menu with food marks, table and party-order requests)");
const diningData = {
  ...input,
  mode: "dynamic",
  businessName: "Sample Swad Kitchen",
  industryId: "restaurant",
  templateId: "table-restaurant",
  tagline: L("A fictional restaurant for demonstration", "प्रदर्शन के लिए एक काल्पनिक रेस्टोरेंट"),
  description: L(
    "Sample Swad Kitchen is a fictional restaurant used to demonstrate this website engine. Its dishes and prices are made-up samples.",
    "सैंपल स्वाद किचन इस वेबसाइट इंजन को दिखाने के लिए बनाया गया एक काल्पनिक रेस्टोरेंट है। इसके पकवान और दाम सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [],
  menu: [
    {
      category: L("Starters", "स्टार्टर"),
      items: [
        { name: L("Sample starter", "नमूना स्टार्टर"), price: "₹000", description: L("Sample dish.", "नमूना पकवान।"), diet: "veg" },
        { name: L("Sample egg dish", "नमूना अंडा पकवान"), price: "₹000", diet: "egg" },
      ],
    },
    { category: L("Main course", "मेन कोर्स"), items: [{ name: L("Sample main dish", "नमूना मुख्य पकवान"), price: "₹000", diet: "nonveg" }] },
  ],
  team: [{ name: L("Sample Cook", "नमूना रसोइया"), role: L("Sample role", "नमूना पद") }],
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real restaurant?", "क्या यह असली रेस्टोरेंट है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
};
const diningReady = await deliver("Demo customer (fictional, restaurant)", diningData);
console.log("Coaching website (education pack: batches, admission enquiries)");
const educationReady = await deliver("Demo customer (fictional, coaching)", {
  ...input,
  mode: "dynamic",
  businessName: "Sample Gyan Classes",
  industryId: "coaching-institute",
  templateId: "academy-bright",
  tagline: L("A fictional coaching institute for demonstration", "प्रदर्शन के लिए एक काल्पनिक कोचिंग संस्थान"),
  description: L(
    "Sample Gyan Classes is a fictional coaching institute used to demonstrate this website engine. Its courses, batches, teachers and fees are made-up samples.",
    "सैंपल ज्ञान क्लासेस इस वेबसाइट इंजन को दिखाने के लिए बनाया गया एक काल्पनिक कोचिंग संस्थान है। इसके कोर्स, बैच, शिक्षक और फ़ीस सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [
    { name: L("Sample maths course", "नमूना गणित कोर्स"), summary: L("Sample course.", "नमूना कोर्स।"), price: "₹000", duration: L("00 months", "00 महीने") },
    { name: L("Sample science course", "नमूना विज्ञान कोर्स"), summary: L("Sample course.", "नमूना कोर्स।"), price: "₹000" },
  ],
  batches: [
    { name: L("Sample morning batch", "नमूना सुबह का बैच"), course: L("Sample maths course", "नमूना गणित कोर्स"), starts: L("Sample date", "नमूना तारीख़"), days: L("Monday to Friday", "सोमवार से शुक्रवार"), time: "07:00 – 08:30", teacher: L("Sample Teacher", "नमूना शिक्षक") },
    { name: L("Sample evening batch", "नमूना शाम का बैच"), course: L("Sample science course", "नमूना विज्ञान कोर्स"), starts: L("Sample date", "नमूना तारीख़"), days: L("Saturday and Sunday", "शनिवार और रविवार"), time: "17:00 – 19:00" },
  ],
  team: [{ name: L("Sample Teacher", "नमूना शिक्षक"), role: L("Sample role", "नमूना पद") }],
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real institute?", "क्या यह असली संस्थान है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
});
console.log("Hotel website (stay pack: rooms, booking requests)");
const stayData = {
  ...input,
  mode: "dynamic",
  businessName: "Sample Pahadi Stay",
  industryId: "hotel",
  templateId: "stay-resort",
  tagline: L("A fictional hotel for demonstration", "प्रदर्शन के लिए एक काल्पनिक होटल"),
  description: L(
    "Sample Pahadi Stay is a fictional hotel used to demonstrate this website engine. Its rooms, facilities and tariffs are made-up samples.",
    "सैंपल पहाड़ी स्टे इस वेबसाइट इंजन को दिखाने के लिए बनाया गया एक काल्पनिक होटल है। इसके कमरे, सुविधाएँ और किराए सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [
    { name: L("Sample double room", "नमूना डबल कमरा"), summary: L("Sample room.", "नमूना कमरा।"), price: "₹0,000", duration: L("per night", "प्रति रात"), capacity: L("Up to 2 guests", "2 मेहमानों तक"), features: L("Sample facility one\nSample facility two", "नमूना सुविधा एक\nनमूना सुविधा दो"), image: "work-1.svg" },
    { name: L("Sample family room", "नमूना फ़ैमिली कमरा"), summary: L("Sample room.", "नमूना कमरा।"), price: "₹0,000", duration: L("per night", "प्रति रात"), capacity: L("Up to 4 guests", "4 मेहमानों तक"), features: L("Sample facility one", "नमूना सुविधा एक") },
  ],
  team: [{ name: L("Sample Host", "नमूना मेज़बान"), role: L("Sample role", "नमूना पद") }],
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real hotel?", "क्या यह असली होटल है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
};
const stayReady = await deliver("Demo customer (fictional, hotel)", stayData);
console.log("Property website (property pack: list that narrows, property pages, site visit requests)");
const propertyReady = await deliver("Demo customer (fictional, property)", {
  ...input,
  mode: "dynamic",
  businessName: "Sample Aangan Estates",
  industryId: "real-estate",
  templateId: "estate-prime",
  tagline: L("A fictional property agency for demonstration", "प्रदर्शन के लिए एक काल्पनिक प्रॉपर्टी एजेंसी"),
  description: L(
    "Sample Aangan Estates is a fictional property agency used to demonstrate this website engine. Its listings, prices, areas and numbers are made-up samples.",
    "सैंपल आँगन एस्टेट्स इस वेबसाइट इंजन को दिखाने के लिए बनाई गई एक काल्पनिक प्रॉपर्टी एजेंसी है। इसकी प्रॉपर्टी, कीमत, क्षेत्रफल और नंबर सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [],
  properties: [
    { name: L("Sample two-bedroom flat", "नमूना दो कमरों का फ़्लैट"), purpose: "sale", type: "apartment", status: "ready", location: L("Sample Nagar", "सैंपल नगर"), price: L("₹00 lakh", "₹00 लाख"), size: L("000 sq ft", "000 वर्ग फ़ुट"), configuration: "2 BHK", summary: L("Sample listing.", "नमूना प्रॉपर्टी।"), description: L("A made-up flat used to show the layout.", "लेआउट दिखाने के लिए बनाया गया काल्पनिक फ़्लैट।"), features: L("Sample feature one\nSample feature two", "नमूना खूबी एक\nनमूना खूबी दो"), registration: "SAMPLE-0000", image: "work-1.svg" },
    { name: L("Sample corner plot", "नमूना कोने का प्लॉट"), purpose: "sale", type: "plot", location: L("Demo Vihar", "डेमो विहार"), price: L("₹00 lakh", "₹00 लाख"), size: L("000 sq yd", "000 वर्ग गज़"), summary: L("Sample listing.", "नमूना प्रॉपर्टी।"), image: "work-2.svg" },
    { name: L("Sample shop on rent", "नमूना किराए की दुकान"), purpose: "rent", type: "shop", location: L("Sample Nagar", "सैंपल नगर"), price: L("₹0,000 per month", "₹0,000 प्रति माह"), summary: L("Sample listing.", "नमूना प्रॉपर्टी।") },
    { name: L("Sample house", "नमूना मकान"), purpose: "sale", type: "house", status: "sold", location: L("Demo Vihar", "डेमो विहार"), configuration: "3 BHK", summary: L("Sample listing.", "नमूना प्रॉपर्टी।"), image: "work-3.svg" },
  ],
  team: [{ name: L("Sample Advisor", "नमूना सलाहकार"), role: L("Sample role", "नमूना पद") }],
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real agency?", "क्या यह असली एजेंसी है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
});
console.log("Shop website (retail pack: catalogue that narrows, product pages, product enquiries)");
const retailData = {
  ...input,
  mode: "dynamic",
  businessName: "Sample Rang Sarees",
  industryId: "saree-store",
  templateId: "boutique-saree",
  tagline: L("A fictional saree shop for demonstration", "प्रदर्शन के लिए एक काल्पनिक साड़ी की दुकान"),
  description: L(
    "Sample Rang Sarees is a fictional shop used to demonstrate this website engine. Its products, prices and item codes are made-up samples.",
    "सैंपल रंग साड़ीज़ इस वेबसाइट इंजन को दिखाने के लिए बनाई गई एक काल्पनिक दुकान है। इसके सामान, कीमत और कोड सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [],
  products: [
    { name: L("Sample silk saree", "नमूना रेशमी साड़ी"), category: L("Silk", "रेशम"), availability: "available", price: L("₹0,000", "₹0,000"), summary: L("Sample product.", "नमूना सामान।"), description: L("A made-up saree used to show the layout.", "लेआउट दिखाने के लिए बनाई गई काल्पनिक साड़ी।"), options: L("Sample red, Sample green, Sample blue", "नमूना लाल, नमूना हरा, नमूना नीला"), code: "SAMPLE-1", features: L("Sample detail one\nSample detail two", "नमूना विवरण एक\nनमूना विवरण दो"), image: "work-3.svg" },
    { name: L("Sample wedding saree", "नमूना शादी की साड़ी"), category: L("Silk", "रेशम"), availability: "order", price: L("₹00,000", "₹00,000"), summary: L("Sample product.", "नमूना सामान।"), image: "work-1.svg" },
    { name: L("Sample cotton saree", "नमूना सूती साड़ी"), category: L("Cotton", "सूती"), availability: "available", price: L("₹000", "₹000"), summary: L("Sample product.", "नमूना सामान।"), image: "work-2.svg" },
    { name: L("Sample printed saree", "नमूना छपाई वाली साड़ी"), category: L("Cotton", "सूती"), availability: "out", price: L("₹000", "₹000"), summary: L("Sample product.", "नमूना सामान।") },
  ],
  team: [{ name: L("Sample Owner", "नमूना मालिक"), role: L("Sample role", "नमूना पद") }],
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real shop?", "क्या यह असली दुकान है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
};
const retailReady = await deliver("Demo customer (fictional, shop)", retailData);
console.log("Professional website (professional pack: consultation requests, documents to keep ready)");
const professionalReady = await deliver("Demo customer (fictional, accountants)", {
  ...input,
  mode: "dynamic",
  invoicing: true,
  businessName: "Sample Hisab Associates",
  industryId: "chartered-accountant",
  templateId: "counsel-classic",
  tagline: L("A fictional accounts office for demonstration", "प्रदर्शन के लिए एक काल्पनिक अकाउंट्स कार्यालय"),
  description: L(
    "Sample Hisab Associates is a fictional office used to demonstrate this website engine. Its services, fees and document lists are made-up samples.",
    "सैंपल हिसाब एसोसिएट्स इस वेबसाइट इंजन को दिखाने के लिए बनाया गया एक काल्पनिक कार्यालय है। इसकी सेवाएँ, फ़ीस और दस्तावेज़ों की सूचियाँ सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [
    { name: L("Sample filing service", "नमूना फ़ाइलिंग सेवा"), summary: L("Sample service.", "नमूना सेवा।"), price: L("₹0,000", "₹0,000"), documents: L("Sample document one\nSample document two\nSample document three", "नमूना दस्तावेज़ एक\nनमूना दस्तावेज़ दो\nनमूना दस्तावेज़ तीन") },
    { name: L("Sample registration service", "नमूना पंजीकरण सेवा"), summary: L("Sample service.", "नमूना सेवा।"), documents: L("Sample document four\nSample document five", "नमूना दस्तावेज़ चार\nनमूना दस्तावेज़ पाँच") },
    { name: L("Sample advice meeting", "नमूना सलाह बैठक"), summary: L("Sample service.", "नमूना सेवा।") },
  ],
  team: [{ name: L("Sample Partner", "नमूना साझेदार"), role: L("Sample role", "नमूना पद") }],
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real office?", "क्या यह असली कार्यालय है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
});
console.log("Trades website (trades pack: service requests with address and area, job status)");
const tradesReady = await deliver("Demo customer (fictional, electrician)", {
  ...input,
  mode: "dynamic",
  businessName: "Sample Bijli Services",
  industryId: "electrician",
  templateId: "fix-pro",
  // A form with questions of the business's own: not one of the standard requests
  customForms: [
    {
      id: "wiring-quote",
      title: L("Ask for a wiring quote", "वायरिंग का अनुमान माँगें"),
      intro: L("Tell us about the place and we will call you. Sample form.", "जगह के बारे में बताएँ, हम आपको फ़ोन करेंगे। नमूना फ़ॉर्म।"),
      thanks: L("Thank you. We will call you about the quote.", "धन्यवाद। हम अनुमान के बारे में आपको फ़ोन करेंगे।"),
      fields: [
        { id: "name", label: L("Your name", "आपका नाम"), kind: "text", required: true },
        { id: "phone", label: L("Phone number", "फ़ोन नंबर"), kind: "phone", required: true },
        { id: "place", label: L("Kind of place", "जगह का प्रकार"), kind: "choice", required: true, options: [L("House", "मकान"), L("Shop", "दुकान"), L("Office", "कार्यालय")] },
        { id: "rooms", label: L("Number of rooms", "कमरों की संख्या"), kind: "number" },
        { id: "work", label: L("Kind of work", "काम का प्रकार"), kind: "choices", options: [L("New wiring", "नई वायरिंग"), L("Repair", "मरम्मत"), L("Lights and fans", "लाइट और पंखे")] },
        { id: "day", label: L("Day you prefer", "पसंदीदा दिन"), kind: "date" },
        { id: "notes", label: L("Anything else", "और कुछ"), kind: "longtext" },
      ],
    },
  ],
  tagline: L("A fictional electrician for demonstration", "प्रदर्शन के लिए एक काल्पनिक इलेक्ट्रीशियन"),
  description: L(
    "Sample Bijli Services is a fictional business used to demonstrate this website engine. Its services, rates and areas are made-up samples.",
    "सैंपल बिजली सर्विसेज़ इस वेबसाइट इंजन को दिखाने के लिए बनाया गया एक काल्पनिक व्यवसाय है। इसकी सेवाएँ, रेट और इलाक़े सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [
    { name: L("Sample wiring work", "नमूना वायरिंग का काम"), summary: L("Sample service.", "नमूना सेवा।"), price: L("₹000", "₹000") },
    { name: L("Sample appliance fitting", "नमूना उपकरण फ़िटिंग"), summary: L("Sample service.", "नमूना सेवा।") },
    { name: L("Sample fault check", "नमूना ख़राबी जाँच"), summary: L("Sample service.", "नमूना सेवा।") },
  ],
  areas: [{ name: L("Sample Nagar", "सैंपल नगर"), note: L("Sample note", "नमूना टिप्पणी") }, { name: L("Demo Vihar", "डेमो विहार") }, { name: L("Sample Colony", "सैंपल कॉलोनी") }],
  team: [{ name: L("Sample Electrician", "नमूना इलेक्ट्रीशियन"), role: L("Sample role", "नमूना पद") }],
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real business?", "क्या यह असली व्यवसाय है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
});
console.log("Photographer website (events pack: pieces of work, date enquiries)");
const creativeReady = await deliver("Demo customer (fictional, photographer)", {
  ...input,
  mode: "dynamic",
  businessName: "Sample Tasveer Studio",
  industryId: "photographer",
  templateId: "lens-portfolio",
  tagline: L("A fictional photo studio for demonstration", "प्रदर्शन के लिए एक काल्पनिक फ़ोटो स्टूडियो"),
  description: L(
    "Sample Tasveer Studio is a fictional business used to demonstrate this website engine. Its work, packages and prices are made-up samples.",
    "सैंपल तस्वीर स्टूडियो इस वेबसाइट इंजन को दिखाने के लिए बनाया गया एक काल्पनिक व्यवसाय है। इसका काम, पैकेज और कीमतें सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [
    { name: L("Sample wedding package", "नमूना शादी पैकेज"), summary: L("Sample service.", "नमूना सेवा।"), price: L("₹00,000", "₹00,000") },
    { name: L("Sample portrait session", "नमूना पोर्ट्रेट सेशन"), summary: L("Sample service.", "नमूना सेवा।") },
  ],
  works: [
    { name: L("Sample celebration", "नमूना समारोह"), category: L("Sample weddings", "नमूना शादियाँ"), when: L("Sample year", "नमूना साल"), location: L("Sample Nagar", "सैंपल नगर"), summary: L("Sample work.", "नमूना काम।"), description: L("A made-up piece used to show the layout.", "लेआउट दिखाने के लिए बनाया गया काल्पनिक काम।"), image: "work-1.svg", photos: ["work-2.svg", "work-3.svg"] },
    { name: L("Sample portrait set", "नमूना पोर्ट्रेट"), category: L("Sample portraits", "नमूना पोर्ट्रेट"), summary: L("Sample work.", "नमूना काम।"), image: "work-3.svg" },
    { name: L("Sample short film", "नमूना छोटी फ़िल्म"), category: L("Sample films", "नमूना फ़िल्में"), summary: L("Sample work.", "नमूना काम।"), image: "work-2.svg", video: "https://example.com/sample-video" },
  ],
  team: [{ name: L("Sample Photographer", "नमूना फ़ोटोग्राफ़र"), role: L("Sample role", "नमूना पद") }],
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real studio?", "क्या यह असली स्टूडियो है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
});
console.log("Salon website (appointment booking: free times, private link, staff calendar)");
const bookingReady = await deliver("Demo customer (fictional, salon with booking)", {
  ...input,
  mode: "dynamic",
  businessName: "Sample Nikhar Salon",
  industryId: "salon",
  templateId: "atelier-salon",
  tagline: L("A fictional salon for demonstration", "प्रदर्शन के लिए एक काल्पनिक सैलून"),
  description: L(
    "Sample Nikhar Salon is a fictional business used to demonstrate this website engine. Its staff, times, services and prices are made-up samples.",
    "सैंपल निखार सैलून इस वेबसाइट इंजन को दिखाने के लिए बनाया गया एक काल्पनिक व्यवसाय है। इसके कर्मचारी, समय, सेवाएँ और दाम सिर्फ़ नमूने हैं।",
  ),
  servicesCsv: undefined,
  services: [
    { name: L("Sample haircut", "नमूना हेयरकट"), summary: L("Sample service.", "नमूना सेवा।"), price: "₹000", category: L("Sample hair", "नमूना बाल") },
    { name: L("Sample facial", "नमूना फ़ेशियल"), summary: L("Sample service.", "नमूना सेवा।"), price: "₹000", category: L("Sample skin", "नमूना त्वचा") },
  ],
  team: [
    { name: L("Sample Stylist", "नमूना स्टाइलिस्ट"), role: L("Sample role", "नमूना पद") },
    { name: L("Sample Beautician", "नमूना ब्यूटीशियन"), role: L("Sample role", "नमूना पद") },
  ],
  highlights: [{ title: L("Sample point", "नमूना बात"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") }],
  faqs: [{ q: L("Is this a real salon?", "क्या यह असली सैलून है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
  booking: {
    policy: L("Sample policy: replace with the salon's own words.", "नमूना नीति: इसकी जगह सैलून के अपने शब्द लिखें।"),
    services: [{ name: "Sample haircut", minutes: 30, buffer: 10 }, { name: "Sample facial", minutes: 60, buffer: 15 }],
    people: [
      { name: L("Sample Stylist", "नमूना स्टाइलिस्ट"), services: ["Sample haircut"], hours: [1, 2, 3, 4, 5, 6].flatMap((day) => [{ day, from: "10:00", to: "13:00" }, { day, from: "14:00", to: "19:00" }]) },
      { name: L("Sample Beautician", "नमूना ब्यूटीशियन"), services: [], hours: [0, 2, 3, 4, 5, 6].map((day) => ({ day, from: "11:00", to: "18:00" })) },
    ],
    closed: [],
  },
});
console.log("Gym website (class seats: a class timetable that sells seats, with a private link and a register for staff)");
const seatsReady = await deliver("Demo customer (fictional, gym with class seats)", {
  ...fitnessData,
  businessName: "Sample Dum Fitness",
  tagline: L("A fictional gym that sells class seats", "कक्षा की सीटें बेचने वाला एक काल्पनिक जिम"),
  description: L(
    "Sample Dum Fitness is a fictional gym used to demonstrate class seats. Its classes, seats and times are made-up samples.",
    "सैंपल दम फ़िटनेस कक्षा की सीटें दिखाने के लिए बनाया गया एक काल्पनिक जिम है। इसकी क्लास, सीटें और समय नमूना हैं।",
  ),
  seats: {
    policy: L("Sample policy: replace with the gym's own words.", "नमूना नीति: इसकी जगह जिम के अपने शब्द लिखें।"),
    mode: "instant",
    classes: [
      { name: L("Sample morning class", "नमूना सुबह की क्लास"), trainer: L("Sample Trainer", "नमूना ट्रेनर"), days: [1, 3, 5], time: "06:00", minutes: 60, seats: 12 },
      { name: L("Sample evening class", "नमूना शाम की क्लास"), trainer: L("Sample Trainer", "नमूना ट्रेनर"), days: [2, 4, 6], time: "18:00", minutes: 60, seats: 3 },
    ],
    closed: [],
  },
});
console.log("Restaurant website (table bookings: a guest count and a time, with a private link and a plan of the day for staff)");
const tablesReady = await deliver("Demo customer (fictional, restaurant with table bookings)", {
  ...diningData,
  businessName: "Sample Swad Tables",
  tagline: L("A fictional restaurant that books tables", "टेबल बुक करने वाला एक काल्पनिक रेस्टोरेंट"),
  description: L(
    "Sample Swad Tables is a fictional restaurant used to demonstrate table bookings. Its tables and times are made-up samples.",
    "सैंपल स्वाद टेबल्स टेबल बुकिंग दिखाने के लिए बनाया गया एक काल्पनिक रेस्टोरेंट है। इसकी टेबल और समय नमूना हैं।",
  ),
  tables: {
    policy: L("Sample policy: replace with the restaurant's own words.", "नमूना नीति: इसकी जगह रेस्टोरेंट के अपने शब्द लिखें।"),
    mode: "instant",
    stayMinutes: 90,
    stepMinutes: 30,
    hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: "12:00", to: "21:30" })),
    tables: [
      { name: L("Sample table for two", "नमूना दो लोगों की टेबल"), seats: 2, count: 2 },
      { name: L("Sample table for four", "नमूना चार लोगों की टेबल"), seats: 4, count: 3 },
      { name: L("Sample long table", "नमूना लंबी टेबल"), seats: 8, count: 1 },
    ],
    closed: [],
  },
});
console.log("Hotel website (room bookings: dates and guests, a room kept for the nights, with a private link and the rooms of each day for staff)");
const roomsReady = await deliver("Demo customer (fictional, hotel with room bookings)", {
  ...stayData,
  businessName: "Sample Pahadi Rooms",
  tagline: L("A fictional hotel that books rooms", "कमरे बुक करने वाला एक काल्पनिक होटल"),
  description: L(
    "Sample Pahadi Rooms is a fictional hotel used to demonstrate room bookings. Its rooms and prices are made-up samples.",
    "सैंपल पहाड़ी रूम्स कमरे की बुकिंग दिखाने के लिए बनाया गया एक काल्पनिक होटल है। इसके कमरे और कीमतें नमूना हैं।",
  ),
  rooms: {
    policy: L("Sample policy: replace with the hotel's own words.", "नमूना नीति: इसकी जगह होटल के अपने शब्द लिखें।"),
    mode: "approval",
    checkInTime: L("Sample check-in time", "नमूना चेक-इन समय"),
    checkOutTime: L("Sample check-out time", "नमूना चेक-आउट समय"),
    rooms: [
      { name: L("Sample double room", "नमूना डबल कमरा"), guests: 2, count: 3, price: 0, advanceFixed: 0, advancePercent: 0 },
      { name: L("Sample family room", "नमूना फ़ैमिली कमरा"), guests: 4, count: 1, price: 0, advanceFixed: 0, advancePercent: 0 },
    ],
    closed: [],
  },
});
console.log("Online shop website (online store: cart, stock, delivery or collection, cash on delivery, staff orders)");
const storeReady = await deliver("Demo customer (fictional, online shop)", {
  ...retailData,
  businessName: "Sample Rang Store",
  invoicing: true,
  tagline: L("A fictional saree shop that sells online", "ऑनलाइन बेचने वाली एक काल्पनिक साड़ी की दुकान"),
  description: L(
    "Sample Rang Store is a fictional shop used to demonstrate the online store. Its products, prices and stock are made-up samples.",
    "सैंपल रंग स्टोर ऑनलाइन दुकान दिखाने के लिए बनाई गई एक काल्पनिक दुकान है। इसके सामान, दाम और स्टॉक नमूने के लिए गढ़े गए हैं।",
  ),
  store: {
    products: [
      {
        product: "Sample silk saree",
        price: 500,
        stock: 20,
        // The red one costs more and has its own count; the green one is sold out; the blue one is as the saree.
        choices: [
          { option: "Sample red", price: 600, stock: 8 },
          { option: "Sample green", price: null, stock: 0 },
        ],
      },
      { product: "Sample cotton saree", price: 250, stock: 20 },
      { product: "Sample printed saree", price: 300, stock: 0 },
    ],
    // A sample code: ten percent off orders of 500 rupees or more, up to 200 rupees, one order per phone.
    coupons: [{ code: "WELCOME10", kind: "percent", value: 10, minOrder: 500, maxDiscount: 200, maxUses: 100 }],
    deliveryCharge: 50,
    freeAbove: 1000,
    pickup: true,
    cod: true,
    online: true,
    maxQuantity: 5,
    deliveryTime: L("Sample delivery time: replace with the shop's own words.", "नमूना डिलीवरी समय: इसकी जगह दुकान के अपने शब्द लिखें।"),
    policy: L("Sample policy: replace with the shop's own delivery and returns terms.", "नमूना नीति: इसकी जगह दुकान की अपनी डिलीवरी और वापसी की शर्तें लिखें।"),
  },
});
console.log("Online shop in the United States (dollars with cents, ZIP code, English and Spanish; buttons stay English in Spanish until a language pack exists)");
const E = (en: string, es: string) => ({ en, es });
const usStoreReady = await deliver("Demo customer (fictional, online shop in the United States)", {
  ...retailData,
  businessName: "Sample Maple Gifts",
  industryId: "gift-shop",
  templateId: "business-modern",
  languages: ["en", "es"],
  country: "US",
  currency: "USD",
  phone: "+1 415 555 0100",
  whatsapp: "",
  address: E("100 Sample Street", "100 Sample Street"),
  hours: [{ days: E("Monday to Saturday", "De lunes a sábado"), time: "9:00 am – 6:00 pm" }, { days: E("Sunday", "Domingo"), time: E("Closed", "Cerrado") }],
  gallery: [1, 2, 3].map((n) => ({ image: `work-${n}.svg`, caption: E(`Demonstration artwork ${n}`, `Imagen de demostración ${n}`) })),
  city: "San Francisco",
  region: "CA",
  postalCode: "94105",
  tagline: E("A fictional gift shop in the United States", "Una tienda de regalos ficticia en Estados Unidos"),
  description: E(
    "Sample Maple Gifts is a fictional shop used to demonstrate an online store outside India: prices in dollars with cents, a ZIP code on the address, and two languages.",
    "Sample Maple Gifts es una tienda ficticia para mostrar una tienda en línea fuera de la India: precios en dólares con centavos, código postal en la dirección y dos idiomas.",
  ),
  services: [{ name: E("Sample gift wrapping", "Envoltura de regalo de muestra"), summary: E("Sample service.", "Servicio de muestra.") }],
  products: [
    { name: E("Sample candle", "Vela de muestra"), category: E("Home", "Hogar"), availability: "available", price: E("$0.00", "$0.00"), summary: E("Sample candle for the layout.", "Vela de muestra para el diseño."), options: E("Small, Large", "Pequeña, Grande") },
    { name: E("Sample mug", "Taza de muestra"), category: E("Home", "Hogar"), availability: "available", price: E("$0.00", "$0.00"), summary: E("Sample mug for the layout.", "Taza de muestra para el diseño.") },
    { name: E("Sample card", "Tarjeta de muestra"), category: E("Paper", "Papel"), availability: "out", price: E("$0.00", "$0.00"), summary: E("Sample card for the layout.", "Tarjeta de muestra para el diseño.") },
  ],
  team: [{ name: E("Sample Owner", "Propietario de muestra"), role: E("Sample role", "Cargo de muestra") }],
  highlights: [{ title: E("Sample point", "Punto de muestra"), text: E("Replace with a true point.", "Sustituya por un punto real.") }],
  faqs: [{ q: E("Is this a real shop?", "¿Es una tienda real?"), a: E("No. Everything here is a sample.", "No. Todo aquí es de muestra.") }],
  store: {
    products: [
      { product: "Sample candle", price: 19.99, stock: 12, choices: [{ option: "Large", price: 29.5, stock: 4 }] },
      { product: "Sample mug", price: 14.25, stock: 30 },
      { product: "Sample card", price: 4.5, stock: 0 },
    ],
    coupons: [{ code: "WELCOME10", kind: "percent", value: 10, minOrder: 25, maxDiscount: 10, maxUses: 100 }],
    deliveryCharge: 4.5,
    freeAbove: 75,
    pickup: true,
    cod: true,
    online: false,
    maxQuantity: 5,
    deliveryTime: E("Sample delivery time: replace with the shop's own words.", "Plazo de entrega de muestra: sustituya por las palabras de la tienda."),
    policy: E("Sample policy: replace with the shop's own delivery and returns terms.", "Política de muestra: sustituya por las condiciones de entrega y devolución de la tienda."),
  },
});
const F = (fr: string, en: string) => ({ fr, en });
console.log("Online shop in France (euros with cents, French postal code, French first and English second; the default language is not English)");
const frStoreReady = await deliver("Demo customer (fictional, online shop in France)", {
  ...retailData,
  businessName: "Exemple Cadeaux Lyon",
  industryId: "gift-shop",
  templateId: "business-modern",
  languages: ["fr", "en"],
  country: "FR",
  currency: "EUR",
  phone: "+33 4 00 00 00 00",
  whatsapp: "",
  address: F("10 rue de l'Exemple", "10 rue de l'Exemple"),
  city: "Lyon",
  region: "Rhône",
  postalCode: "69001",
  hours: [{ days: F("Du lundi au samedi", "Monday to Saturday"), time: "9 h – 18 h" }, { days: F("Dimanche", "Sunday"), time: F("Fermé", "Closed") }],
  gallery: [1, 2, 3].map((n) => ({ image: `work-${n}.svg`, caption: F(`Image de démonstration ${n}`, `Demonstration artwork ${n}`) })),
  tagline: F("Une boutique de cadeaux fictive en France", "A fictional gift shop in France"),
  description: F(
    "Exemple Cadeaux Lyon est une boutique fictive qui montre une boutique en ligne en France : prix en euros avec centimes, code postal à cinq chiffres et deux langues, le français d'abord.",
    "Exemple Cadeaux Lyon is a fictional shop that shows an online store in France: prices in euros with cents, a five-digit postal code and two languages, French first.",
  ),
  services: [{ name: F("Emballage cadeau d'exemple", "Sample gift wrapping"), summary: F("Service d'exemple.", "Sample service.") }],
  products: [
    { name: F("Bougie d'exemple", "Sample candle"), category: F("Maison", "Home"), availability: "available", price: F("0,00 €", "€0.00"), summary: F("Bougie d'exemple pour la mise en page.", "Sample candle for the layout."), options: F("Petite, Grande", "Small, Large") },
    { name: F("Tasse d'exemple", "Sample mug"), category: F("Maison", "Home"), availability: "available", price: F("0,00 €", "€0.00"), summary: F("Tasse d'exemple pour la mise en page.", "Sample mug for the layout.") },
    { name: F("Carte d'exemple", "Sample card"), category: F("Papeterie", "Paper"), availability: "out", price: F("0,00 €", "€0.00"), summary: F("Carte d'exemple pour la mise en page.", "Sample card for the layout.") },
  ],
  team: [{ name: F("Propriétaire d'exemple", "Sample Owner"), role: F("Poste d'exemple", "Sample role") }],
  highlights: [{ title: F("Point d'exemple", "Sample point"), text: F("Remplacez par un point véridique.", "Replace with a true point.") }],
  faqs: [{ q: F("Est-ce une vraie boutique ?", "Is this a real shop?"), a: F("Non. Tout ici est un exemple.", "No. Everything here is a sample.") }],
  store: {
    products: [
      { product: "Bougie d'exemple", price: 19.99, stock: 12, choices: [{ option: "Grande", price: 29.5, stock: 4 }] },
      { product: "Tasse d'exemple", price: 14.25, stock: 30 },
      { product: "Carte d'exemple", price: 4.5, stock: 0 },
    ],
    coupons: [{ code: "BIENVENUE10", kind: "percent", value: 10, minOrder: 15, maxDiscount: 10, maxUses: 100 }],
    deliveryCharge: 4.9,
    freeAbove: 75,
    pickup: true,
    cod: true,
    online: false,
    maxQuantity: 5,
    deliveryTime: F("Délai de livraison d'exemple : remplacez par les mots de la boutique.", "Sample delivery time: replace with the shop's own words."),
    policy: F("Politique d'exemple : remplacez par les conditions de livraison et de retour de la boutique.", "Sample policy: replace with the shop's own delivery and returns terms."),
  },
});
console.log("Travel agency website (tours pack, Voyage design: tour packages and trip requests)");
const travelReady = await deliver("Demo customer (fictional, travel agency)", {
  ...input,
  mode: "dynamic",
  businessName: "Sample Safar Journeys",
  industryId: "travel-agency",
  templateId: "voyage-trails",
  tagline: L("A fictional travel agency for demonstration", "प्रदर्शन के लिए एक काल्पनिक ट्रैवल एजेंसी"),
  description: L(
    "Sample Safar Journeys is a fictional travel agency used to demonstrate this website engine. Its tour packages, prices and dates are made-up samples.",
    "सैंपल सफ़र जर्नीज़ इस वेबसाइट इंजन को दिखाने के लिए बनाई गई एक काल्पनिक ट्रैवल एजेंसी है। इसके टूर पैकेज, कीमतें और तारीख़ें नमूना हैं।",
  ),
  servicesCsv: undefined,
  services: [
    { name: L("Sample hill tour", "नमूना पहाड़ी टूर"), summary: L("Sample tour package.", "नमूना टूर पैकेज।"), price: "₹00,000", duration: L("0 nights", "0 रातें") },
    { name: L("Sample beach holiday", "नमूना समुद्र तट की छुट्टी"), summary: L("Sample tour package.", "नमूना टूर पैकेज।"), price: "₹00,000", duration: L("0 nights", "0 रातें") },
    { name: L("Sample city break", "नमूना शहर की सैर"), summary: L("Sample tour package.", "नमूना टूर पैकेज।"), price: "₹0,000", duration: L("0 nights", "0 रातें") },
    { name: L("Sample group trip", "नमूना समूह यात्रा"), summary: L("Sample tour package.", "नमूना टूर पैकेज।") },
  ],
  team: [{ name: L("Sample Trip Planner", "नमूना यात्रा योजनाकार"), role: L("Sample role", "नमूना पद") }],
  highlights: [
    { title: L("Sample point one", "नमूना बात एक"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") },
    { title: L("Sample point two", "नमूना बात दो"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") },
    { title: L("Sample point three", "नमूना बात तीन"), text: L("Replace with a true point.", "इसकी जगह सच्ची बात लिखें।") },
  ],
  faqs: [{ q: L("Is this a real agency?", "क्या यह असली एजेंसी है?"), a: L("No. Everything here is a sample.", "नहीं। यहाँ सब कुछ नमूना है।") }],
});
if (!usStoreReady) process.exitCode = 2;
if (!travelReady) process.exitCode = 2;
if (!frStoreReady) process.exitCode = 2;
if (!storeReady) process.exitCode = 2;
if (!staticReady || !dynamicReady || !clinicReady || !fitnessReady || !diningReady || !educationReady || !stayReady || !propertyReady || !retailReady || !professionalReady || !tradesReady || !creativeReady || !bookingReady || !seatsReady || !tablesReady || !roomsReady) process.exitCode = 2;
