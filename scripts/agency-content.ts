/** The words of the agency's website and of its demos. Every demo business and person here is fictional. */
import { ENGINE_ROOT, readJson } from "@uwe/engine/paths";
import { join } from "node:path";

const L = (en: string, hi: string) => ({ en, hi });
const config = readJson<{ businessName: string; phone: string; whatsapp: string; email: string; address: string; city: string; region: string; social: Record<string, string>; siteUrl: string; prices: Record<string, string>; freeRevisions: string; supportPeriod: string }>(join(ENGINE_ROOT, "agency", "config.json"));

const service = (name: [string, string], summary: [string, string], description: [string, string], features: [string, string]) => ({ name: L(...name), summary: L(...summary), description: L(...description), features: L(...features) });
const plan = (key: string, name: [string, string], summary: [string, string], features: [string, string]) => ({
  name: L(...name),
  price: config.prices[key] ? config.prices[key] : L("On request", "पूछने पर"),
  summary: L(...summary),
  features: L(...features),
});

/** What config.json still lacks. Required ones block delivery or publishing; the rest are simply left out of the site. */
export const MISSING = Object.entries({
  "phone (required)": config.phone,
  "city or address (required)": config.city || config.address,
  "siteUrl / domain (required to publish)": config.siteUrl,
  "email": config.email,
  "whatsapp": config.whatsapp,
  "region": config.region,
  "social links": Object.values(config.social).join(""),
  "prices (shown as On request)": Object.values(config.prices).join(""),
  "freeRevisions": config.freeRevisions,
  "supportPeriod": config.supportPeriod,
}).flatMap(([name, value]) => (value ? [] : [name]));

