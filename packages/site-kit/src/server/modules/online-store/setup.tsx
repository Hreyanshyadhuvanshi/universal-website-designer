/**
 * The owner's screen for the store: which products are sold and at what price, delivery, how
 * the customer may pay and collect, and the shop's own words about delivery and returns.
 * Saved in the database; content/site.json is not rewritten. Pieces in stock have their own screen.
 */
import { LOCALE_NAMES, pick } from "../../../i18n";
import { type Coupon, type LText, MAX_COUPONS, MAX_STORE_PRODUCTS, type SiteConfig, type Store, storeSchema } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { payerOf, type Route } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { noControls } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { choicesOf, couponUses, fingerprint, forgetSetup, loadSetup, refreshView, saveSetup } from "./store";

const PERMISSION = "shop.setup";
const FORM_LIMIT = 256 * 1024;
const RULES = [
  ["deliveryCharge", "Delivery charge in {money} (0 means delivery is free)", 0, 100_000],
  ["freeAbove", "Delivery is free for orders of goods worth at least this much in {money} (0 means never)", 0, 10_000_000],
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
  setup.coupons.forEach((c, i) => {
    values.set(`coupon.${i}.code`, c.code);
    values.set(`coupon.${i}.kind`, c.kind);
    values.set(`coupon.${i}.value`, String(c.value));
    values.set(`coupon.${i}.minOrder`, c.minOrder ? String(c.minOrder) : "");
    values.set(`coupon.${i}.maxDiscount`, c.maxDiscount ? String(c.maxDiscount) : "");
    values.set(`coupon.${i}.from`, c.from);
    values.set(`coupon.${i}.to`, c.to);
    values.set(`coupon.${i}.maxUses`, c.maxUses ? String(c.maxUses) : "");
    if (c.oncePerPhone) values.set(`coupon.${i}.oncePerPhone`, "yes");
    if (c.active) values.set(`coupon.${i}.active`, "yes");
  });
  return values;
}

/** Rows shown for discount codes: those saved, plus empty ones to add new codes (a row without a code is ignored). */
const couponRows = (values: Values) => {
  let last = -1;
  for (const key of values.keys()) {
    const m = /^coupon\.(\d+)\.code$/.exec(key);
    if (m) last = Math.max(last, Number(m[1]));
  }
  return Math.min(MAX_COUPONS, last + 1 + 3);
};

const NUMBER = (text: string, least: number, most: number, money: boolean) => (money ? /^\d{1,8}(\.\d{1,2})?$/ : /^\d{1,8}$/).test(text) && Number(text) >= least && Number(text) <= most;
const MONEY_RULE = "an amount with at most two decimals";

