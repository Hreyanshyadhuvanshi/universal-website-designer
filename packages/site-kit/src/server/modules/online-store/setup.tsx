/**
 * The owner's screen for the store: which products are sold and at what price, delivery, how
 * the customer may pay and collect, and the shop's own words about delivery and returns.
 * Saved in the database; content/site.json is not rewritten. Pieces in stock have their own screen.
 */
import { LOCALE_NAMES, pick } from "../../../i18n";
import { type LText, MAX_STORE_PRODUCTS, type SiteConfig, type Store, storeSchema } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { payerOf, type Route } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { choicesOf, fingerprint, forgetSetup, loadSetup, refreshView, saveSetup } from "./store";

const PERMISSION = "shop.setup";
const FORM_LIMIT = 256 * 1024;
const RULES = [
  ["deliveryCharge", "Delivery charge in rupees (0 means delivery is free)", 0, 100_000],
  ["freeAbove", "Delivery is free for orders of at least this many rupees (0 means never)", 0, 10_000_000],
  ["maxQuantity", "Most pieces of one product in one order", 1, 100],
] as const;

type Values = URLSearchParams;

const inLanguage = (value: LText, locale: string, site: SiteConfig) => {
  if (typeof value === "string") return locale === site.locales.default ? value : "";
  return site.locales.list.length === 1 ? value[locale] || Object.values(value).find(Boolean) || "" : (value[locale] ?? "");
};

const clean = (value: string | null) => (value ?? "").replace(/\r\n/g, "\n").trim();

function valuesOf(setup: Store, site: SiteConfig): Values {
  const values = new URLSearchParams({ holdMinutes: String(setup.holdMinutes) });
  for (const [key] of RULES) values.set(key, String(setup[key]));
  for (const flag of ["cod", "pickup", "online"] as const) if (setup[flag]) values.set(flag, "yes");
  for (const locale of site.locales.list) {
    values.set(`policy.${locale}`, inLanguage(setup.policy, locale, site));
    values.set(`time.${locale}`, inLanguage(setup.deliveryTime, locale, site));
  }
  for (const p of setup.products) {
    values.set(`price.${p.id}`, String(p.price));
    for (const c of p.choices) if (c.price !== null) values.set(`cprice.${p.id}.${c.option}`, String(c.price));
  }
  return values;
}

/** Words in every language of the website; the stored shape is kept when nothing changed. */
function localised(values: Values, prefix: string, original: LText, site: SiteConfig): LText {
  const entries = site.locales.list.map((l) => [l, clean(values.get(`${prefix}.${l}`))] as const);
  if (entries.every(([l, v]) => v === inLanguage(original, l, site).trim())) return original;
  const filled = entries.filter(([, v]) => v);
  if (!filled.length) return "";
  if (filled.length === 1 && filled[0]?.[0] === site.locales.default) return filled[0][1];
  return Object.fromEntries(filled);
}

