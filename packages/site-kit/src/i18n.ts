import type { LText } from "./schema";

export const LOCALE_NAMES: Record<string, string> = { en: "English", hi: "हिन्दी" };

const UI = {
  en: {
    skip: "Skip to content",
    menu: "Menu",
    home: "Home",
    call: "Call",
    whatsapp: "WhatsApp",
    email: "Email",
    address: "Address",
    phone: "Phone",
    hours: "Opening hours",
    directions: "Open in Google Maps",
    send: "Send enquiry",
    yourName: "Your name",
    yourPhone: "Your phone number",
    message: "Message",
    enquire: "Enquire",
    details: "View details",
    allServices: "All services",
    follow: "Follow us",
    pages: "Pages",
    footerNav: "Footer links",
    contact: "Contact",
    notFoundTitle: "Page not found",
    notFoundText: "The page you are looking for does not exist.",
    backHome: "Back to home",
    rights: "All rights reserved.",
    addPhone: "Add phone number",
    addEmail: "Add email address",
    addAddress: "Add business address",
    addDescription: "Add a short description of the business",
    addServices: "Add services",
    addProducts: "Add products",
    addMenu: "Add menu items",
    waText: "Hello, I would like to make an enquiry.",
    waItem: "Hello, I would like to know more about",
    yourEmail: "Email address (optional)",
    errName: "Please enter your name.",
    errPhone: "Please enter a valid phone number.",
    errEmail: "Please enter a valid email address, or leave it empty.",
    errMessage: "Please write a message of up to 2000 characters.",
    enquiryFixTitle: "Please check your enquiry",
    enquirySentTitle: "Thank you",
    enquirySentText: "Your enquiry has been received.",
    tooManyTitle: "Too many messages",
    tooManyText: "Please try again later, or contact us directly.",
  },
  hi: {
    skip: "मुख्य सामग्री पर जाएँ",
    menu: "मेन्यू",
    home: "होम",
    call: "कॉल करें",
    whatsapp: "व्हाट्सऐप",
    email: "ईमेल",
    address: "पता",
    phone: "फ़ोन",
    hours: "खुलने का समय",
    directions: "Google Maps में खोलें",
    send: "पूछताछ भेजें",
    yourName: "आपका नाम",
    yourPhone: "आपका फ़ोन नंबर",
    message: "संदेश",
    enquire: "पूछताछ करें",
    details: "विवरण देखें",
    allServices: "सभी सेवाएँ",
    follow: "हमें फ़ॉलो करें",
    pages: "पेज",
    footerNav: "नीचे के लिंक",
    contact: "संपर्क",
    notFoundTitle: "पेज नहीं मिला",
    notFoundText: "आप जो पेज खोज रहे हैं वह मौजूद नहीं है।",
    backHome: "होम पर लौटें",
    rights: "सर्वाधिकार सुरक्षित।",
    addPhone: "फ़ोन नंबर जोड़ें",
    addEmail: "ईमेल पता जोड़ें",
    addAddress: "व्यवसाय का पता जोड़ें",
    addDescription: "व्यवसाय का छोटा विवरण जोड़ें",
    addServices: "सेवाएँ जोड़ें",
    addProducts: "उत्पाद जोड़ें",
    addMenu: "मेन्यू आइटम जोड़ें",
    waText: "नमस्ते, मुझे कुछ जानकारी चाहिए।",
    waItem: "नमस्ते, मुझे इसके बारे में जानकारी चाहिए:",
    yourEmail: "ईमेल पता (वैकल्पिक)",
    errName: "कृपया अपना नाम लिखें।",
    errPhone: "कृपया सही फ़ोन नंबर लिखें।",
    errEmail: "कृपया सही ईमेल पता लिखें, या खाली छोड़ें।",
    errMessage: "कृपया 2000 अक्षरों तक का संदेश लिखें।",
    enquiryFixTitle: "कृपया अपनी पूछताछ जाँचें",
    enquirySentTitle: "धन्यवाद",
    enquirySentText: "आपकी पूछताछ मिल गई है।",
    tooManyTitle: "बहुत सारे संदेश",
    tooManyText: "कृपया बाद में कोशिश करें, या सीधे संपर्क करें।",
  },
};

export type UiKey = keyof (typeof UI)["en"];

export function ui(locale: string, key: UiKey): string {
  const table = (UI as Record<string, Record<UiKey, string>>)[locale] ?? UI.en;
  return table[key];
}

/** Resolve localised text, falling back to the default locale and then to any value. */
export function pick(value: LText | undefined, locale: string, fallback: string): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  return value[locale] || value[fallback] || Object.values(value).find(Boolean) || "";
}

/** True when the text exists but has no own translation for this locale. */
export function isUntranslated(value: LText | undefined, locale: string, fallback: string): boolean {
  if (value === undefined || locale === fallback) return false;
  if (typeof value === "string") return value.trim() !== "";
  return !value[locale] && Object.values(value).some(Boolean);
}