function readCoupons(values: Values, errors: string[]): Coupon[] {
  const rows: unknown[] = [];
  for (let i = 0; i < MAX_COUPONS; i++) {
    const code = clean(values.get(`coupon.${i}.code`));
    if (!code || values.get(`coupon.${i}.remove`) === "yes") continue;
    const field = (name: string) => clean(values.get(`coupon.${i}.${name}`));
    const whole = (name: string, label: string, least: number, most: number, money = false) => {
      const text = field(name);
      if (!text) return least === 0 ? 0 : Number.NaN;
      if (NUMBER(text, least, most, money)) return Number(text);
      errors.push(`${code.toUpperCase()}: ${label} is ${money ? MONEY_RULE : "a whole number"} from ${least} to ${most}`);
      return 0;
    };
    rows.push({
      code,
      kind: field("kind"),
      value: whole("value", "the discount", field("kind") === "percent" ? 1 : 0.01, field("kind") === "percent" ? 90 : 10_000_000, field("kind") !== "percent"),
      minOrder: whole("minOrder", "the smallest order", 0, 10_000_000, true),
      maxDiscount: whole("maxDiscount", "the most it takes off", 0, 10_000_000, true),
      from: field("from"),
      to: field("to"),
      maxUses: whole("maxUses", "the number of orders", 0, 1_000_000),
      oncePerPhone: values.get(`coupon.${i}.oncePerPhone`) === "yes",
      active: values.get(`coupon.${i}.active`) === "yes",
    });
  }
  return rows as Coupon[];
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
    if (!NUMBER(entered, 0.01, 10_000_000, true)) {
      errors.push(`${name}: the price is ${MONEY_RULE} from 0.01 to 10,000,000`);
      continue;
    }
    const before = current.products.find((p) => p.id === product.id);
    const choices: { option: string; price: number | null; stock: number | null }[] = [];
    for (const option of choicesOf(site, product)) {
      const asked = clean(values.get(`cprice.${product.id}.${option}`));
      let own: number | null = null;
      if (asked) {
        own = Number(asked);
        if (!NUMBER(asked, 0.01, 10_000_000, true)) {
          errors.push(`${name}, ${option}: the price is ${MONEY_RULE} from 0.01 to 10,000,000`);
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
    coupons: readCoupons(values, errors),
  });
  if (!result.success) {
    for (const issue of result.error.issues) {
      const part = issue.path[0];
      const rule = RULES.find(([key]) => key === part);
      if (rule) errors.push(`${rule[1].replace("{money}", site.business.currency)}: ${rule[0] === "maxQuantity" ? "a whole number" : MONEY_RULE} from ${rule[2]} to ${rule[3]}`);
      else if (part === "holdMinutes") errors.push("The time an order is kept while paying: a whole number from 15 to 60");
      else if (part === "products") errors.push("A product price is wrong");
      else if (part === "coupons") errors.push(issue.path.length > 2 ? `Discount code ${Number(issue.path[1]) + 1}: ${issue.path[2] === "code" ? "a code is 3 to 20 letters, digits or dashes" : `${String(issue.path[2])} is not valid`}` : issue.message);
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
  const rows = couponRows(values);
  const used = new Map<string, number>();
  for (const c of setup.coupons) used.set(c.code, await couponUses(app, c.code));
  const currency = site.business.currency;
  const named = (label: string, locale: string) => (locales.length > 1 ? `${label} (${LOCALE_NAMES[locale] ?? locale})` : label);
  return adminPage(app, request, {
    title: "Store setup",
    status: options.status,
    main: (
      <>
        {request.query.has("saved") ? <Notice kind="ok">Saved. The store follows these settings now.</Notice> : null}
        {options.errors?.length ? <Notice kind="error">Not saved. {options.errors.slice(0, 8).join(". ")}.</Notice> : null}
        {fileChanged ? <Notice kind="warn">The website file was updated after the store settings were saved here. Your saved version is still used.</Notice> : null}
        {paying && payerOf(app.modules)?.currency(app) !== currency ? (
          <Notice kind="warn">
            Online payment is switched off: the payment account takes {payerOf(app.modules)?.currency(app)}, but this website sells in {currency}. Customers can still pay on delivery or at the shop.
          </Notice>
        ) : null}
        {setup.products.length ? null : <Notice kind="warn">Nothing is for sale yet: give a price to at least one product.</Notice>}
        <form method="post" action="/admin/store-setup">
          <Csrf token={session.csrf} />
          <input type="hidden" name="version" value={values.get("version") ?? fingerprint(setup)} />
          <fieldset>
            <legend>Delivery and ways to pay</legend>
            {RULES.map(([key, label, min, max]) => (
              <label key={key}>
                {label.replace("{money}", currency)}
                <input type="number" name={key} required min={min} max={max} step={key === "maxQuantity" ? 1 : 0.01} defaultValue={values.get(key) ?? ""} />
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
            <p className="hint">The price of one piece in {currency}, as the customer pays (at most two decimals, such as 19.99). Leave a box empty for a product that is not sold online. A choice (a size or a colour) with an empty box costs what its product costs. Products and choices come from the catalogue; to add one, edit the catalogue first.</p>
            <div className="scroll inbox">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Price in {currency}</th>
                  </tr>
                </thead>
                <tbody>
                  {site.content.products.flatMap((product) => {
                    const label = pick(product.name, site.locales.default, site.locales.default) || product.id;
                    return [
                      <tr key={product.id}>
                        <td>{[pick(product.name, site.locales.default, site.locales.default), product.code].filter(Boolean).join(" — ") || product.id}</td>
                        <td>
                          <input type="number" name={`price.${product.id}`} min={0.01} step={0.01} max={10_000_000} defaultValue={values.get(`price.${product.id}`) ?? ""} aria-label={`Price of ${label}`} />
                        </td>
                      </tr>,
                      ...choicesOf(site, product).map((option) => (
                        <tr key={`${product.id}|${option}`}>
                          <td>
                            <span className="muted">↳ </span>
                            {option}
                          </td>
                          <td>
                            <input type="number" name={`cprice.${product.id}.${option}`} min={0.01} step={0.01} max={10_000_000} defaultValue={values.get(`cprice.${product.id}.${option}`) ?? ""} placeholder="same" aria-label={`Price of ${label}, ${option}`} />
                          </td>
                        </tr>
                      )),
                    ];
                  })}
                </tbody>
              </table>
            </div>
          </fieldset>
          <fieldset>
            <legend>Discount codes</legend>
            <p className="hint">A customer types a code in the cart. It takes money off the goods, not off delivery, and never the whole bill. Percent is from 1 to 90. Leave a number box empty for no limit. To remove a code, tick Remove this code. Only offer discounts you really give.</p>
            {Array.from({ length: rows }, (_, i) => {
              const at = `coupon.${i}.`;
              const code = values.get(`${at}code`) ?? "";
              const fresh = !code;
              const number = (name: string, label: string, min: number, max: number, step = 1) => (
                <label>
                  {label}
                  <input type="number" name={`${at}${name}`} min={min} max={max} step={step} defaultValue={values.get(`${at}${name}`) ?? ""} />
                </label>
              );
              return (
                <div className="codes" key={at}>
                  <strong>{code ? `${code} — used ${used.get(code.toUpperCase()) ?? 0} time(s)` : `New code ${i + 1} (leave the code empty to skip)`}</strong>
                  <label>
                    Code
                    <input name={`${at}code`} maxLength={20} defaultValue={code} autoCapitalize="characters" />
                  </label>
                  <label>
                    Type
                    <select name={`${at}kind`} defaultValue={values.get(`${at}kind`) || "percent"}>
                      <option value="percent">Percent off the goods</option>
                      <option value="amount">{currency} off the goods</option>
                    </select>
                  </label>
                  {number("value", `Discount (percent, or ${currency} for an amount)`, 0.01, 10_000_000, 0.01)}
                  {number("minOrder", `Smallest order, ${currency}`, 0, 10_000_000, 0.01)}
                  {number("maxDiscount", `Most a percent takes off, ${currency}`, 0, 10_000_000, 0.01)}
                  {number("maxUses", "Orders allowed in all", 0, 1_000_000)}
                  <label>
                    First day
                    <input type="date" name={`${at}from`} defaultValue={values.get(`${at}from`) ?? ""} />
                  </label>
                  <label>
                    Last day
                    <input type="date" name={`${at}to`} defaultValue={values.get(`${at}to`) ?? ""} />
                  </label>
                  <label className="check">
                    <input type="checkbox" name={`${at}oncePerPhone`} value="yes" defaultChecked={fresh ? true : values.get(`${at}oncePerPhone`) === "yes"} /> One order for each phone number
                  </label>
                  <label className="check">
                    <input type="checkbox" name={`${at}active`} value="yes" defaultChecked={fresh ? true : values.get(`${at}active`) === "yes"} /> On
                  </label>
                  {fresh ? null : (
                    <label className="check">
                      <input type="checkbox" name={`${at}remove`} value="yes" /> Remove this code
                    </label>
                  )}
                </div>
              );
            })}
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