function read(values: Values, current: Store, site: SiteConfig, paying: boolean): { setup?: Store; errors: string[] } {
  const errors: string[] = [];
  const number = (name: string) => (clean(values.get(name)) === "" ? Number.NaN : Number(values.get(name)));
  const text = (value: LText, most: number, label: string) => {
    const parts = typeof value === "string" ? [value] : Object.values(value);
    if (parts.some((p) => p.length > most || !noControls(p))) errors.push(`${label} can be up to ${most} characters of plain text`);
    return value;
  };
  const products: { id: string; price: number; stock: number | null; choices: { option: string; price: number | null; stock: number | null }[] }[] = [];
  for (const product of site.content.products) {
    const entered = clean(values.get(`price.${product.id}`));
    if (!entered) continue;
    const price = Number(entered);
    const name = pick(product.name, site.locales.default, site.locales.default) || product.id;
    if (!/^\d{1,8}$/.test(entered) || !(price >= 1 && price <= 10_000_000)) {
      errors.push(`${name}: the price is a whole number of rupees from 1 to 10,000,000`);
      continue;
    }
    const before = current.products.find((p) => p.id === product.id);
    const choices: { option: string; price: number | null; stock: number | null }[] = [];
    for (const option of choicesOf(site, product)) {
      const asked = clean(values.get(`cprice.${product.id}.${option}`));
      let own: number | null = null;
      if (asked) {
        own = Number(asked);
        if (!/^\d{1,8}$/.test(asked) || !(own >= 1 && own <= 10_000_000)) {
          errors.push(`${name}, ${option}: the price is a whole number of rupees from 1 to 10,000,000`);
          continue;
        }
      }
      // A choice stays listed when it has its own price, or a first count from the delivered file.
      const first = before?.choices.find((c) => c.option === option)?.stock ?? null;
      if (own !== null || first !== null) choices.push({ option, price: own, stock: first });
    }
    products.push({ id: product.id, price, stock: before?.stock ?? null, choices });
  }
  if (products.length > MAX_STORE_PRODUCTS) errors.push(`At most ${MAX_STORE_PRODUCTS} products can be sold`);
  // The payment box is on the screen only with a payments module; a box that was not sent keeps what was saved.
  const flag = (name: "cod" | "pickup" | "online") => (name === "online" && !paying ? current.online : values.get(name) === "yes");
  const result = storeSchema.safeParse({
    products,
    deliveryCharge: number("deliveryCharge"),
    freeAbove: clean(values.get("freeAbove")) ? number("freeAbove") : 0,
    maxQuantity: number("maxQuantity"),
    holdMinutes: values.has("holdMinutes") ? number("holdMinutes") : current.holdMinutes,
    cod: flag("cod"),
    pickup: flag("pickup"),
    online: flag("online"),
    policy: text(localised(values, "policy", current.policy, site), 2000, "The delivery and returns text"),
    deliveryTime: text(localised(values, "time", current.deliveryTime, site), 200, "The delivery time"),
  });
  if (!result.success) {
    for (const issue of result.error.issues) {
      const part = issue.path[0];
      const rule = RULES.find(([key]) => key === part);
      if (rule) errors.push(`${rule[1]}: a whole number from ${rule[2]} to ${rule[3]}`);
      else if (part === "holdMinutes") errors.push("The time an order is kept while paying: a whole number from 15 to 60");
      else if (part === "products") errors.push("A product price is wrong");
      else errors.push(issue.message.replace(/^./, (first) => first.toUpperCase()));
    }
  }
  return errors.length || !result.success ? { errors: [...new Set(errors)] } : { setup: result.data, errors: [] };
}