export const AGENCY = {
  customerName: "Our agency (own website)",
  businessName: config.businessName,
  industryId: "web-agency",
  templateId: "agency-studio",
  mode: "dynamic",
  tagline: L("Websites built for your business", "आपके कारोबार के लिए बनी वेबसाइट"),
  description: L(
    "We design and build the whole website for you. Start from a demo you like or from your own idea; you do not have to build anything yourself.",
    "पूरी वेबसाइट हम डिज़ाइन करके बनाते हैं। किसी पसंद के डेमो से शुरू करें या अपने आइडिया से; आपको खुद कुछ नहीं बनाना पड़ता।",
  ),
  phone: config.phone,
  whatsapp: config.whatsapp,
  email: config.email,
  address: config.address,
  city: config.city,
  region: config.region,
  social: config.social,
  siteUrl: config.siteUrl,
  services: [
    service(["Business websites", "बिज़नेस वेबसाइट"], ["A clear website for your business and services.", "आपके कारोबार और सेवाओं की साफ़ वेबसाइट।"], ["Pages for your services, your story and how to reach you, made to read well on phones and computers, with a contact form.", "सेवाओं, आपके परिचय और संपर्क के पेज, फ़ोन और कंप्यूटर दोनों पर साफ़, संपर्क फ़ॉर्म के साथ।"], ["Contact form\nWhatsApp button\nSearch-friendly pages", "संपर्क फ़ॉर्म\nव्हाट्सऐप बटन\nखोज के अनुकूल पेज"]),
    service(["E-commerce websites", "ई-कॉमर्स वेबसाइट"], ["Show products and take orders.", "प्रोडक्ट दिखाएँ और ऑर्डर लें।"], ["A product catalogue with cart and orders. Online payment uses your own payment account and is set up and tested for your business.", "कार्ट और ऑर्डर वाली प्रोडक्ट सूची। ऑनलाइन भुगतान आपके अपने भुगतान खाते से होता है और आपके लिए लगाकर जाँचा जाता है।"], ["Product list\nCart and orders\nStock and discount codes", "प्रोडक्ट सूची\nकार्ट और ऑर्डर\nस्टॉक और डिस्काउंट कोड"]),
    service(["Restaurant websites", "रेस्टोरेंट वेबसाइट"], ["Menu, information and table requests.", "मेन्यू, जानकारी और टेबल अनुरोध।"], ["Your menu with veg and non-veg marks, opening hours, location and table booking or requests.", "वेज-नॉनवेज निशान वाला मेन्यू, खुलने का समय, पता और टेबल बुकिंग या अनुरोध।"], ["Menu\nTable requests or booking\nOrder requests", "मेन्यू\nटेबल अनुरोध या बुकिंग\nऑर्डर अनुरोध"]),
    service(["Gym and fitness websites", "जिम और फ़िटनेस वेबसाइट"], ["Plans, classes, trainers and joining.", "प्लान, क्लास, ट्रेनर और जुड़ना।"], ["Membership plans, a class timetable, trainer profiles and a way for new members to ask to join.", "सदस्यता प्लान, क्लास टाइमटेबल, ट्रेनर की जानकारी और जुड़ने के लिए पूछताछ।"], ["Plans and timetable\nTrainer profiles\nClass seat booking", "प्लान और टाइमटेबल\nट्रेनर प्रोफ़ाइल\nक्लास सीट बुकिंग"]),
    service(["Booking and appointment websites", "बुकिंग और अपॉइंटमेंट वेबसाइट"], ["Let customers ask for or book a time.", "ग्राहक समय माँगें या बुक करें।"], ["Appointment requests or real time slots, rooms, tables and class seats, managed from your admin area.", "अपॉइंटमेंट अनुरोध या असली समय, कमरे, टेबल और क्लास सीट, आपके एडमिन से संभालें।"], ["Time slots\nAdmin calendar\nMessages to customers", "समय स्लॉट\nएडमिन सूची\nग्राहक को संदेश"]),
    service(["Portfolio websites", "पोर्टफ़ोलियो वेबसाइट"], ["Show your work and receive enquiries.", "अपना काम दिखाएँ और पूछताछ पाएँ।"], ["A page for each piece of work, sorted by category, with a project enquiry form.", "हर काम का अपना पेज, श्रेणी के अनुसार, पूछताछ फ़ॉर्म के साथ।"], ["Work gallery\nCategories\nEnquiry form", "काम की गैलरी\nश्रेणियाँ\nपूछताछ फ़ॉर्म"]),
    service(["Wedding websites", "शादी की वेबसाइट"], ["Your story, schedule, photos and venue.", "आपकी कहानी, कार्यक्रम, तस्वीरें और स्थान।"], ["An invitation website with the couple's introduction, the schedule, photographs, the venue and RSVP.", "जोड़े का परिचय, कार्यक्रम, तस्वीरें, स्थान और आने की सूचना वाली निमंत्रण वेबसाइट।"], ["Schedule\nPhoto gallery\nRSVP", "कार्यक्रम\nफ़ोटो गैलरी\nआने की सूचना"]),
    service(["Custom web applications", "कस्टम वेब एप्लिकेशन"], ["Something your business needs that is not listed.", "आपके काम की कोई अलग ज़रूरत।"], ["We look at what you need first and tell you whether and how we can build it.", "पहले हम आपकी ज़रूरत समझते हैं और बताते हैं कि इसे बना सकते हैं या नहीं, और कैसे।"], ["Requirement discussion\nWritten scope\nAdmin screens where needed", "ज़रूरत पर बातचीत\nलिखित स्कोप\nज़रूरत हो तो एडमिन"]),
  ],
  highlights: [
    { title: L("Modern, professional design", "आधुनिक और पेशेवर डिज़ाइन"), text: L("Designs that differ by kind of business, not one layout recoloured.", "हर तरह के काम के लिए अलग डिज़ाइन।") },
    { title: L("Made for phones", "फ़ोन के लिए बनी"), text: L("Every page is laid out for phones, tablets and computers.", "हर पेज फ़ोन, टैबलेट और कंप्यूटर के लिए।") },
    { title: L("Fast pages", "तेज़ पेज"), text: L("Public pages are sent ready-made and need no scripts to show.", "पेज तैयार भेजे जाते हैं और दिखने के लिए स्क्रिप्ट नहीं चाहिए।") },
    { title: L("Your colours and content", "आपके रंग और सामग्री"), text: L("Layouts are adjusted to your brand, words and pictures.", "आपके ब्रांड, शब्दों और तस्वीरों के अनुसार बदलाव।") },
    { title: L("Business features", "कारोबारी सुविधाएँ"), text: L("Enquiries, bookings, orders and an admin area where you need them.", "ज़रूरत के अनुसार पूछताछ, बुकिंग, ऑर्डर और एडमिन।") },
    { title: L("Search-friendly structure", "खोज के अनुकूल ढाँचा"), text: L("Page titles, descriptions and structured data are built in.", "पेज शीर्षक, विवरण और structured data साथ में।") },
  ],
  faqs: [
    { q: L("Do I have to build anything myself?", "क्या मुझे खुद कुछ बनाना होगा?"), a: L("No. We build the website; you give us your details and check the result.", "नहीं। वेबसाइट हम बनाते हैं; आप जानकारी देते हैं और तैयार काम जाँचते हैं।") },
    { q: L("Can I see designs before I decide?", "क्या तय करने से पहले डिज़ाइन देख सकते हैं?"), a: L("Yes. The demo websites open and work like real websites, with made-up names and details.", "हाँ। डेमो वेबसाइट असली वेबसाइट की तरह खुलती हैं; नाम और जानकारी काल्पनिक हैं।") },
    { q: L("Is the price fixed in advance?", "क्या कीमत पहले तय होती है?"), a: L("Scope, price and timing are agreed in writing before work starts.", "काम, कीमत और समय शुरू करने से पहले लिखित में तय होते हैं।") },
    { q: L("Can the website be in Hindi?", "क्या वेबसाइट हिंदी में हो सकती है?"), a: L("Yes: English, Hindi or both.", "हाँ: अंग्रेज़ी, हिंदी या दोनों।") },
    { q: L("Who owns the website?", "वेबसाइट किसकी होगी?"), a: L("The terms of your project say so in writing; ask us before you agree.", "यह आपके प्रोजेक्ट की लिखित शर्तों में होगा; सहमति से पहले हमसे पूछें।") },
    // Promises appear only once the owner has decided them in config.json.
    ...(config.freeRevisions ? [{ q: L("How many changes are included?", "कितने बदलाव शामिल हैं?"), a: L(config.freeRevisions, config.freeRevisions) }] : []),
    ...(config.supportPeriod ? [{ q: L("How long is support included?", "सपोर्ट कब तक शामिल है?"), a: L(config.supportPeriod, config.supportPeriod) }] : []),
  ],
  plans: [
    plan("starter", ["Starter", "स्टार्टर"], ["For small businesses that need to be online.", "छोटे कारोबार जिन्हें ऑनलाइन होना है।"], ["A few pages\nContact form and WhatsApp button\nYour colours, words and pictures", "कुछ पेज\nसंपर्क फ़ॉर्म और व्हाट्सऐप बटन\nआपके रंग, शब्द और तस्वीरें"]),
    plan("professional", ["Professional", "प्रोफ़ेशनल"], ["For businesses that need more.", "जिन्हें ज़्यादा सुविधाएँ चाहिए।"], ["More pages and sections\nEnquiries saved with an admin area\nAppointment or table requests", "ज़्यादा पेज और सेक्शन\nएडमिन में सेव पूछताछ\nअपॉइंटमेंट या टेबल अनुरोध"]),
    plan("advanced", ["Advanced", "एडवांस्ड"], ["For integrations and online business.", "इंटीग्रेशन और ऑनलाइन कारोबार।"], ["Online booking or store\nPayments through your own account\nEmail and WhatsApp messages", "ऑनलाइन बुकिंग या स्टोर\nआपके खाते से भुगतान\nईमेल और व्हाट्सऐप संदेश"]),
    plan("custom", ["Custom", "कस्टम"], ["For unusual or larger projects.", "अलग या बड़े प्रोजेक्ट।"], ["Scope written for you\nFeatures outside the list\nQuoted after discussion", "आपके लिए लिखा स्कोप\nसूची से बाहर की सुविधाएँ\nबातचीत के बाद कोटेशन"]),
  ],
  // quotations: the agency's own back office (it brings invoicing with it).
  modules: ["contact-enquiry", "services", "project-enquiries", "notifications", "quotations", "content-editing"],
  languages: ["en", "hi"],
};

