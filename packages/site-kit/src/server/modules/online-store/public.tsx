/**
 * The visitor's side of the store: a cart kept by a private cookie, checkout, and the order page
 * reached through a private address. Plain forms and links, no script.
 */
import { dateFormat } from "../../../formats";
import { z } from "zod";
import type { RenderContext } from "../../../context";
import { pick, type UiKey, ui } from "../../../i18n";
import { DirectContact, entryUrl } from "../../../parts";
import { type Coupon, emailSchema, phoneSchema, type Product, type SiteConfig, type Store, type StoreProduct } from "../../../schema";
import { canonicalChoice, choiceLabel, productSlug } from "../../../sections/catalogue";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import { messengerOf, PUBLIC, payerOf, type Route } from "../../contract";
import { postalOk, postalRule } from "../../../regions";
import { formatMoney, oneLine, today } from "../../dates";
import { type AppRequest, type AppResponse, cookieName, HttpError, redirect, setCookie } from "../../http";
import { digest, hit, newToken } from "../../security";
import { busyPage, visitorPage } from "../../views";
import { SOURCE } from "./notices";
import { holdUntil, payBefore, release } from "./paying";
import { type CouponIssue, couponIssue, couponOf, deliveryOf, discountOf, issueOf, type Issue, type Method, paise, saleOf, subtotalOf, waysOpen } from "./shop";
import {
  cancelOrder,
  cartByCookie,
  cartLines,
  type CartLine,
  choiceKey,
  choicesOf,
  couponUses,
  find,
  leftOf,
  linesOf,
  lineText,
  loadSetup,
  type OrderRow,
  openForPhone,
  placeOrder,
  refreshIfChanged,
  remember,
  setCartCoupon,
  stockMap,
  touchCart,
  onlineOpen,
  priceText,
} from "./store";

const HOUR = 3_600_000;
/** Different lines in one cart */
const MAX_LINES = 30;
const CART_COOKIE = "cart";
const FIELDS = ["name", "phone", "email", "address", "city", "pincode", "method", "consent"] as const;
type FieldName = (typeof FIELDS)[number];
type Values = Record<FieldName, string> & { whatsapp?: string; note?: string };
type Errors = Partial<Record<FieldName, boolean>>;
const MESSAGES: Record<FieldName, UiKey> = { name: "errName", phone: "errPhone", email: "errEmail", address: "shopErrAddress", city: "shopErrAddress", pincode: "shopErrPin", method: "shopErrMethod", consent: "errConsent" };

export function limits(app: AppContext) {
  return {
    perVisitor: envNumber(app.config, "SHOP_ORDERS_PER_HOUR", 1, 1000),
    total: envNumber(app.config, "SHOP_TOTAL_PER_HOUR", 1, 100_000),
    perPhone: envNumber(app.config, "SHOP_MAX_OPEN_PER_PHONE", 1, 100),
    carts: envNumber(app.config, "SHOP_CARTS_PER_HOUR", 1, 1000),
  };
}

/** The ways of writing to visitors that the business uses; none without the messages module */
export const channelsFor = async (app: AppContext) => (await messengerOf(app.modules)?.offers(app, SOURCE)) ?? { email: false, whatsapp: false };

const language = (site: SiteConfig, asked: string) => (site.locales.list.includes(asked) ? asked : site.locales.default);

function page(app: AppContext, locale: string, title: UiKey, body: (ctx: RenderContext) => React.ReactNode, status = 200, headers?: AppResponse["headers"]): AppResponse {
  return visitorPage(
    app,
    locale,
    ui(locale, title),
    (ctx) => (
      <section className="section shop">
        <div className="wrap">
          <div className="flow">
            <h1>{ctx.ui(title)}</h1>
            {body(ctx)}
          </div>
        </div>
      </section>
    ),
    status,
    headers,
  );
}

const closedPage = (app: AppContext, locale: string, text: UiKey, status = 200) =>
  page(
    app,
    locale,
    "shopCartTitle",
    (ctx) => (
      <div className="box">
        <p>{ctx.ui(text)}</p>
        <DirectContact ctx={ctx} message={ctx.ui("shopWa")} />
      </div>
    ),
    status,
  );

// ---- cart lines with their prices ----

export interface Resolved {
  product: Product;
  sale: StoreProduct;
  option: string;
  qty: number;
  /** Paise for one piece */
  price: number;
  /** Pieces left when counted */
  stock: number | null;
  issue: Issue | null;
  /** The choice as the cart holds it, which may be in another language than the shop's first */
  stored: string;
}