async function editor(request: AppRequest, app: AppContext, options: { status?: number; errors?: string[]; values?: Values } = {}): Promise<AppResponse> {
  const session = request.session!;
  const site = app.website.current();
  const { setup, saved, fileChanged } = await loadSetup(app);
  const values = options.values ?? valuesOf(setup, site);
  const locales = site.locales.list;
  const paying = !!payerOf(app.modules);
  const named = (label: string, locale: string) => (locales.length > 1 ? `${label} (${LOCALE_NAMES[locale] ?? locale})` : label);
  return adminPage(app, request, {
    title: "Store setup",
    status: options.status,
    main: (
      <>
        {request.query.has("saved") ? <Notice kind="ok">Saved. The store follows these settings now.</Notice> : null}
        {options.errors?.length ? <Notice kind="error">Not saved. {options.errors.slice(0, 8).join(". ")}.</Notice> : null}
        {fileChanged ? <Notice kind="warn">The website file was updated after the store settings were saved here. Your saved version is still used.</Notice> : null}
        {setup.products.length ? null : <Notice kind="warn">Nothing is for sale yet: give a price to at least one product.</Notice>}
        <form method="post" action="/admin/store-setup">
          <Csrf token={session.csrf} />
          <input type="hidden" name="version" value={values.get("version") ?? fingerprint(setup)} />
          <fieldset>
            <legend>Delivery and ways to pay</legend>
            {RULES.map(([key, label, min, max]) => (
              <label key={key}>
                {label}
                <input type="number" name={key} required min={min} max={max} defaultValue={values.get(key) ?? ""} />
              </label>
            ))}
            <label className="check">
              <input type="checkbox" name="cod" value="yes" defaultChecked={values.get("cod") === "yes"} /> Customers may pay when the order arrives
            </label>
            <label className="check">
              <input type="checkbox" name="pickup" value="yes" defaultChecked={values.get("pickup") === "yes"} /> Customers may collect from the shop and pay there
            </label>
            {paying ? (
              <>
                <label className="check">
                  <input type="checkbox" name="online" value="yes" defaultChecked={values.get("online") === "yes"} /> Customers may pay the whole amount online (needs the Razorpay account under Payments)
                </label>
                <label>
                  Time an order is kept while the customer pays online (minutes)
                  <input type="number" name="holdMinutes" required min={15} max={60} defaultValue={values.get("holdMinutes") ?? ""} />
                </label>
              </>
            ) : null}
          </fieldset>
          <fieldset>
            <legend>Your words</legend>
            {locales.map((locale) => (
              <label key={`time${locale}`}>
                {named("How long delivery takes (shown to customers)", locale)}
                <input name={`time.${locale}`} maxLength={200} defaultValue={values.get(`time.${locale}`) ?? ""} />
              </label>
            ))}
            {locales.map((locale) => (
              <label key={`policy${locale}`}>
                {named("Delivery, returns and refunds (shown at checkout and on the order page)", locale)}
                <textarea name={`policy.${locale}`} rows={4} maxLength={2000} defaultValue={values.get(`policy.${locale}`) ?? ""} />
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Products and prices</legend>
            <p className="hint">Whole rupees for one piece, as the customer pays. Leave a box empty for a product that is not sold online. A choice (a size or a colour) with an empty box costs what its product costs. Products and choices come from the catalogue; to add one, edit the catalogue first.</p>
            <div className="scroll inbox">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Price in rupees</th>
                  </tr>
                </thead>
                <tbody>
                  {site.content.products.flatMap((product) => {
                    const label = pick(product.name, site.locales.default, site.locales.default) || product.id;
                    return [
                      <tr key={product.id}>
                        <td>{[pick(product.name, site.locales.default, site.locales.default), product.code].filter(Boolean).join(" — ") || product.id}</td>
                        <td>
                          <input type="number" name={`price.${product.id}`} min={1} max={10_000_000} defaultValue={values.get(`price.${product.id}`) ?? ""} aria-label={`Price of ${label}`} />
                        </td>
                      </tr>,
                      ...choicesOf(site, product).map((option) => (
                        <tr key={`${product.id}|${option}`}>
                          <td>
                            <span className="muted">↳ </span>
                            {option}
                          </td>
                          <td>
                            <input type="number" name={`cprice.${product.id}.${option}`} min={1} max={10_000_000} defaultValue={values.get(`cprice.${product.id}.${option}`) ?? ""} placeholder="same" aria-label={`Price of ${label}, ${option}`} />
                          </td>
                        </tr>
                      )),
                    ];
                  })}
                </tbody>
              </table>
            </div>
          </fieldset>
          <p className="hint">Enter only real prices and real promises. Pieces in stock are set under Stock.</p>
          <button type="submit">Save</button>
        </form>
        {saved ? (
          <form method="post" action="/admin/store-setup/reset" className="panel">
            <Csrf token={session.csrf} />
            <label className="check">
              <input type="checkbox" name="confirm" value="yes" required /> Discard everything saved on this screen and use the settings delivered with the website
            </label>
            <button type="submit" className="quiet">
              Use the delivered settings
            </button>
          </form>
        ) : null}
      </>
    ),
  });
}

async function save(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const { setup } = await loadSetup(app);
  const refuse = (status: number, errors: string[]) => editor(request, app, { status, errors, values: request.form });
  if (request.form.get("version") !== fingerprint(setup)) return refuse(409, ["These settings were changed in another window after you opened the form. Copy what you need, then open the page again"]);
  const result = read(request.form, setup, app.website.current(), !!payerOf(app.modules));
  if (!result.setup) return refuse(400, result.errors);
  if (fingerprint(result.setup) !== fingerprint(setup)) {
    await saveSetup(app, result.setup, request.session!.user.id);
    await audit(app.db, request.session!.user.id, "shop.setup", `${result.setup.products.length} products for sale`, app.now());
    await refreshView(app);
  }
  return redirect("/admin/store-setup?saved=1");
}

export const setupRoutes: Route[] = [
  { method: "GET", path: "/admin/store-setup", access: PERMISSION, csrf: "none", description: "Products for sale, prices, delivery and ways to pay", handler: (request, app) => editor(request, app) },
  { method: "POST", path: "/admin/store-setup", access: PERMISSION, csrf: "session", maxBody: FORM_LIMIT, description: "Save the store settings", handler: save },
  {
    method: "POST",
    path: "/admin/store-setup/reset",
    access: PERMISSION,
    csrf: "session",
    description: "Return to the delivered store settings",
    async handler(request, app) {
      if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm");
      await forgetSetup(app);
      await audit(app.db, request.session!.user.id, "shop.setup.reset", "", app.now());
      await refreshView(app);
      return redirect("/admin/store-setup?saved=1");
    },
  },
];
