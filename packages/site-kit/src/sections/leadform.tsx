/**
 * "Get your website": a project enquiry asked in five steps without scripts. Every answer given so
 * far travels with the form as hidden fields, and the server (the project-enquiries module) checks
 * each step. The page of the website shows step one; later steps are server pages.
 */
import type { RenderContext, SectionDef } from "../context";
import { sectionClass } from "../parts";
import { bestTextOn, mix, themeCss } from "../theme";
import type { LText, Theme, Work } from "../schema";

export const LEAD_STEPS = 5;
const L = (en: string, hi: string) => ({ en, hi });

/** The fixed choices; the first word is what is stored. */
export const CATEGORIES = {
  gym: L("Gym", "जिम"), restaurant: L("Restaurant", "रेस्टोरेंट"), hotel: L("Hotel", "होटल"), salon: L("Salon", "सैलून"),
  "real-estate": L("Real estate", "रियल एस्टेट"), healthcare: L("Healthcare", "स्वास्थ्य"), education: L("Education", "शिक्षा"),
  ecommerce: L("E-commerce", "ई-कॉमर्स"), wedding: L("Wedding", "शादी"), corporate: L("Corporate", "कंपनी"), other: L("Other", "अन्य"),
} as const;
export const SITE_TYPES = {
  business: L("Business website", "बिज़नेस वेबसाइट"), ecommerce: L("E-commerce", "ई-कॉमर्स"), booking: L("Booking website", "बुकिंग वेबसाइट"),
  portfolio: L("Portfolio", "पोर्टफ़ोलियो"), landing: L("Landing page", "लैंडिंग पेज"), custom: L("Custom website", "कस्टम वेबसाइट"), unsure: L("Not sure yet", "अभी तय नहीं"),
} as const;
export const PAGE_COUNTS = { "1": L("1 page", "1 पेज"), "2-5": L("2 to 5 pages", "2 से 5 पेज"), "6-10": L("6 to 10 pages", "6 से 10 पेज"), "10+": L("More than 10", "10 से ज़्यादा"), unsure: L("Not sure", "पता नहीं") } as const;
export const FEATURES = {
  "contact-form": L("Contact form", "संपर्क फ़ॉर्म"), whatsapp: L("WhatsApp button", "व्हाट्सऐप बटन"), booking: L("Appointment booking", "अपॉइंटमेंट बुकिंग"),
  payments: L("Online payments", "ऑनलाइन भुगतान"), catalogue: L("Product catalogue", "प्रोडक्ट सूची"), login: L("Customer login", "ग्राहक लॉगिन"),
  dashboard: L("Admin dashboard", "एडमिन डैशबोर्ड"), blog: L("Blog", "ब्लॉग"), other: L("Other", "अन्य"),
} as const;
export const BUDGETS = {
  "under-5k": L("Under ₹5,000", "₹5,000 से कम"), "5-10k": L("₹5,000 – ₹10,000", "₹5,000 – ₹10,000"), "10-25k": L("₹10,000 – ₹25,000", "₹10,000 – ₹25,000"),
  "25-50k": L("₹25,000 – ₹50,000", "₹25,000 – ₹50,000"), "50k+": L("₹50,000 or more", "₹50,000 या ज़्यादा"), undecided: L("Not decided", "तय नहीं"),
} as const;