/** The cart lines as the shop sells them now: the price and the pieces left are never taken from the visitor. */
export async function resolve(app: AppContext, store: Store, lines: CartLine[]): Promise<{ lines: Resolved[]; dropped: number }> {
  const site = app.website.current();
  const stock = await stockMap(app);
  const kept: { line: CartLine; product: Product; sale: StoreProduct; option: string }[] = [];
  let dropped = 0;
  for (const line of lines) {
    const product = site.content.products.find((p) => p.id === line.product_id);
    const sale = saleOf(store, line.product_id);
    // A cart made in another language, or before the choices were renamed, may hold the words of that language.
    const option = product ? (choicesOf(site, product).length ? canonicalChoice(site, product, line.option) : line.option === "" ? "" : null) : null;
    if (!product || !sale || option === null) {
      dropped++;
      continue;
    }
    kept.push({ line, product, sale, option });
  }
  // Choices that share a product's count are asked from it together; a choice with a count of its own, by itself.
  const wanted = new Map<string, number>();
  const keyOf = (id: string, option: string) => {
    const { source } = leftOf(stock, id, option);
    return source === "choice" ? choiceKey(id, option) : id;
  };
  for (const k of kept) wanted.set(keyOf(k.product.id, k.option), (wanted.get(keyOf(k.product.id, k.option)) ?? 0) + k.line.qty);
  const out: Resolved[] = kept.map(({ line, product, sale, option }) => {
    const { left } = leftOf(stock, product.id, option);
    const issue = issueOf(store, sale, left, wanted.get(keyOf(product.id, option)) ?? line.qty) ?? (line.qty > store.maxQuantity ? "many" : null);
    const own = sale.choices.find((c) => c.option === option)?.price;
    return { product, sale, option, qty: line.qty, price: paise(own ?? sale.price), stock: left, issue, stored: line.option };
  });
  return { lines: out, dropped };
}

const ISSUES: Record<Issue, UiKey> = { gone: "shopGone", short: "shopNotEnough", many: "shopNotEnough" };

async function cartOf(app: AppContext, request: AppRequest): Promise<{ id: number; lines: CartLine[]; coupon: string } | null> {
  const cart = await cartByCookie(app, request.cookies[cookieName(CART_COOKIE, request.secure)] ?? "");
  return cart ? { id: cart.id, lines: await cartLines(app, cart.id), coupon: cart.coupon } : null;
}

type CouponProblem = CouponIssue | "used" | "phone";
const COUPON_MESSAGES: Record<CouponProblem, UiKey> = { unknown: "shopCouponUnknown", early: "shopCouponEarly", expired: "shopCouponExpired", minimum: "shopCouponMinimum", used: "shopCouponUsed", phone: "shopCouponPhone" };
const isProblem = (value: string | null): value is CouponProblem => value !== null && value in COUPON_MESSAGES;

interface Pricing {
  /** Paise: the goods */
  subtotal: number;
  /** Paise off the goods; 0 when there is no code or it cannot be used */
  discount: number;
  /** The code the cart holds, when it is one of the shop's */
  coupon?: Coupon;
  /** Why the code cannot be used on this cart */
  problem: CouponProblem | null;
}

/** The goods, and the discount of the code the cart holds if it can be used now. */
async function pricing(app: AppContext, setup: Store, lines: Resolved[], code: string): Promise<Pricing> {
  const subtotal = subtotalOf(lines);
  if (!code) return { subtotal, discount: 0, problem: null };
  const coupon = couponOf(setup, code);
  const issue = couponIssue(coupon, subtotal, today(app));
  if (!coupon || issue) return { subtotal, discount: 0, ...(coupon ? { coupon } : {}), problem: issue ?? "unknown" };
  if (coupon.maxUses > 0 && (await couponUses(app, coupon.code)) >= coupon.maxUses) return { subtotal, discount: 0, coupon, problem: "used" };
  return { subtotal, discount: discountOf(coupon, subtotal), coupon, problem: null };
}

// ---- the cart ----

const Money = ({ app, ctx, paise }: { app: AppContext; ctx: RenderContext; paise: number }) => <>{priceText(app, paise, ctx.locale)}</>;

