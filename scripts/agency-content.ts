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
/** The two barbershop designs show the same made-up shop content. */
const barbershop = {
  services: [item("Haircut", "Wash, cut and finish.", "₹300", { duration: "30 minutes", category: "Hair" }), item("Skin fade", "A close fade with a clean neckline.", "₹400", { duration: "45 minutes", category: "Hair" }), item("Beard trim", "Shape, line and oil.", "₹150", { duration: "20 minutes", category: "Beard" }), item("Hot towel shave", "Warm towel, slow shave, cool finish.", "₹250", { duration: "30 minutes", category: "Beard" })],
  team: [person("Imran (sample)", "Barber"), person("Vikas (sample)", "Barber"), person("Dev (sample)", "Barber")],
  plans: [],
  highlights: points(["Choose your barber", "Pick the person who knows your hair."], ["Prices on the board", "Every price is a sample here."], ["Hair and beard", "Both in one visit."]),
};

export const DEMOS: Demo[] = [
  {
    id: "gym", template: "gym-ironclad", name: L("Iron Works Gym", "आयरन वर्क्स जिम"), category: L("Gym & Fitness", "जिम और फ़िटनेस"),
    summary: L("Membership plans, class timetable, trainers and joining enquiry.", "सदस्यता प्लान, टाइमटेबल, ट्रेनर और जुड़ने की पूछताछ।"),
    input: {
      businessName: "Sample Iron Works", tagline: "Train stronger every week", description: fictional("Sample Iron Works"),
      services: [item("Strength training", "Coached barbell and machine work."), item("Group classes", "Conditioning in small groups."), item("Personal training", "One-to-one sessions."), item("Mobility", "Stretching and recovery.")],
      plans: [{ name: "Monthly", price: "₹1,200", period: "per month", features: "Gym floor\nOne induction session" }, { name: "Quarterly", price: "₹3,000", period: "per quarter", features: "Gym floor\nGroup classes" }, { name: "Yearly", price: "₹9,600", period: "per year", features: "All classes\nProgress check every month" }],
      team: [person("Kabir (sample)", "Head coach"), person("Nisha (sample)", "Strength coach"), person("Arjun (sample)", "Mobility coach")],
      classes: ["Monday", "Wednesday", "Friday"].flatMap((day) => [{ day, time: "07:00", name: "Barbell basics", trainer: "Kabir (sample)" }, { day, time: "18:30", name: "Conditioning", trainer: "Nisha (sample)" }]),
      highlights: points(["Coaching on the floor", "Someone to ask, every session."], ["Small groups", "Room to learn each lift."], ["Early and late hours", "Before or after work."]),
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
      team: [person("Farah (sample)", "Head chef"), person("Joseph (sample)", "Tandoor chef"), person("Lata (sample)", "Front of house")],
    },
  },
  {
    id: "salon", template: "atelier-salon", name: L("Atelier Salon", "अटेलिए सैलून"), category: L("Salons & Beauty", "सैलून और ब्यूटी"),
    summary: L("Services with prices, team, gallery and appointment enquiry.", "कीमत सहित सेवाएँ, टीम, गैलरी और अपॉइंटमेंट।"),
    input: {
      businessName: "Sample Atelier", description: fictional("Sample Atelier"),
      services: [item("Haircut", "Wash, cut and style.", "₹500", { duration: "45 minutes", category: "Hair" }), item("Hair colour", "Root or full colour.", "₹1,800", { duration: "90 minutes", category: "Hair" }), item("Facial", "Cleansing and massage.", "₹900", { duration: "60 minutes", category: "Skin and nails" }), item("Manicure", "Shape, care and polish.", "₹400", { duration: "40 minutes", category: "Skin and nails" })],
      team: [person("Meera (sample)", "Hair stylist"), person("Rohan (sample)", "Colourist"), person("Sana (sample)", "Skin therapist")],
      plans: [{ name: "Fresh start", price: "₹1,200", period: "one visit", features: "Haircut\nFacial" }, { name: "Colour day", price: "₹2,100", period: "one visit", features: "Hair colour\nBlow-dry" }, { name: "Evening out", price: "₹1,600", period: "one visit", features: "Styling\nManicure" }],
      highlights: points(["Time for each guest", "Appointments are not rushed."], ["Prices before we start", "You know the cost first."], ["Patch test for colour", "Ask for one before your visit."]),
    },
  },
  {
    id: "barbershop", template: "barber-chair", name: L("Chair House", "चेयर हाउस"), category: L("Salons & Beauty", "सैलून और ब्यूटी"),
    summary: L("Barbershop with a price board and booking in three steps. Live time slots are set up per project.", "रेट बोर्ड और तीन स्टेप की बुकिंग वाली बार्बर शॉप। लाइव स्लॉट हर प्रोजेक्ट में लगते हैं।"),
    input: { businessName: "Sample Chair House", description: fictional("Sample Chair House"), ...barbershop },
  },
  {
    id: "barber-story", template: "barber-story", name: L("Mirror Club", "मिरर क्लब"), category: L("Salons & Beauty", "सैलून और ब्यूटी"),
    summary: L("A before-and-after story told while scrolling, then prices, barbers and appointments.", "स्क्रॉल करते हुए पहले और बाद की कहानी, फिर कीमत, बार्बर और अपॉइंटमेंट।"),
    input: { businessName: "Sample Mirror Club", description: fictional("Sample Mirror Club"), ...barbershop },
  },
  { id: "real-estate", template: "estate-prime", name: L("Prime Estates", "प्राइम एस्टेट्स"), category: L("Real Estate", "रियल एस्टेट"), summary: L("Property listings with details, filters and enquiry.", "विवरण, फ़िल्टर और पूछताछ वाली प्रॉपर्टी सूची।"), input: {
      businessName: "Sample Prime Estates", description: fictional("Sample Prime Estates"),
      properties: [
        { name: "Two-bedroom flat near the park", purpose: "sale", type: "apartment", status: "ready", location: "Sample Nagar", price: "₹48 lakh", size: "980 sq ft", configuration: "2 BHK", summary: "Third floor, with a lift and covered parking.", description: "Sample listing. Third floor flat with two balconies, a lift and covered parking.", features: "Covered parking\nTwo balconies", registration: "SAMPLE-0000", image: "work-1.svg" },
        { name: "Corner plot on a wide road", purpose: "sale", type: "plot", location: "Demo Vihar", price: "₹36 lakh", size: "200 sq yd", summary: "Open on two sides.", image: "work-2.svg" },
        { name: "Ground-floor shop", purpose: "rent", type: "shop", location: "Sample Nagar", price: "₹18,000 per month", size: "320 sq ft", summary: "Main market, with a shutter and a small store room." },
        { name: "Independent house with a yard", purpose: "sale", type: "house", status: "sold", location: "Demo Vihar", configuration: "3 BHK", summary: "Shown as sold, to demonstrate the label.", image: "work-3.svg" },
      ],
      services: [item("Buying", "Homes and plots shown with their details."), item("Selling", "Pictures, listing and visits."), item("Renting", "Shops, offices and flats."), item("Site visits", "Arranged at a time that suits you.")],
      highlights: points(["Details on every listing", "Size, status and place."], ["Visits by appointment", "Choose a day and time."], ["Sold means sold", "Old listings are marked."]),
      team: [person("Harish (sample)", "Property adviser"), person("Pooja (sample)", "Site visits"), person("Imtiaz (sample)", "Rentals")],
    } },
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
      services: [item("Silk sarees", "Sample range for celebrations."), item("Cotton sarees", "Sample range for daily wear.")],
      highlights: points(["Fabric named on each piece", "Silk, cotton or a blend."], ["Close-up pictures", "See the weave before you ask."], ["Ask about any saree", "Send its code with your question."]),
      team: [person("Kavita (sample)", "Store owner"), person("Salma (sample)", "Saree draping"), person("Deepa (sample)", "Orders and packing")],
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
    id: "runway", template: "boutique-runway", name: L("Runway Store", "रनवे स्टोर"), category: L("E-commerce", "ई-कॉमर्स"),
    summary: L("Clothing store with a moving shop floor and whole looks. Cart and payment are set up per project; not live in this demo.", "चलते हुए कपड़ों और पूरे लुक वाली दुकान। कार्ट और भुगतान हर प्रोजेक्ट में लगाए जाते हैं; इस डेमो में चालू नहीं।"),
    input: {
      businessName: "Sample Runway", description: fictional("Sample Runway"),
      services: [item("Festive drapes", "Sample range for celebrations."), item("Everyday drapes", "Sample range for daily wear.")],
      highlights: points(["See the whole look", "Each piece is shown head to toe."], ["Ask before you buy", "Send a question about any piece."], ["Made to order", "Marked on the pieces it applies to."]),
      team: [person("Rhea (sample)", "Store owner"), person("Zoya (sample)", "Styling"), person("Manav (sample)", "Orders and packing")],
      products: [
        ["Maroon festive drape", "₹3,200", "Festive", "available"],
        ["Indigo day drape", "₹1,900", "Everyday", "available"],
        ["Mustard party drape", "₹2,700", "Festive", "order"],
        ["Green cotton drape", "₹1,400", "Everyday", "available"],
      ].map(([name, price, category, availability], i) => ({ name, price, category, availability, summary: "Sample product description.", description: "Sample product description for this demonstration.", features: "Blouse piece included (sample)\nDry clean advised (sample)", code: `SAMPLE-${i + 1}` })),
    },
  },
  {
    id: "hotel", template: "stay-resort", name: L("Hill Stay", "हिल स्टे"), category: L("Hotels & Resorts", "होटल और रिज़ॉर्ट"),
    summary: L("Rooms, amenities, gallery and booking enquiry.", "कमरे, सुविधाएँ, गैलरी और बुकिंग पूछताछ।"),
    input: {
      businessName: "Sample Hill Stay", description: fictional("Sample Hill Stay"),
      services: [item("Garden room", "Ground floor room facing the garden.", "₹2,400", { capacity: "2 guests", features: "Attached bathroom\nBreakfast" }), item("Valley room", "Upper floor with a balcony.", "₹3,200", { capacity: "2 guests", features: "Balcony\nBreakfast" }), item("Family suite", "Two connected rooms.", "₹5,200", { capacity: "4 guests", features: "Sitting area\nBreakfast" })],
      highlights: points(["Breakfast included", "With every sample room."], ["Quiet after ten", "The garden closes at 22:00."], ["Help with day trips", "Ask at the reception."]),
      team: [person("Tenzin (sample)", "Host"), person("Asha (sample)", "Kitchen"), person("Rafiq (sample)", "Garden and trips")],
    },
  },
  { id: "portfolio", template: "paper-studio", name: L("Studio Portfolio", "स्टूडियो पोर्टफ़ोलियो"), category: L("Portfolio Websites", "पोर्टफ़ोलियो"), summary: L("About, skills, selected work and contact.", "परिचय, हुनर, चुना हुआ काम और संपर्क।"), input: { businessName: "Sample Studio", description: fictional("Sample Studio"), services: [item("Identity design", "Logos and brand basics."), item("Editorial layout", "Books and reports."), item("Web design", "Pages for small businesses."), item("Illustration", "Drawings made to order.")], highlights: points(["One person, start to finish", "You talk to the designer."], ["Drafts you can comment on", "Two rounds in this sample."], ["Files handed over", "Print and screen versions."]), team: [person("Ira (sample)", "Designer"), person("Neel (sample)", "Illustrator")], } },
  { id: "clinic", template: "clinic-calm", name: L("Care Clinic", "केयर क्लिनिक"), category: L("Doctors & Clinics", "डॉक्टर और क्लिनिक"), summary: L("Doctors, services and appointment requests.", "डॉक्टर, सेवाएँ और अपॉइंटमेंट अनुरोध।"), input: {
      businessName: "Sample Care Clinic", description: fictional("Sample Care Clinic"),
      services: [item("General consultation", "A first visit for everyday health questions.", "₹400"), item("Child health", "Visits for babies and children.", "₹500"), item("Dental check", "A look at teeth and gums.", "₹300"), item("Physiotherapy", "Guided exercise sessions.", "₹600")],
      team: [{ ...person("Dr. Asha (sample)", "General physician"), qualifications: "Sample qualification (fictional)", registration: "SAMPLE-0000", timings: "Monday to Friday, 10:00 – 13:00" }, { ...person("Dr. Nikhil (sample)", "Child health"), qualifications: "Sample qualification (fictional)", registration: "SAMPLE-0000", timings: "Tuesday to Saturday, 16:00 – 19:00" }, { ...person("Dr. Reema (sample)", "Dentist"), qualifications: "Sample qualification (fictional)", registration: "SAMPLE-0000", timings: "Monday to Saturday, 11:00 – 15:00" }],
      highlights: points(["Time for questions", "Visits are not rushed."], ["Clear next steps", "Written down for you."], ["Request a time online", "The clinic confirms it."]),
    } },
  { id: "education", template: "academy-bright", name: L("Bright Academy", "ब्राइट अकैडमी"), category: L("Education", "शिक्षा"), summary: L("Courses, batches and admission enquiry.", "कोर्स, बैच और प्रवेश पूछताछ।"), input: {
      businessName: "Sample Bright Academy", description: fictional("Sample Bright Academy"),
      services: [item("School mathematics", "Classes 8 to 10, step by step.", "₹1,500"), item("Science foundation", "Ideas first, then practice.", "₹1,500"), item("Spoken English", "Small groups that speak every day.", "₹1,200"), item("Computer basics", "Typing, documents and the internet.", "₹1,000")],
      batches: [{ name: "Morning batch", course: "School mathematics", starts: "First Monday of the month", days: "Monday to Friday", time: "07:00 – 08:00" }, { name: "Evening batch", course: "Spoken English", starts: "First Monday of the month", days: "Monday to Friday", time: "18:00 – 19:00" }, { name: "Weekend batch", course: "Computer basics", starts: "First Saturday of the month", days: "Saturday and Sunday", time: "10:00 – 12:00" }],
      team: [person("Sunita (sample)", "Mathematics teacher"), person("Peter (sample)", "English teacher"), person("Aman (sample)", "Computer teacher")],
      highlights: points(["Small batches", "A teacher who knows each name."], ["Practice every week", "With answers explained."], ["Parents kept informed", "A short note each month."]),
    } },
  { id: "corporate", template: "business-modern", name: L("Sample Business", "सैंपल बिज़नेस"), category: L("Corporate Websites", "कंपनी वेबसाइट"), summary: L("A clear site for a company or office.", "कंपनी या ऑफ़िस की साफ़ वेबसाइट।"), input: {
      businessName: "Sample Business", description: fictional("Sample Business"),
      services: [item("Office support", "Everyday tasks handled on time.", "On request"), item("Accounts help", "Bills and records kept in order.", "On request"), item("Supplies", "Office items delivered monthly.", "On request"), item("Staff training", "Short sessions at your office.", "On request")],
      team: [person("Rajat (sample)", "Manager"), person("Leena (sample)", "Accounts"), person("Suresh (sample)", "Client support")],
      highlights: points(["One contact person", "You always know whom to call."], ["Written quotations", "The scope is clear first."], ["Monthly summary", "What was done, on one page."]),
    } },
  { id: "appointments", template: "clinic-harbour", name: L("Harbour Clinic", "हार्बर क्लिनिक"), category: L("Booking & Appointment", "बुकिंग और अपॉइंटमेंट"), summary: L("Appointment-first layout. Live time slots are set up per project.", "अपॉइंटमेंट वाला डिज़ाइन। लाइव स्लॉट हर प्रोजेक्ट में लगते हैं।"), input: {
      businessName: "Sample Harbour Clinic", description: fictional("Sample Harbour Clinic"),
      highlights: points(["Clear explanations", "In words you can use."], ["Time for questions", "Bring a list if you like."], ["Written instructions", "To take home with you."], ["Follow-up reminders", "So the next visit is not missed."]),
      services: [item("General consultation", "A first visit for everyday health questions.", "₹400"), item("Child health", "Visits for babies and children.", "₹500"), item("Dental care", "Check-ups and cleaning.", "₹450"), item("Skin care", "Advice for common skin concerns.", "₹600"), item("Physiotherapy", "Guided exercise sessions.", "₹600")],
      team: [{ ...person("Dr. Mehul (sample)", "General physician"), qualifications: "Sample qualification (fictional)", registration: "SAMPLE-0000", timings: "Monday to Friday, 09:00 – 12:00" }, { ...person("Dr. Shirin (sample)", "Skin care"), qualifications: "Sample qualification (fictional)", registration: "SAMPLE-0000", timings: "Tuesday and Thursday, 15:00 – 18:00" }, { ...person("Dr. Gauri (sample)", "Dentist"), qualifications: "Sample qualification (fictional)", registration: "SAMPLE-0000", timings: "Monday to Saturday, 11:00 – 15:00" }],
    } },
  { id: "travel", template: "voyage-trails", name: L("Sample Journeys", "सैंपल जर्नीज़"), category: L("Travel & Tourism", "ट्रैवल और टूरिज़्म"), summary: L("Tour packages and trip enquiry.", "टूर पैकेज और यात्रा पूछताछ।"), input: {
      businessName: "Sample Journeys", description: fictional("Sample Journeys"),
      services: [item("Hill weekend", "Two nights, with walks and viewpoints.", "₹6,500"), item("Lake and city tour", "Three days with a local guide.", "₹9,800"), item("Beach break", "Four nights near the sea.", "₹14,500"), item("Family pilgrimage", "Paced for older travellers.", "₹11,000")],
      team: [person("Karan (sample)", "Trip planner"), person("Mary (sample)", "Bookings"), person("Yusuf (sample)", "Tour guide")],
      highlights: points(["Plans you can change", "Before anything is booked."], ["Costs listed one by one", "What is included and what is not."], ["Someone to call", "During the whole trip."]),
    } },
  { id: "photography", template: "lens-portfolio", name: L("Sample Frames", "सैंपल फ़्रेम्स"), category: L("Photography", "फ़ोटोग्राफ़ी"), summary: L("Work by category with a date enquiry.", "श्रेणी के अनुसार काम और तारीख़ की पूछताछ।"), input: {
      businessName: "Sample Frames", description: fictional("Sample Frames"),
      services: [item("Wedding photography", "Ceremony, family and details.", "₹25,000"), item("Portraits", "Indoors or outdoors.", "₹4,000"), item("Events", "Launches, birthdays and gatherings.", "₹9,000"), item("Short films", "A few minutes that tell the day.", "₹18,000")],
      works: [
        { name: "A garden celebration", category: "Weddings", when: "Winter", location: "Sample Nagar", summary: "Drawn artwork stands in for photographs here.", description: "Sample project. A real website shows the photographer's own pictures here.", image: "work-1.svg", photos: ["work-2.svg"] },
        { name: "Window-light portraits", category: "Portraits", summary: "Drawn artwork stands in for photographs here.", image: "work-3.svg" },
        { name: "The evening before", category: "Films", summary: "Drawn artwork stands in for a film here.", image: "work-2.svg" },
      ],
      team: [person("Tara (sample)", "Photographer"), person("Vivek (sample)", "Films"), person("Noor (sample)", "Editing")],
      highlights: points(["Two people on the day", "So no moment is missed."], ["A preview first", "A few pictures within days."], ["Files you keep", "Full-size pictures."]),
    } },
  {
    id: "bakery", template: "bakery-cocoa", name: L("Cocoa Oven", "कोको ओवन"), category: L("Bakeries & Sweets", "बेकरी और मिठाई"),
    summary: L("Products with pictures and prices, special days and order enquiry.", "तस्वीर और कीमत सहित प्रोडक्ट, ख़ास मौके और ऑर्डर की पूछताछ।"),
    input: {
      businessName: "Sample Cocoa Oven", description: fictional("Sample Cocoa Oven"), services: [],
      products: [["Cupcakes", "₹60", "Cakes", "Soft sponge with a swirl of cream."], ["Peanut cookies", "₹180", "Cookies", "A box of eight."], ["Doughnuts", "₹70", "Cakes", "Glazed, with sprinkles."], ["Butter pastries", "₹90", "Pastries", "Layered and baked golden."]].map(([name, price, category, summary]) => ({ name, price, category, summary })),
      highlights: points(["Baked in the morning", "Come early for the full tray."], ["Order a day ahead", "For birthdays and offices."], ["Ask about ingredients", "Tell us about any allergy."], ["Gift boxes", "Packed with a short note."]),
      team: [person("Anita (sample)", "Baker"), person("George (sample)", "Pastry"), person("Ritu (sample)", "Counter and orders")],
    },
  },
  {
    id: "professional", template: "counsel-classic", name: L("Sample & Associates", "सैंपल एंड एसोसिएट्स"), category: L("Lawyers & Accountants", "वकील और अकाउंटेंट"),
    summary: L("Services with the papers to bring, people and consultation request.", "साथ लाने वाले काग़ज़ों सहित सेवाएँ, टीम और परामर्श अनुरोध।"),
    input: {
      businessName: "Sample & Associates", description: fictional("Sample & Associates"), industryId: "chartered-accountant",
      services: [item("Tax returns", "Preparing and filing for individuals and shops.", "On request", { documents: "Last year's return\nBank statements" }), item("Company registration", "Forms, names and first filings.", "On request", { documents: "Identity proof\nAddress proof" }), item("Bookkeeping", "Monthly records kept in order.", "On request", { documents: "Sales and purchase bills" }), item("Business advice", "A sitting to go through your numbers.", "On request")],
      highlights: points(["Plain explanations", "No jargon without a meaning."], ["Papers listed first", "You know what to bring."], ["Fees agreed in writing", "Before any work begins."]),
      team: [person("Vandana (sample)", "Partner"), person("Iqbal (sample)", "Accounts"), person("Sonal (sample)", "Client support")],
    },
  },
  {
    id: "factory", template: "industry-forge", name: L("Sample Engineering", "सैंपल इंजीनियरिंग"), category: L("Factories & Suppliers", "फ़ैक्टरी और सप्लायर"),
    summary: L("Product range, how an order works and quotation request.", "प्रोडक्ट रेंज, ऑर्डर का तरीका और कोटेशन अनुरोध।"),
    input: {
      businessName: "Sample Engineering Works", description: fictional("Sample Engineering Works"),
      services: [item("Machining", "Turned and milled parts to a drawing."), item("Fabrication", "Cut, bent and welded sheet."), item("Finishing", "Painting and plating.")],
      products: [["Machined shafts", "Turned parts"], ["Mounting brackets", "Sheet metal"], ["Flanges", "Turned parts"], ["Storage racks", "Sheet metal"]].map(([name, category]) => ({ name, category, price: "On request", summary: "Made to the size on your drawing." })),
      highlights: points(["Made to your drawing", "Send a sketch or a sample."], ["Small batches accepted", "Ask for the least quantity."], ["Checked before packing", "Against the sizes you gave."]),
      team: [person("Balwinder (sample)", "Works manager"), person("Geeta (sample)", "Quality"), person("Thomas (sample)", "Orders and dispatch")],
    },
  },
  {
    id: "automotive", template: "fix-pro", name: L("Sample Auto Care", "सैंपल ऑटो केयर"), category: L("Automotive", "ऑटोमोटिव"),
    summary: L("Garage services with prices, how a visit works and service request.", "कीमत सहित गैरेज की सेवाएँ, काम का तरीका और सर्विस अनुरोध।"),
    input: {
      businessName: "Sample Auto Care", tagline: "Your car, looked after", description: fictional("Sample Auto Care"), industryId: "repair-service",
      services: [item("General service", "Oil, filters and a safety check.", "₹2,500"), item("Brakes", "Inspection, pads and adjustment.", "₹1,200"), item("Battery and electrical", "Testing, charging and wiring.", "₹400"), item("Dents and paint", "Panel repair and colour matching.", "On request")],
      highlights: points(["Estimate before work", "Nothing is changed without asking."], ["Old parts shown", "See what was replaced."], ["Pick-up on request", "Within the areas listed."]),
      areas: [{ name: "Sample Nagar", note: "Pick-up available" }, { name: "Demo Vihar" }, { name: "Sample Colony" }],
      team: [person("Gurpreet (sample)", "Senior mechanic"), person("Alok (sample)", "Electrical"), person("Nazia (sample)", "Front desk")],
    },
  },
];