/** Colour sets a visitor can ask for: page background, text, main colour, second colour. */
export const PALETTES = {
  ember: { name: L("Ember", "एम्बर"), use: L("Agencies, gyms, bold brands", "एजेंसी, जिम, दमदार ब्रांड"), colors: ["#faf7f2", "#181716", "#ff6a1f", "#2f2b27"] },
  forest: { name: L("Forest", "फ़ॉरेस्ट"), use: L("Organic, resorts, wellness", "ऑर्गैनिक, रिज़ॉर्ट, वेलनेस"), colors: ["#f6f4ec", "#16251c", "#1f6b45", "#c9a227"] },
  ocean: { name: L("Ocean", "ओशन"), use: L("Clinics, travel, software", "क्लिनिक, ट्रैवल, सॉफ़्टवेयर"), colors: ["#f5f9fc", "#0c1f33", "#0b6fb8", "#14b8a6"] },
  plum: { name: L("Plum", "प्लम"), use: L("Salons, weddings, boutiques", "सैलून, शादी, बुटीक"), colors: ["#fbf6f3", "#2b1a1f", "#7a2e45", "#b98b4a"] },
  midnight: { name: L("Midnight", "मिडनाइट"), use: L("Photography, events, nightlife", "फ़ोटोग्राफ़ी, इवेंट, नाइटलाइफ़"), colors: ["#0f1117", "#f2f3f7", "#8b7cff", "#22d3ee"] },
  sunshine: { name: L("Sunshine", "सनशाइन"), use: L("Schools, bakeries, kids", "स्कूल, बेकरी, बच्चे"), colors: ["#fffaeb", "#2a2113", "#f2b705", "#e4572e"] },
  slate: { name: L("Slate", "स्लेट"), use: L("Law, finance, companies", "क़ानून, वित्त, कंपनी"), colors: ["#f4f5f7", "#111827", "#334155", "#2563eb"] },
  rose: { name: L("Rose", "रोज़"), use: L("Beauty, fashion, gifts", "ब्यूटी, फ़ैशन, गिफ़्ट"), colors: ["#fff5f6", "#3a1620", "#d6406b", "#f4a261"] },
} as const;

/** The colour rules that show any design in one palette; its fonts and shapes stay its own. */
export function paletteSkin(key: string, theme: Theme): string {
  if (!Object.hasOwn(PALETTES, key)) return "";
  const [bg, text, main, second] = PALETTES[key as keyof typeof PALETTES].colors;
  const colors = { bg, text, primary: main, accent: second, surface: mix(bg, text, 0.06), muted: mix(text, bg, 0.3), border: mix(bg, text, 0.16), onPrimary: bestTextOn(main) };
  const mode = key === "midnight" ? "dark" : "light";
  const colour = /^--(bg|surface|text|muted|primary|on-primary|link|accent|on-accent|accent-on-primary|border):/;
  const rules = themeCss({ ...theme, mode, colors }).slice(":root{".length, -1).split(";");
  return `\n:root{${rules.filter((rule) => colour.test(rule) || rule.startsWith("color-scheme")).join(";")}}`;
}