async function showCart(request: AppRequest, app: AppContext, notice?: "added"): Promise<AppResponse> {
  const site = app.website.current();
  const locale = language(site, request.query.get("lang") ?? "");
  const { setup } = await loadSetup(app);
  const cart = await cartOf(app, request);
  const { lines } = await resolve(app, setup, cart?.lines ?? []);
  const price = await pricing(app, setup, lines, cart?.coupon ?? "");
  const subtotal = price.subtotal;
  const asked = request.query.get("coupon");
  const reason: CouponProblem | null = price.problem ?? (isProblem(asked) ? asked : null);
  const blocked = lines.some((l) => l.issue);
  const payerReady = onlineOpen(app);
  const ways = waysOpen(setup, payerReady);
  return page(app, locale, "shopCartTitle", (ctx) => (
    <>
      {notice === "added" ? <p role="status">{ctx.ui("shopAdded")}</p> : null}
      {!lines.length ? (
        <div className="box">
          <p>{ctx.ui("shopEmpty")}</p>
          <p>
            <a className="btn btn-solid" href={listUrl(ctx)}>
              {ctx.ui("shopContinue")}
            </a>
          </p>
        </div>
      ) : (
        <>
          <form action={ctx.pathUrl("shop/update")} method="post">
            <input type="hidden" name="lang" value={ctx.locale} />
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{ctx.ui("shopProduct")}</th>
                    <th scope="col" className="num">
                      {ctx.ui("shopPrice")}
                    </th>
                    <th scope="col">{ctx.ui("shopQuantity")}</th>
                    <th scope="col" className="num">
                      {ctx.ui("shopLineTotal")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={`${l.product.id}|${l.option}`} className="line">
                      <td>
                        <a href={entryUrl(ctx, productSlug(l.product))}>{ctx.t(l.product.name)}</a>
                        {l.option ? <span className="muted"> ({choiceLabel(ctx.site, l.product, l.option, ctx.locale)})</span> : null}
                        {l.issue ? (
                          <span className="field-error" role="alert">
                            {ctx.ui(ISSUES[l.issue])} {l.issue === "many" ? `${setup.maxQuantity}` : l.stock === null ? "" : `${l.stock}`}
                          </span>
                        ) : null}
                        <input type="hidden" name={`p${i}`} value={l.product.id} />
                        <input type="hidden" name={`o${i}`} value={l.stored} />
                      </td>
                      <td className="num">
                        <Money app={app} ctx={ctx} paise={l.price} />
                      </td>
                      <td>
                        <input type="number" name={`q${i}`} min={0} max={setup.maxQuantity} defaultValue={l.qty} aria-label={`${ctx.ui("shopQuantity")}: ${ctx.t(l.product.name)}`} />
                      </td>
                      <td className="num">
                        <Money app={app} ctx={ctx} paise={l.price * l.qty} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint">0 = {ctx.ui("shopRemove")}</p>
            <button className="btn btn-ghost" type="submit">
              {ctx.ui("shopUpdate")}
            </button>
          </form>
          <dl className="sum">
            <div>
              <dt>{ctx.ui("shopSubtotal")}</dt>
              <dd>
                <Money app={app} ctx={ctx} paise={subtotal} />
              </dd>
            </div>
            {price.discount ? (
              <div>
                <dt>
                  {ctx.ui("shopDiscount")} ({price.coupon?.code})
                </dt>
                <dd>
                  −<Money app={app} ctx={ctx} paise={price.discount} />
                </dd>
              </div>
            ) : null}
          </dl>
          {reason ? (
            <p className="field-error" role="alert">
              {ctx.ui(COUPON_MESSAGES[reason]).replace("{amount}", priceText(app, paise(price.coupon?.minOrder ?? 0), ctx.locale))}
            </p>
          ) : null}
          {setup.coupons.some((c) => c.active) || cart?.coupon ? (
            <form action={ctx.pathUrl("shop/coupon")} method="post" className="coupon">
              <input type="hidden" name="lang" value={ctx.locale} />
              {cart?.coupon ? (
                <p>
                  {ctx.ui("shopCouponCode")}: <strong>{cart.coupon}</strong>{" "}
                  <button className="btn btn-ghost" type="submit" name="remove" value="yes">
                    {ctx.ui("shopCouponRemove")}
                  </button>
                </p>
              ) : (
                <>
                  <label>
                    {ctx.ui("shopCouponCode")}
                    <input name="code" maxLength={20} autoComplete="off" />
                  </label>
                  <button className="btn btn-ghost" type="submit">
                    {ctx.ui("shopCouponApply")}
                  </button>
                </>
              )}
            </form>
          ) : null}
          {setup.deliveryCharge > 0 ? (
            <p className="muted">
              {ctx.ui("shopDelivery")}: <Money app={app} ctx={ctx} paise={paise(setup.deliveryCharge)} />
              {setup.freeAbove > 0 ? ` (${ctx.ui("shopFree")}: ≥ ${priceText(app, paise(setup.freeAbove), ctx.locale)})` : ""}
            </p>
          ) : null}
          {ways.length ? (
            blocked ? null : (
              <form action={ctx.pathUrl("shop/checkout")} method="get">
                <input type="hidden" name="lang" value={ctx.locale} />
                <button className="btn btn-solid" type="submit">
                  {ctx.ui("shopProceed")}
                </button>
              </form>
            )
          ) : (
            <p>{ctx.ui("shopNone")}</p>
          )}
          <p>
            <a href={listUrl(ctx)}>{ctx.ui("shopContinue")}</a>
          </p>
        </>
      )}
    </>
  ));
}

function listUrl(ctx: RenderContext): string {
  const found = ctx.site.pages.find((p) => p.sections.some((s) => s.type === "catalogue" && s.variant === "list"));
  return ctx.pageUrl(found?.id ?? "home");
}

/** One new cart per visitor; the cookie holds a secret and the database a fingerprint of it. */
async function newCart(app: AppContext, request: AppRequest): Promise<{ id: number; cookie: string } | null> {
  const allowed = await hit(app.db, `shop-cart:${digest(request.ip)}`, limits(app).carts, HOUR, app.now());
  if (!allowed.allowed) return null;
  const token = newToken();
  const made = await app.db.run("INSERT INTO store_carts (created_at, updated_at, digest) VALUES (?, ?, ?)", app.now(), app.now(), digest(token));
  return { id: made.lastId, cookie: setCookie(CART_COOKIE, token, request.secure, 30 * 24 * 3600) };
}

async function add(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const site = app.website.current();
  const locale = language(site, request.form.get("lang") ?? "");
  const { setup } = await loadSetup(app);
  const id = (request.form.get("product") ?? "").slice(0, 100);
  const product = site.content.products.find((p) => p.id === id);
  const sale = saleOf(setup, id);
  if (!product || !sale) return closedPage(app, locale, "shopNone", 404);
  const quantity = Math.trunc(Number(request.form.get("quantity")));
  if (!(quantity >= 1 && quantity <= setup.maxQuantity)) throw new HttpError(400, "Choose how many");
  const posted = (request.form.get("option") ?? "").slice(0, 100);
  // A choice is kept as the first language names it, so that it has one price and one count in every language.
  const option = choicesOf(site, product).length ? canonicalChoice(site, product, posted) : posted === "" ? "" : null;
  if (option === null) throw new HttpError(400, "Choose one of the listed choices");

  let cart = await cartOf(app, request);
  let cookie: string | undefined;
  if (!cart) {
    const fresh = await newCart(app, request);
    if (!fresh) return busyPage(app, locale, 3600);
    cart = { id: fresh.id, lines: [], coupon: "" };
    cookie = fresh.cookie;
  }
  const known = cart.lines.some((l) => l.product_id === id && l.option === option);
  if (!known && cart.lines.length >= MAX_LINES) throw new HttpError(400, "The cart is full");
  await app.db.run(
    "INSERT INTO store_cart_lines (cart_id, product_id, option, qty) VALUES (?, ?, ?, ?) ON CONFLICT (cart_id, product_id, option) DO UPDATE SET qty = MIN(store_cart_lines.qty + excluded.qty, ?)",
    cart.id,
    id,
    option,
    quantity,
    setup.maxQuantity,
  );
  await touchCart(app, cart.id);
  return redirect(`/shop/cart?added=1&lang=${locale}`, cookie ? [cookie] : []);
}

/** Hold a code in the cart (or let it go). Whether it can be used is judged each time the cart is shown and when the order is placed. */
async function applyCoupon(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const site = app.website.current();
  const locale = language(site, request.form.get("lang") ?? "");
  const tries = await hit(app.db, `shop-coupon:${digest(request.ip)}`, 30, HOUR, app.now());
  if (!tries.allowed) return busyPage(app, locale, tries.retryAfter);
  const cart = await cartOf(app, request);
  if (!cart) return redirect(`/shop/cart?lang=${locale}`);
  if (request.form.get("remove") === "yes") {
    await setCartCoupon(app, cart.id, "");
    return redirect(`/shop/cart?lang=${locale}`);
  }
  const { setup } = await loadSetup(app);
  const coupon = couponOf(setup, (request.form.get("code") ?? "").slice(0, 40));
  // A code that is switched off looks like one that does not exist.
  if (!coupon) return redirect(`/shop/cart?lang=${locale}&coupon=unknown`);
  await setCartCoupon(app, cart.id, coupon.code);
  return redirect(`/shop/cart?lang=${locale}`);
}

async function update(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const site = app.website.current();
  const locale = language(site, request.form.get("lang") ?? "");
  const { setup } = await loadSetup(app);
  const cart = await cartOf(app, request);
  if (cart) {
    for (let i = 0; i < MAX_LINES; i++) {
      const id = request.form.get(`p${i}`);
      if (id === null) break;
      const qty = Math.trunc(Number(request.form.get(`q${i}`)));
      const option = request.form.get(`o${i}`) ?? "";
      if (!(qty >= 0)) continue;
      if (qty === 0) await app.db.run("DELETE FROM store_cart_lines WHERE cart_id = ? AND product_id = ? AND option = ?", cart.id, id, option);
      else await app.db.run("UPDATE store_cart_lines SET qty = ? WHERE cart_id = ? AND product_id = ? AND option = ?", Math.min(qty, setup.maxQuantity), cart.id, id, option);
    }
    await touchCart(app, cart.id);
  }
  return redirect(`/shop/cart?lang=${locale}`);
}

// ---- checkout ----

const visitorSchema = z.object({
  name: oneLine(100).pipe(z.string().min(1)),
  phone: z.string().trim().min(1).pipe(phoneSchema),
  email: z.string().trim().max(254).pipe(emailSchema),
  address: z.string().trim().max(300),
  city: oneLine(60),
  pincode: z.string().trim(),
  note: oneLine(200),
  method: z.enum(["online", "cod", "pickup"]),
  consent: z.literal("yes"),
});

interface Problem {
  values?: Values;
  errors?: Errors;
  status?: number;
}

async function showCheckout(request: AppRequest, app: AppContext, problem: Problem = {}): Promise<AppResponse> {
  const site = app.website.current();
  const locale = language(site, request.query.get("lang") ?? request.form.get("lang") ?? "");
  const { setup } = await loadSetup(app);
  const cart = await cartOf(app, request);
  const { lines } = await resolve(app, setup, cart?.lines ?? []);
  const payerReady = onlineOpen(app);
  const ways = waysOpen(setup, payerReady);
  if (!lines.length || lines.some((l) => l.issue) || !ways.length) return redirect(`/shop/cart?lang=${locale}`);
  const price = await pricing(app, setup, lines, cart?.coupon ?? "");
  if (price.problem) return redirect(`/shop/cart?lang=${locale}&coupon=${price.problem}`);
  const subtotal = price.subtotal;
  const channels = await channelsFor(app);
  const { values, errors } = problem;
  const chosen = (values?.method as Method | undefined) ?? ways[0];
  return page(
    app,
    locale,
    "shopCheckoutTitle",
    (ctx) => {
      const postal = postalRule(app.website.current().business.country);
      const field = (name: "name" | "phone" | "email" | "city" | "pincode", label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
        <label>
          {ctx.ui(label)}
          <input name={name} defaultValue={values?.[name]} aria-invalid={errors?.[name] ? true : undefined} {...props} />
          {errors?.[name] ? (
            <span className="field-error" role="alert">
              {ctx.ui(name === "pincode" && postal.label === "postal" ? "shopErrPostal" : MESSAGES[name])}
            </span>
          ) : null}
        </label>
      );
      const ways_ = ways.map((m) => ({ m, label: ({ online: "shopOnline", cod: "shopCod", pickup: "shopPickup" } as const)[m] }));
      // Delivery is free from an amount of the goods that are paid for, after the discount.
      const delivery = (m: Method) => deliveryOf(setup, subtotal - price.discount, m);
      return (
        <>
          <div className="box">
            <ul>
              {lines.map((l) => (
                <li key={`${l.product.id}|${l.option}`}>
                  {ctx.t(l.product.name)}
                  {l.option ? ` (${choiceLabel(ctx.site, l.product, l.option, ctx.locale)})` : ""} × {l.qty} — <Money app={app} ctx={ctx} paise={l.price * l.qty} />
                </li>
              ))}
            </ul>
            {price.discount ? (
              <p>
                {ctx.ui("shopDiscount")} ({price.coupon?.code}): −<Money app={app} ctx={ctx} paise={price.discount} />
              </p>
            ) : null}
            <p>
              <a href={`${ctx.pathUrl("shop/cart")}?lang=${ctx.locale}`}>{ctx.ui("shopCart")}</a>
            </p>
          </div>
          <form action={ctx.pathUrl("shop/checkout")} method="post">
            <input type="hidden" name="lang" value={ctx.locale} />
            {field("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
            <div className="two">
              {field("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
              {field("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
            </div>
            <label>
              {ctx.ui("shopAddress")}
              <textarea name="address" rows={3} maxLength={300} defaultValue={values?.address} aria-invalid={errors?.address ? true : undefined} />
              {errors?.address ? (
                <span className="field-error" role="alert">
                  {ctx.ui("shopErrAddress")}
                </span>
              ) : null}
            </label>
            <div className="two">
              {field("city", "shopCity", { maxLength: 60, autoComplete: "address-level2" })}
              {field("pincode", postal.label === "pin" ? "shopPincode" : "shopPostal", { maxLength: postal.maxLength, inputMode: postal.label === "pin" ? "numeric" : "text", autoComplete: "postal-code" })}
            </div>
            <fieldset>
              <legend>{ctx.ui("shopMethod")}</legend>
              <div className="ways">
                {ways_.map(({ m, label }) => (
                  <label key={m}>
                    <input type="radio" name="method" value={m} required defaultChecked={m === chosen} />
                    <span>
                      {ctx.ui(label)} — <Money app={app} ctx={ctx} paise={subtotal - price.discount + delivery(m)} />
                      {m !== "pickup" && delivery(m) ? ` (${ctx.ui("shopDelivery")}: ${priceText(app, delivery(m), ctx.locale)})` : ""}
                    </span>
                  </label>
                ))}
              </div>
              {errors?.method ? (
                <span className="field-error" role="alert">
                  {ctx.ui("shopErrMethod")}
                </span>
              ) : null}
            </fieldset>
            <label>
              {ctx.ui("shopNote")}
              <textarea name="note" rows={2} maxLength={200} defaultValue={values?.note} />
            </label>
            {pick(setup.deliveryTime, ctx.locale, ctx.site.locales.default) ? (
              <p>
                <strong>{ctx.ui("shopDeliveryTime")}:</strong> {ctx.t(setup.deliveryTime)}
              </p>
            ) : null}
            {pick(setup.policy, ctx.locale, ctx.site.locales.default) ? (
              <div>
                <p>
                  <strong>{ctx.ui("shopPolicy")}</strong>
                </p>
                <p className="policy">{ctx.t(setup.policy)}</p>
              </div>
            ) : null}
            <p className="muted">{ctx.ui("shopUpdates")}</p>
            {channels.whatsapp ? (
              <label className="consent">
                <input type="checkbox" name="whatsapp" value="yes" defaultChecked={values?.whatsapp === "yes"} />
                <span>{ctx.ui("shopWaUpdates")}</span>
              </label>
            ) : null}
            {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
            <div className="sr-only" aria-hidden="true">
              <input name="company_url" tabIndex={-1} autoComplete="off" />
            </div>
            <label className="consent">
              <input type="checkbox" name="consent" value="yes" required defaultChecked={values?.consent === "yes"} aria-invalid={errors?.consent ? true : undefined} />
              <span>{ctx.ui("apptConsent")}</span>
            </label>
            {errors?.consent ? (
              <span className="field-error" role="alert">
                {ctx.ui("errConsent")}
              </span>
            ) : null}
            <button className="btn btn-solid" type="submit">
              {ctx.ui("shopPlace")}
            </button>
          </form>
        </>
      );
    },
    problem.status ?? 200,
  );
}

const describe = (name: string, id: number) => `${name} — order ${id}`;

async function checkout(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const site = app.website.current();
  const locale = language(site, request.form.get("lang") ?? "");
  const rules = limits(app);
  const now = app.now();
  const visitor = digest(request.ip);
  const attempts = await hit(app.db, `shop-try:${visitor}`, rules.perVisitor * 6, HOUR, now);
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);
  // People do not see this field; only automatic form fillers complete it.
  if (request.form.get("company_url")) return redirect(`/shop/cart?lang=${locale}`);

  const read = (name: string, max: number) => (request.form.get(name) ?? "").slice(0, max);
  const { setup } = await loadSetup(app);
  const payer = payerOf(app.modules);
  const ways = waysOpen(setup, onlineOpen(app));
  const values: Values = { name: read("name", 200), phone: read("phone", 40), email: read("email", 300), address: read("address", 400).replace(/\r\n/g, "\n"), city: read("city", 100), pincode: read("pincode", 12), method: read("method", 10), consent: read("consent", 5), whatsapp: read("whatsapp", 5), note: read("note", 300) };
  const parsed = visitorSchema.safeParse(values);
  const errors: Errors = {};
  if (!parsed.success) for (const issue of parsed.error.issues) if ((FIELDS as readonly string[]).includes(String(issue.path[0]))) errors[issue.path[0] as FieldName] = true;
  const method = parsed.success ? parsed.data.method : undefined;
  if (method && !ways.includes(method)) errors.method = true;
  // Delivery needs an address; collecting does not.
  if (method && method !== "pickup") {
    if (values.address.trim().length < 5 || !noControlsOk(values.address)) errors.address = true;
    if (!values.city.trim()) errors.city = true;
    if (!postalOk(app.website.current().business.country, values.pincode)) errors.pincode = true;
  }
  if (!parsed.success || Object.keys(errors).length) return showCheckout(request, app, { values, errors, status: 400 });
  const data = parsed.data;

  const cart = await cartOf(app, request);
  const { lines } = await resolve(app, setup, cart?.lines ?? []);
  if (!cart || !lines.length || lines.some((l) => l.issue)) return redirect(`/shop/cart?lang=${locale}`);
  const price = await pricing(app, setup, lines, cart.coupon);
  if (price.problem) return redirect(`/shop/cart?lang=${locale}&coupon=${price.problem}`);
  if ((await openForPhone(app, data.phone)) >= rules.perPhone) return closedPage(app, locale, "shopMany", 429);
  for (const [bucket, limit] of [[`shop:${visitor}`, rules.perVisitor], ["shop-all", rules.total]] as const) {
    const result = await hit(app.db, bucket, limit, HOUR, now);
    if (!result.allowed) return busyPage(app, locale, result.retryAfter);
  }

  const key = newToken();
  const subtotal = price.subtotal;
  const discount = price.discount;
  const delivery = deliveryOf(setup, subtotal - discount, data.method);
  const pickup = data.method === "pickup";
  const until = data.method === "online" ? holdUntil(now, setup.holdMinutes) : undefined;
  const whatsapp = values.whatsapp === "yes" && (await channelsFor(app)).whatsapp;
  const placed = await placeOrder(app, {
    name: data.name,
    phone: data.phone,
    email: data.email,
    address: pickup ? "" : data.address,
    city: pickup ? "" : data.city,
    pincode: pickup ? "" : data.pincode.trim(),
    note: data.note,
    method: data.method,
    key,
    locale,
    whatsapp,
    subtotal,
    delivery,
    discount,
    ...(price.coupon ? { coupon: { code: price.coupon.code, maxUses: price.coupon.maxUses, oncePerPhone: price.coupon.oncePerPhone } } : {}),
    ...(until !== undefined ? { holdUntil: until } : {}),
    lines: lines.map((l) => ({ product_id: l.product.id, name: pick(l.product.name, site.locales.default, site.locales.default), code: l.product.code, option: l.option, qty: l.qty, price: l.price })),
  });
  if ("short" in placed) {
    // The pieces went to somebody else meanwhile: the cart page says which product.
    return redirect(`/shop/cart?lang=${locale}`);
  }
  // The code's last uses went to somebody else, or this phone number used it already: nothing was ordered.
  if ("coupon" in placed) return redirect(`/shop/cart?lang=${locale}&coupon=${placed.coupon}`);
  await remember(app, placed.id, "visitor", data.method === "online" ? "ordered on the website; pieces kept while the payment is made" : "ordered on the website");
  await app.db.run("DELETE FROM store_cart_lines WHERE cart_id = ?", cart.id);
  await setCartCoupon(app, cart.id, "");
  await refreshIfChanged(app);

  if (data.method === "online" && payer && until !== undefined) {
    try {
      await payer.request(app, SOURCE, placed.id, { amount: subtotal - discount + delivery, description: describe(site.business.name, placed.id), customer: { name: data.name, phone: data.phone }, expiresAt: until });
    } catch (error) {
      app.log(`${new Date().toISOString()} store: the payment could not be started: ${(error as Error).message}`);
      const row = await find(app, placed.id);
      if (row) await release(app, row, "void", "the payment could not be started; the pieces were released");
      // The cart was cleared; put the lines back so that the visitor can try again.
      for (const l of lines) await app.db.run("INSERT OR IGNORE INTO store_cart_lines (cart_id, product_id, option, qty) VALUES (?, ?, ?, ?)", cart.id, l.product.id, l.option, l.qty);
      await setCartCoupon(app, cart.id, price.coupon?.code ?? "");
      return closedPage(app, locale, "shopPayFailed", 502);
    }
    await messengerOf(app.modules)?.announce(app, SOURCE, "payment-due", placed.id);
    return redirect(`/shop/order?key=${key}&new=1&lang=${locale}`);
  }
  const messenger = messengerOf(app.modules);
  await messenger?.announce(app, SOURCE, "received", placed.id);
  await messenger?.announce(app, SOURCE, "new", placed.id);
  return redirect(`/shop/order?key=${key}&new=1&lang=${locale}`);
}

const noControlsOk = (text: string) => !Array.from(text, (c) => c.charCodeAt(0)).some((c) => c < 32 && c !== 10 && c !== 9);

// ---- one order ----

/** Only the holder of the private address reaches an order; the database keeps a fingerprint of it. */
async function mineOf(app: AppContext, key: string): Promise<OrderRow> {
  const mark = digest(key);
  const row = key.length > 20 && key.length < 100 ? await app.db.get<OrderRow>("SELECT * FROM store_orders WHERE key_digest = ? OR id = (SELECT order_id FROM store_links WHERE digest = ?)", mark, mark) : undefined;
  if (!row) throw new HttpError(404, "That order was not found. Check the address, or contact the business.");
  return row;
}

/** Cancelling is possible while nothing was packed (or while it is only kept for a payment), and an order paid online is a matter for the business. */
const mayCancel = (row: OrderRow) => (row.status === "awaiting" && row.pay === "due") || (row.status === "new" && row.pay === "");

const TITLES: Record<OrderRow["status"], UiKey> = { awaiting: "shopTitleDue", new: "shopTitleNew", packed: "shopTitlePacked", shipped: "shopTitleShipped", delivered: "shopTitleDelivered", cancelled: "shopTitleCancelled" };

async function mine(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const key = request.query.get("key") ?? "";
  let row = await mineOf(app, key);
  const payer = payerOf(app.modules);
  // The payment service is asked directly; the visitor's own word that they paid is not used.
  if (row.pay === "due" && payer && (await hit(app.db, `shop-pay-check:${row.id}`, 20, HOUR, app.now())).allowed) {
    await payer.refresh(app, SOURCE, row.id);
    row = await mineOf(app, key);
  }
  const payment = row.pay === "due" ? await payer?.status(app, SOURCE, row.id) : null;
  const site = app.website.current();
  const locale = language(site, request.query.get("lang") ?? row.locale);
  const { setup } = await loadSetup(app);
  const lines = await linesOf(app, row.id);
  const title: UiKey = row.status === "packed" && row.method === "pickup" ? "shopTitleReady" : TITLES[row.status];
  const open = row.status !== "cancelled" && row.status !== "delivered";
  return page(app, locale, title, (ctx) => (
    <>
      <div className="box">
        <dl>
          <div>
            <dt>{ctx.ui("shopOrderNo")}</dt>
            <dd>{row.id}</dd>
          </div>
          <div>
            <dt>{ctx.ui("yourName")}</dt>
            <dd>{row.name}</dd>
          </div>
          {row.method !== "pickup" && row.address ? (
            <div>
              <dt>{ctx.ui("shopAddress")}</dt>
              <dd className="policy">{[row.address, row.city, row.pincode].filter(Boolean).join("\n")}</dd>
            </div>
          ) : null}
          <div>
            <dt>{ctx.ui("shopMethod")}</dt>
            <dd>{row.pay === "paid" ? ctx.ui("shopPaidOnline") : row.method === "cod" ? ctx.ui("shopPayAtDoor") : row.method === "pickup" ? ctx.ui("shopPayAtShop") : ctx.ui("shopOnline")}</dd>
          </div>
          {row.courier || row.tracking ? (
            <div>
              <dt>{ctx.ui("shopCourier")}</dt>
              <dd>{[row.courier, row.tracking && `${ctx.ui("shopTracking")}: ${row.tracking}`].filter(Boolean).join(", ")}</dd>
            </div>
          ) : null}
        </dl>
      </div>
      <div className="scroll">
        <table>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td>
                  {lineText(site, l, ctx.locale)} × {l.qty}
                </td>
                <td className="num">
                  <Money app={app} ctx={ctx} paise={l.price * l.qty} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="sum">
        <div>
          <dt>{ctx.ui("shopSubtotal")}</dt>
          <dd>
            <Money app={app} ctx={ctx} paise={row.subtotal} />
          </dd>
        </div>
        {row.discount ? (
          <div>
            <dt>
              {ctx.ui("shopDiscount")} ({row.coupon})
            </dt>
            <dd>
              −<Money app={app} ctx={ctx} paise={row.discount} />
            </dd>
          </div>
        ) : null}
        <div>
          <dt>{ctx.ui("shopDelivery")}</dt>
          <dd>{row.delivery ? <Money app={app} ctx={ctx} paise={row.delivery} /> : ctx.ui("shopFree")}</dd>
        </div>
        <div className="grand">
          <dt>{ctx.ui("shopTotal")}</dt>
          <dd>
            <Money app={app} ctx={ctx} paise={row.total} />
          </dd>
        </div>
      </dl>
      {row.pay === "due" && row.status === "awaiting" && payment?.state === "created" ? (
        <div className="box">
          <p>
            <strong>
              {ctx.ui("shopTotal")}: {formatMoney(payment.amount, payment.currency, ctx.locale, app.website.current().business.country)}
            </strong>
            <br />
            {ctx.ui("bookPayBefore")} {dateFormat(`${ctx.locale}-IN`, { timeStyle: "short", timeZone: app.config.env.DISPLAY_TIME_ZONE ?? "Asia/Kolkata" }).format(payBefore(row))}
          </p>
          <p>
            <a className="btn btn-solid" href={payment.url} rel="noopener noreferrer">
              {ctx.ui("bookPayNow")}
            </a>
          </p>
          <p>{ctx.ui("bookPayWait")}</p>
        </div>
      ) : null}
      {row.pay === "expired" ? <p>{ctx.ui("bookPayLate")}</p> : null}
      {pick(setup.deliveryTime, ctx.locale, ctx.site.locales.default) && open ? (
        <p>
          <strong>{ctx.ui("shopDeliveryTime")}:</strong> {ctx.t(setup.deliveryTime)}
        </p>
      ) : null}
      {pick(setup.policy, ctx.locale, ctx.site.locales.default) ? (
        <div>
          <p>
            <strong>{ctx.ui("shopPolicy")}</strong>
          </p>
          <p className="policy">{ctx.t(setup.policy)}</p>
        </div>
      ) : null}
      {open ? <p>{ctx.ui("shopKeep")}</p> : null}
      {mayCancel(row) ? (
        <form action={ctx.pathUrl("shop/cancel")} method="post">
          <input type="hidden" name="key" value={key} />
          <input type="hidden" name="lang" value={ctx.locale} />
          <label className="consent">
            <input type="checkbox" name="confirm" value="yes" required />
            <span>{ctx.ui("bookCancelSure")}</span>
          </label>
          <button className="btn btn-ghost" type="submit">
            {ctx.ui("shopCancel")}
          </button>
        </form>
      ) : open ? (
        <>
          <p>{ctx.ui("shopCancelLate")}</p>
          <DirectContact ctx={ctx} message={ctx.ui("shopWa")} />
        </>
      ) : null}
      <p>
        <a href={ctx.pathUrl(ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`) || "/"}>{ctx.ui("backHome")}</a>
      </p>
    </>
  ));
}

async function cancel(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const visitor = digest(request.ip);
  const attempts = await hit(app.db, `shop-try:${visitor}`, limits(app).perVisitor * 6, HOUR, app.now());
  const locale = language(app.website.current(), request.form.get("lang") ?? "");
  if (!attempts.allowed) return busyPage(app, locale, attempts.retryAfter);
  const key = request.form.get("key") ?? "";
  const row = await mineOf(app, key);
  if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to cancel");
  const cannot = new HttpError(409, "This order can no longer be cancelled here. Please contact the business.");
  if (!mayCancel(row)) throw cannot;
  if (row.pay === "due") {
    // Only kept for a payment: nobody was told about it, so nobody is told it ended.
    if (!(await release(app, row, "void", "cancelled by the visitor before paying"))) throw cannot;
    await payerOf(app.modules)?.cancel(app, SOURCE, row.id);
    return redirect(`/shop/order?key=${encodeURIComponent(key)}&lang=${locale}`);
  }
  if (!(await cancelOrder(app, row))) throw cannot;
  await remember(app, row.id, "visitor", "cancelled by the visitor");
  await refreshIfChanged(app);
  await messengerOf(app.modules)?.announce(app, SOURCE, "visitor-cancelled", row.id);
  return redirect(`/shop/order?key=${encodeURIComponent(key)}&lang=${locale}`);
}

export const publicRoutes: Route[] = [
  { method: "GET", path: "/shop/cart", access: PUBLIC, csrf: "none", description: "The visitor's cart", handler: (request, app) => showCart(request, app, request.query.has("added") ? "added" : undefined) },
  { method: "POST", path: "/shop/add", access: PUBLIC, csrf: "origin", again: true, description: "Put a product in the cart", handler: add },
  { method: "POST", path: "/shop/coupon", access: PUBLIC, csrf: "origin", again: true, description: "Hold a discount code in the cart, or remove it", handler: applyCoupon },
  { method: "POST", path: "/shop/update", access: PUBLIC, csrf: "origin", again: true, description: "Change the numbers in the cart", handler: update },
  { method: "GET", path: "/shop/checkout", access: PUBLIC, csrf: "none", description: "Address, how to receive and pay", handler: (request, app) => showCheckout(request, app) },
  { method: "POST", path: "/shop/checkout", access: PUBLIC, csrf: "origin", description: "Place the order", handler: checkout },
  { method: "GET", path: "/shop/order", access: PUBLIC, csrf: "none", description: "One order, through its private address", handler: mine },
  { method: "POST", path: "/shop/cancel", access: PUBLIC, csrf: "origin", description: "Cancel an order through its private address", handler: cancel },
];