interface Demo {
  id: string;
  /** Without a template the category is announced as coming soon */
  template?: string;
  name: ReturnType<typeof L>;
  category: ReturnType<typeof L>;
  summary: ReturnType<typeof L>;
  input?: Record<string, unknown>;
}

const fictional = (name: string) => `${name} is a fictional business, made to show this design. Names, prices and details are samples.`;
const item = (name: string, summary: string, price = "", extra: Record<string, string> = {}) => ({ name, summary, price, ...extra });
const points = (...list: [string, string][]) => list.map(([title, text]) => ({ title, text }));
const person = (name: string, role: string) => ({ name, role, bio: "Sample profile." });

export const DEMOS: Demo[] = [
  {
    id: "gym", template: "gym-ironclad", name: L("Iron Works Gym", "आयरन वर्क्स जिम"), category: L("Gym & Fitness", "जिम और फ़िटनेस"),
    summary: L("Membership plans, class timetable, trainers and joining enquiry.", "सदस्यता प्लान, टाइमटेबल, ट्रेनर और जुड़ने की पूछताछ।"),
    input: {
      businessName: "Sample Iron Works", tagline: "Train stronger every week", description: fictional("Sample Iron Works"),
      services: [item("Strength training", "Coached barbell and machine work."), item("Group classes", "Conditioning in small groups."), item("Personal training", "One-to-one sessions."), item("Mobility", "Stretching and recovery.")],
      plans: [{ name: "Monthly", price: "₹1,200", period: "per month", features: "Gym floor\nOne induction session" }, { name: "Quarterly", price: "₹3,000", period: "per quarter", features: "Gym floor\nGroup classes" }, { name: "Yearly", price: "₹9,600", period: "per year", features: "All classes\nProgress check every month" }],
      team: [person("Kabir (sample)", "Head coach"), person("Nisha (sample)", "Strength coach"), person("Arjun (sample)", "Mobility coach")],
    },
  },
  {
    id: "restaurant", template: "table-restaurant", name: L("Saffron Courtyard", "सैफ़्रन कोर्टयार्ड"), category: L("Restaurants & Cafes", "रेस्टोरेंट और कैफ़े"),
    summary: L("Menu with veg marks, offers, information and table request.", "वेज निशान वाला मेन्यू, ऑफ़र और टेबल अनुरोध।"),
    input: {
      businessName: "Sample Saffron Courtyard", tagline: "Home-style food, freshly made", description: fictional("Sample Saffron Courtyard"),
      menu: [
        { category: "Starters", items: [{ name: "Paneer tikka", price: "₹240", diet: "veg", description: "Charred cottage cheese with mint chutney." }, { name: "Chicken seekh", price: "₹290", diet: "nonveg", description: "Minced chicken skewers." }, { name: "Crisp corn", price: "₹180", diet: "veg", description: "Pepper and lime." }] },
        { category: "Mains", items: [{ name: "Dal makhani", price: "₹260", diet: "veg", description: "Slow-cooked black lentils." }, { name: "Butter chicken", price: "₹360", diet: "nonveg", description: "Tomato and butter gravy." }, { name: "Egg curry", price: "₹220", diet: "egg", description: "Onion and spice gravy." }] },
      ],
      highlights: points(["Weekday lunch thali", "Sample offer: Monday to Friday."], ["Family Sunday", "Sample offer: a dessert with mains."], ["Cook to taste", "Tell us how spicy you like it."]),
    },
  },
  {
    id: "salon", template: "atelier-salon", name: L("Atelier Salon", "अटेलिए सैलून"), category: L("Salons & Beauty", "सैलून और ब्यूटी"),
    summary: L("Services with prices, team, gallery and appointment enquiry.", "कीमत सहित सेवाएँ, टीम, गैलरी और अपॉइंटमेंट।"),
    input: {
      businessName: "Sample Atelier", description: fictional("Sample Atelier"),
      services: [item("Haircut", "Wash, cut and style.", "₹500", { duration: "45 minutes", category: "Hair" }), item("Hair colour", "Root or full colour.", "₹1,800", { duration: "90 minutes", category: "Hair" }), item("Facial", "Cleansing and massage.", "₹900", { duration: "60 minutes", category: "Skin and nails" }), item("Manicure", "Shape, care and polish.", "₹400", { duration: "40 minutes", category: "Skin and nails" })],
      team: [person("Meera (sample)", "Hair stylist"), person("Rohan (sample)", "Colourist"), person("Sana (sample)", "Skin therapist")],
    },
  },
  { id: "real-estate", template: "estate-prime", name: L("Prime Estates", "प्राइम एस्टेट्स"), category: L("Real Estate", "रियल एस्टेट"), summary: L("Property listings with details, filters and enquiry.", "विवरण, फ़िल्टर और पूछताछ वाली प्रॉपर्टी सूची।") },
  {
    id: "wedding", template: "wedding-invite", name: L("Aarav & Meera", "आरव और मीरा"), category: L("Wedding Websites", "शादी की वेबसाइट"),
    summary: L("Couple introduction, schedule, photographs, venue and RSVP.", "जोड़े का परिचय, कार्यक्रम, तस्वीरें, स्थान और सूचना।"),
    input: {
      businessName: "Aarav & Meera", tagline: "We are getting married", description: "Aarav and Meera are a fictional couple. Join us for three days of celebration. All dates and places here are samples.",
      industryId: "wedding-couple", services: [], team: [], menu: [], products: [], city: "Sample Nagar",
      address: "Sample Garden, 1 Sample Road",
      hours: [{ days: "Reception desk at the venue", time: "From 16:00" }],
      highlights: points(["Mehndi — day one, 16:00", "Sample Garden lawn. Music and snacks."], ["Haldi — day two, 10:00", "Courtyard. Wear something yellow."], ["Wedding — day two, 19:00", "Main hall. Dinner follows."], ["Reception — day three, 19:30", "Terrace. Formal or festive dress."]),
      faqs: [{ q: "How do I reply?", a: "Use the RSVP button to send a WhatsApp message with your name and the number of guests." }, { q: "Is there parking?", a: "Sample answer: yes, at the venue." }],
    },
  },
  {
    id: "shop", template: "boutique-saree", name: L("Sample Weaves", "सैंपल वीव्स"), category: L("E-commerce", "ई-कॉमर्स"),
    summary: L("Product catalogue with details and filters. Cart and payment are set up per project; not live in this demo.", "प्रोडक्ट सूची और विवरण। कार्ट और भुगतान हर प्रोजेक्ट में लगाए जाते हैं; इस डेमो में चालू नहीं।"),
    input: {
      businessName: "Sample Weaves",
      description: fictional("Sample Weaves"),
      products: [
        ["Banarasi silk saree", "₹6,500", "Silk", "available"],
        ["Kanjivaram silk saree", "₹8,200", "Silk", "order"],
        ["Handloom cotton saree", "₹1,450", "Cotton", "available"],
        ["Block-print cotton saree", "₹1,150", "Cotton", "out"],
      ].map(([name, price, category, availability], i) => ({ name, price, category, availability, summary: "Sample product description.", description: "Sample product description for this demonstration.", features: "Blouse piece included (sample)\nDry clean advised (sample)", code: `SAMPLE-${i + 1}`, image: ["work-1.svg", "work-2.svg", "work-3.svg", ""][i] })),
    },
  },
  {
    id: "hotel", template: "stay-resort", name: L("Hill Stay", "हिल स्टे"), category: L("Hotels & Resorts", "होटल और रिज़ॉर्ट"),
    summary: L("Rooms, amenities, gallery and booking enquiry.", "कमरे, सुविधाएँ, गैलरी और बुकिंग पूछताछ।"),
    input: {
      businessName: "Sample Hill Stay", description: fictional("Sample Hill Stay"),
      services: [item("Garden room", "Ground floor room facing the garden.", "₹2,400", { capacity: "2 guests", features: "Attached bathroom\nBreakfast" }), item("Valley room", "Upper floor with a balcony.", "₹3,200", { capacity: "2 guests", features: "Balcony\nBreakfast" }), item("Family suite", "Two connected rooms.", "₹5,200", { capacity: "4 guests", features: "Sitting area\nBreakfast" })],
    },
  },
  { id: "portfolio", template: "paper-studio", name: L("Studio Portfolio", "स्टूडियो पोर्टफ़ोलियो"), category: L("Portfolio Websites", "पोर्टफ़ोलियो"), summary: L("About, skills, selected work and contact.", "परिचय, हुनर, चुना हुआ काम और संपर्क।"), input: { businessName: "Sample Studio", description: fictional("Sample Studio"), services: [item("Identity design", "Logos and brand basics."), item("Editorial layout", "Books and reports."), item("Web design", "Pages for small businesses."), item("Illustration", "Drawings made to order.")] } },
  { id: "clinic", template: "clinic-calm", name: L("Care Clinic", "केयर क्लिनिक"), category: L("Doctors & Clinics", "डॉक्टर और क्लिनिक"), summary: L("Doctors, services and appointment requests.", "डॉक्टर, सेवाएँ और अपॉइंटमेंट अनुरोध।") },
  { id: "education", template: "academy-bright", name: L("Bright Academy", "ब्राइट अकैडमी"), category: L("Education", "शिक्षा"), summary: L("Courses, batches and admission enquiry.", "कोर्स, बैच और प्रवेश पूछताछ।") },
  { id: "corporate", template: "business-modern", name: L("Sample Business", "सैंपल बिज़नेस"), category: L("Corporate Websites", "कंपनी वेबसाइट"), summary: L("A clear site for a company or office.", "कंपनी या ऑफ़िस की साफ़ वेबसाइट।") },
  { id: "appointments", template: "clinic-harbour", name: L("Harbour Clinic", "हार्बर क्लिनिक"), category: L("Booking & Appointment", "बुकिंग और अपॉइंटमेंट"), summary: L("Appointment-first layout. Live time slots are set up per project.", "अपॉइंटमेंट वाला डिज़ाइन। लाइव स्लॉट हर प्रोजेक्ट में लगते हैं।") },
  { id: "travel", template: "voyage-trails", name: L("Sample Journeys", "सैंपल जर्नीज़"), category: L("Travel & Tourism", "ट्रैवल और टूरिज़्म"), summary: L("Tour packages and trip enquiry.", "टूर पैकेज और यात्रा पूछताछ।") },
  { id: "photography", template: "lens-portfolio", name: L("Sample Frames", "सैंपल फ़्रेम्स"), category: L("Photography", "फ़ोटोग्राफ़ी"), summary: L("Work by category with a date enquiry.", "श्रेणी के अनुसार काम और तारीख़ की पूछताछ।") },
  { id: "automotive", name: L("Automotive", "ऑटोमोटिव"), category: L("Automotive", "ऑटोमोटिव"), summary: L("A demo for garages and dealers is not ready yet.", "गैरेज और डीलर का डेमो अभी तैयार नहीं है।") },
];