export const TEXT = {
  title: L("Tell us about your website", "अपनी वेबसाइट के बारे में बताएँ"),
  step: L("Step", "चरण"),
  steps: [L("Your details", "आपकी जानकारी"), L("Your business", "आपका कारोबार"), L("What you need", "आपको क्या चाहिए"), L("Design", "डिज़ाइन"), L("Budget and notes", "बजट और बाकी बातें")],
  name: L("Full name", "पूरा नाम"), business: L("Business name", "कारोबार का नाम"), email: L("Email", "ईमेल"), phone: L("Phone number", "फ़ोन नंबर"),
  whatsapp: L("WhatsApp number (optional)", "व्हाट्सऐप नंबर (वैकल्पिक)"), category: L("Business category", "कारोबार का प्रकार"), location: L("City or area", "शहर या इलाका"),
  website: L("Existing website (optional)", "मौजूदा वेबसाइट (वैकल्पिक)"), siteType: L("Website type", "वेबसाइट का प्रकार"), pages: L("Number of pages (estimate)", "पेज (अंदाज़ा)"),
  features: L("Features you need", "कौन सी सुविधाएँ चाहिए"), demo: L("Choose a design", "डिज़ाइन चुनें"), customDesign: L("Something of my own (custom design)", "मेरा अपना (कस्टम डिज़ाइन)"),
  preview: L("Look at the designs (opens in a new tab)", "डिज़ाइन देखें (नए टैब में)"), idea: L("Your design idea (optional)", "आपका डिज़ाइन आइडिया (वैकल्पिक)"),
  palette: L("Colour palette", "रंग पैलेट"), anyPalette: L("No preference", "कोई पसंद नहीं"), use: L("Use these colours", "ये रंग चुनें"), see: L("See designs in these colours", "इन रंगों में डिज़ाइन देखें"), original: L("Original colours", "असली रंग"),
  inColours: L("Designs in your colours", "आपके रंगों में डिज़ाइन"), sample: L("Colours change; the sample drawings keep their own.", "रंग बदलते हैं; नमूना चित्र अपने रंग में रहते हैं।"), suits: L("Suits", "किसके लिए"),
  budget: L("Budget", "बजट"), notes: L("Anything else we should know? (optional)", "और कुछ बताना चाहें? (वैकल्पिक)"),
  consent: L("You may contact me about this enquiry.", "इस पूछताछ के बारे में मुझसे संपर्क कर सकते हैं।"),
  choose: L("Choose…", "चुनें…"), next: L("Continue", "आगे"), back: L("Back", "पीछे"), send: L("Submit project enquiry", "पूछताछ भेजें"),
  fix: L("Please check the marked fields.", "कृपया निशान वाली जगहें जाँचें।"), wrong: L("Please check this.", "कृपया इसे जाँचें।"),
  sentTitle: L("Your enquiry is saved", "आपकी पूछताछ सेव हो गई"), sentBody: L("Thank you. We will contact you using the details you gave.", "धन्यवाद। हम आपकी दी हुई जानकारी पर संपर्क करेंगे।"),
  chat: L("Chat on WhatsApp", "व्हाट्सऐप पर बात करें"), waMessage: L("Hello, I have just sent a website enquiry.", "नमस्ते, मैंने अभी वेबसाइट के लिए पूछताछ भेजी है।"),
};

export type LeadValues = Partial<Record<"name" | "business" | "email" | "phone" | "whatsapp" | "category" | "location" | "website" | "siteType" | "pages" | "demo" | "palette" | "idea" | "budget" | "notes" | "consent", string>> & { features?: string[] };

/** The fields asked at each step; the others travel hidden. */
export const STEP_FIELDS = [
  ["name", "business", "email", "phone", "whatsapp"],
  ["category", "location", "website"],
  ["siteType", "pages", "features"],
  ["demo", "palette", "idea"],
  ["budget", "notes", "consent"],
] as const;

/** Designs a visitor can ask for: the pieces of work that can be opened. */
export const demosOf = (works: Work[]) => works.filter((w) => w.url);

/** What is wrong with a field, in words the visitor can act on; other fields get the general message. */
const WHY: Record<string, { en: string; hi: string }> = {
  name: L("Enter your name.", "अपना नाम लिखें।"),
  business: L("Enter the name of your business.", "अपने कारोबार का नाम लिखें।"),
  email: L("Enter an email address like name@example.com.", "name@example.com जैसा ईमेल पता लिखें।"),
  phone: L("Enter a phone number of 6 to 20 digits.", "6 से 20 अंकों का फ़ोन नंबर लिखें।"),
  whatsapp: L("Enter a number of 6 to 20 digits, or leave it empty.", "6 से 20 अंकों का नंबर लिखें, या खाली छोड़ें।"),
  location: L("Enter your city or town.", "अपना शहर लिखें।"),
  category: L("Choose one option.", "एक विकल्प चुनें।"),
  siteType: L("Choose one option.", "एक विकल्प चुनें।"),
  pages: L("Choose one option.", "एक विकल्प चुनें।"),
  budget: L("Choose one option.", "एक विकल्प चुनें।"),
  consent: L("Tick the box so that we may contact you.", "हम आपसे संपर्क कर सकें, इसके लिए बॉक्स पर निशान लगाएँ।"),
};

export function LeadForm({ ctx, step, values, errors = [] }: { ctx: RenderContext; step: number; values: LeadValues; errors?: string[] }) {
  const t = (value: LText) => ctx.t(value);
  const here: readonly string[] = STEP_FIELDS[step - 1]!;
  const bad = (name: string) => (errors.includes(name) ? <span className="err" id={`lead-${name}-err`}>{t(WHY[name] ?? TEXT.wrong)}</span> : null);
  const aria = (name: string) => (errors.includes(name) ? { "aria-invalid": true, "aria-describedby": `lead-${name}-err` } : {});
  const input = (name: keyof LeadValues & keyof typeof TEXT, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>
      {t(TEXT[name] as LText)}
      <input name={name} defaultValue={values[name] as string} {...aria(name)} {...props} />
      {bad(name)}
    </label>
  );
  const select = (name: "category" | "siteType" | "pages" | "budget", options: Record<string, LText>) => (
    <label>
      {t(TEXT[name])}
      <select name={name} defaultValue={values[name] ?? ""} required {...aria(name)}>
        <option value="">{t(TEXT.choose)}</option>
        {Object.entries(options).map(([key, label]) => (
          <option key={key} value={key}>
            {t(label)}
          </option>
        ))}
      </select>
      {bad(name)}
    </label>
  );
  const hidden = STEP_FIELDS.flat().filter((name) => !here.includes(name));
  return (
    <form className="leadform" method="post" action={ctx.pathUrl("start")}>
      <input type="hidden" name="locale" value={ctx.locale} />
      <input type="hidden" name="step" value={step} />
      {hidden.flatMap((name) => (name === "features" ? (values.features ?? []) : values[name] ? [values[name]!] : []).map((value) => <input key={`${name}-${value}`} type="hidden" name={name} value={value} />))}
      {/* People do not see this field; only automatic form fillers complete it. */}
      <p className="sr-only" aria-hidden="true">
        <label>
          Company URL
          <input name="company_url" tabIndex={-1} autoComplete="off" />
        </label>
      </p>
      <p className="progress">
        {t(TEXT.step)} {step} / {LEAD_STEPS}
      </p>
      <progress value={step} max={LEAD_STEPS} aria-hidden="true" />
      <h2>{t(TEXT.steps[step - 1]!)}</h2>
      {errors.length ? (
        <p className="err" role="alert">
          {t(TEXT.fix)}
        </p>
      ) : null}
      {step === 1 ? (
        <>
          {input("name", { required: true, maxLength: 100, autoComplete: "name" })}
          {input("business", { required: true, maxLength: 120, autoComplete: "organization" })}
          {input("email", { type: "email", required: true, maxLength: 254, autoComplete: "email" })}
          {input("phone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
          {input("whatsapp", { type: "tel", maxLength: 20 })}
        </>
      ) : null}
      {step === 2 ? (
        <>
          {select("category", CATEGORIES)}
          {input("location", { required: true, maxLength: 120 })}
          {input("website", { maxLength: 200, inputMode: "url" })}
        </>
      ) : null}
      {step === 3 ? (
        <>
          {select("siteType", SITE_TYPES)}
          {select("pages", PAGE_COUNTS)}
          <fieldset>
            <legend>{t(TEXT.features)}</legend>
            {Object.entries(FEATURES).map(([key, label]) => (
              <label key={key} className="check">
                <input type="checkbox" name="features" value={key} defaultChecked={values.features?.includes(key)} /> {t(label)}
              </label>
            ))}
          </fieldset>
        </>
      ) : null}
      {step === 4 ? (
        <>
          <label>
            {t(TEXT.demo)}
            <select name="demo" defaultValue={values.demo ?? ""} {...aria("demo")}>
              <option value="">{t(TEXT.customDesign)}</option>
              {demosOf(ctx.site.content.works).map((work) => (
                <option key={work.id} value={work.id}>
                  {t(work.name)}
                </option>
              ))}
            </select>
            {bad("demo")}
          </label>
          {ctx.site.pages.some((p) => p.id === "demos") ? (
            <p>
              <a href={ctx.pageUrl("demos")} target="_blank" rel="noopener">
                {t(TEXT.preview)}
              </a>
            </p>
          ) : null}
          <label>
            {t(TEXT.palette)}
            <select name="palette" defaultValue={values.palette ?? ""} {...aria("palette")}>
              <option value="">{t(TEXT.anyPalette)}</option>
              {Object.entries(PALETTES).map(([key, p]) => (
                <option key={key} value={key}>
                  {t(p.name)}
                </option>
              ))}
            </select>
            {bad("palette")}
          </label>
          <label>
            {t(TEXT.idea)}
            <textarea name="idea" rows={4} maxLength={1500} defaultValue={values.idea} {...aria("idea")} />
            {bad("idea")}
          </label>
        </>
      ) : null}
      {step === 5 ? (
        <>
          {select("budget", BUDGETS)}
          <label>
            {t(TEXT.notes)}
            <textarea name="notes" rows={5} maxLength={2000} defaultValue={values.notes} {...aria("notes")} />
            {bad("notes")}
          </label>
          <label className="check">
            <input type="checkbox" name="consent" value="yes" required {...aria("consent")} /> {t(TEXT.consent)}
          </label>
          {bad("consent")}
        </>
      ) : null}
      <div className="actions">
        {/* The forward button comes first so that the Enter key moves forward. */}
        <button className="btn btn-solid" type="submit" name="go" value="next">
          {t(step === LEAD_STEPS ? TEXT.send : TEXT.next)}
        </button>
        {step > 1 ? (
          <button className="btn btn-ghost" type="submit" name="go" value="back" formNoValidate>
            {t(TEXT.back)}
          </button>
        ) : null}
      </div>
    </form>
  );
}

/** Each palette as style rules: the pages forbid inline styles. */
const paletteCss = Object.entries(PALETTES)
  .map(([key, { colors: [bg, text, main, second] }]) => `.pal-${key}{--p-bg:${bg};--p-text:${text};--p-main:${main};--p-second:${second}}`)
  .join("\n");

function Palettes({ ctx }: { ctx: RenderContext }) {
  return (
    <ul className="grid palettes">
      {Object.entries(PALETTES).map(([key, p]) => (
        <li key={key} className={`palette pal-${key}`}>
          {/* A small picture of a page in these colours. */}
          <div className="mock" aria-hidden="true">
            <i />
            <b>Aa</b>
            <em />
            <em />
            <span />
            <u />
          </div>
          <h2>{ctx.t(p.name)}</h2>
          <p className="muted">
            {ctx.t(TEXT.suits)}: {ctx.t(p.use)}
          </p>
          <p className="codes">
            {p.colors.map((hex, i) => (
              <code key={hex}>
                <span className={`dot dot-${i}`} aria-hidden="true" />
                {hex}
              </code>
            ))}
          </p>
          <form action={ctx.pathUrl("palette-demos")} method="get">
            <input type="hidden" name="palette" value={key} />
            <input type="hidden" name="lang" value={ctx.locale} />
            <button className="btn btn-solid" type="submit" aria-label={`${ctx.t(TEXT.see)}: ${ctx.t(p.name)}`}>
              {ctx.t(TEXT.see)}
            </button>
          </form>
          <form action={ctx.pathUrl("start")} method="get">
            <input type="hidden" name="palette" value={key} />
            <input type="hidden" name="lang" value={ctx.locale} />
            <button className="btn btn-ghost" type="submit" aria-label={`${ctx.t(TEXT.use)}: ${ctx.t(p.name)}`}>
              {ctx.t(TEXT.use)}
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}

const css = `
.palettes{list-style:none;margin:0;padding:0;grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr))}
.palette{display:flex;flex-direction:column;gap:.6rem;padding:.9rem .9rem 1.25rem;background:var(--bg);border:1px solid var(--border);border-radius:22px;box-shadow:var(--shadow)}
.palette h2,.palette p,.palette form{margin:0}
.palette h2{font-size:1.4rem;padding-inline:.4rem}
.palette p,.palette form{padding-inline:.4rem}
.palette .codes+form{margin-top:auto}
.palette .btn{font-size:.95rem}
.palette .btn{width:100%}
.mock{display:grid;grid-template-columns:1fr auto;gap:.55rem;padding:1.1rem;aspect-ratio:4/3;align-content:start;background:var(--p-bg);border-radius:14px;border:1px solid var(--border)}
.mock i{grid-column:1/-1;height:.5rem;width:35%;border-radius:9px;background:var(--p-second)}
.mock b{grid-column:1/-1;font-family:var(--font-heading);font-size:3rem;line-height:1.1;color:var(--p-text)}
.mock em{grid-column:1/-1;height:.45rem;width:80%;border-radius:9px;background:var(--p-text);opacity:.28}
.mock em+em{width:60%}
.mock span{margin-top:.6rem;height:2.1rem;width:7rem;border-radius:99px;background:var(--p-main)}
.mock u{margin-top:.6rem;width:2.1rem;height:2.1rem;border-radius:50%;background:var(--p-second)}
.codes{display:grid;grid-template-columns:1fr 1fr;gap:.35rem}
.codes code{display:flex;align-items:center;gap:.4rem;font-size:.8rem}
.dot{width:1rem;height:1rem;flex:none;border-radius:50%;border:1px solid var(--muted)}
.dot-0{background:var(--p-bg)}.dot-1{background:var(--p-text)}.dot-2{background:var(--p-main)}.dot-3{background:var(--p-second)}
.leadbox .wrap{max-width:44rem}
.leadform{display:grid;gap:1.1rem;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.6);padding:clamp(1.25rem,4vw,2.5rem);box-shadow:var(--shadow)}
.leadform label{display:grid;gap:.35rem;font-weight:600}
.leadform input:not([type=checkbox]),.leadform select,.leadform textarea{width:100%;min-height:3rem;padding:.6rem .8rem;font:inherit;font-weight:400;color:var(--text);background:var(--bg);border:1px solid var(--muted);border-radius:var(--radius-button)}
.leadform [aria-invalid]{border-color:#b3261e;border-width:2px}
.leadform .err{color:#b3261e;font-weight:600;margin:0}
.leadform fieldset{border:0;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,14rem),1fr));gap:.25rem 1rem}
.leadform legend{font-weight:600;padding:0;margin-bottom:.4rem}
.leadform .check{display:flex;align-items:center;gap:.6rem;min-height:2.75rem;font-weight:400}
.leadform .check input{width:1.2rem;height:1.2rem;flex:none;accent-color:var(--primary)}
.leadform .progress{margin:0;font-weight:700;color:var(--link)}
.leadform progress{width:100%;height:.4rem;accent-color:var(--primary)}
.leadform h2{font-size:1.5rem;margin:0}
.leadform .actions{margin-top:.5rem}
${paletteCss}
`;

export const section: SectionDef = {
  type: "leadform",
  version: "1.0.0",
  description: "Project enquiry in five steps; only for websites with the project-enquiries module.",
  variants: ["steps", "palettes"],
  css,
  hasContent: (site) => Boolean(site.server?.modules.includes("project-enquiries")),
  render(ctx, s) {
    if (s.variant === "palettes")
      return (
        <section className={sectionClass("palettebox", s)}>
          <div className="wrap">
            <Palettes ctx={ctx} />
          </div>
        </section>
      );
    return (
      <section className={sectionClass("leadbox", s)}>
        <div className="wrap">
          <LeadForm ctx={ctx} step={1} values={{}} />
        </div>
      </section>
    );
  },
};
