/**
 * Table request and order request. A dynamic website receives the request itself; every
 * other website offers WhatsApp and a call. It is always a request, never a confirmed
 * booking or order, and nothing is paid here.
 */
import type { RenderContext, SectionDef } from "../context";
import type { UiKey } from "../i18n";
import { DirectContact, Head, requestCss, sectionClass } from "../parts";
import type { SiteConfig } from "../schema";

const css = `
${requestCss(".foodrequest")}
.foodrequest .tablelink{display:grid;gap:1rem;justify-items:start}
.foodrequest .tablelink p{margin:0}
${requestCss(".tablebox")}
.tablebox h1{font-size:clamp(1.9rem,4vw,2.75rem);margin:0 0 1.25rem}
.tablebox .flow{display:grid;gap:1.5rem;max-width:44rem}
.tablebox .daylist{display:flex;flex-wrap:wrap;gap:.5rem;list-style:none;margin:0;padding:0}
.tablebox .daylist a{display:flex;align-items:center;min-height:2.75rem;padding:.35rem 1rem;border:1px solid var(--muted);border-radius:var(--radius-button);color:var(--text);font-weight:600;text-decoration:none}
.tablebox .daylist a[aria-current]{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.tablebox fieldset{border:0;margin:0;padding:0;min-width:0}
.tablebox legend{padding:0;margin-bottom:.6rem;font-weight:700}
.tablebox .classes{display:grid;gap:.6rem}
.tablebox .classes.times{grid-template-columns:repeat(auto-fill,minmax(6.5rem,1fr))}
.tablebox .classes label{position:relative;display:block;font-weight:400}
.tablebox .classes input{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;opacity:0;cursor:pointer}
.tablebox .classes .card{display:grid;gap:.15rem;padding:.8rem 1rem;border:1px solid var(--muted);border-radius:var(--radius);background:var(--bg);text-align:center}
.tablebox .classes input:checked+.card{border-color:var(--primary);box-shadow:0 0 0 2px var(--primary)}
.tablebox .classes input:focus-visible+.card{outline:3px solid var(--link);outline-offset:3px}
.tablebox .card .time{font-weight:700;color:var(--link);font-size:.95rem}
.tablebox dl{display:grid;gap:.8rem;margin:0}
.tablebox dt{font-size:.8rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.tablebox dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.tablebox .policy{white-space:pre-line}
`;

export const REQUEST_KINDS = ["table", "order"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export const HANDOVERS = ["", "pickup", "delivery"] as const;
export const HANDOVER_LABELS = { "": "foodHandoverAny", pickup: "foodPickup", delivery: "foodDelivery" } as const;
export const MAX_GUESTS = 50;

export interface RequestValues {
  name: string;
  phone: string;
  email: string;
  date: string;
  time: string;
  guests: string;
  quantity: string;
  details: string;
  handover: string;
  consent: string;
}
export type RequestErrors = Partial<Record<keyof RequestValues, boolean>>;

const MESSAGES: Record<keyof RequestValues, UiKey> = {
  name: "errName",
  phone: "errPhone",
  email: "errEmail",
  date: "errDate",
  time: "errTime",
  guests: "errGuests",
  quantity: "errShorter",
  details: "errShorter",
  handover: "errChoice",
  consent: "errConsent",
};

/** The kinds of request this website offers, decided by the sections on its pages. */
export const offeredKinds = (site: SiteConfig): RequestKind[] => REQUEST_KINDS.filter((kind) => site.pages.some((p) => p.sections.some((s) => s.type === "foodrequest" && s.variant === kind)));

export const storesRequests = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("food-requests");

/** True when tables are booked on the table-booking pages (the table-bookings module) instead of being asked for. */
export const booksTables = (ctx: RenderContext) => !!ctx.site.server?.modules.includes("table-bookings") && (ctx.site.tables?.tables.length ?? 0) > 0;

export function RequestForm({ ctx, kind, values, errors, dates }: { ctx: RenderContext; kind: RequestKind; values?: RequestValues; errors?: RequestErrors; dates?: { min: string; max: string } }) {
  const table = kind === "table";
  const invalid = (key: keyof RequestValues) => (errors?.[key] ? true : undefined);
  const problem = (key: keyof RequestValues) =>
    errors?.[key] ? (
      <span className="field-error" role="alert">
        {ctx.ui(key === "details" && !table ? "errOrder" : MESSAGES[key])}
      </span>
    ) : null;
  const input = (key: keyof RequestValues, label: UiKey, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>
      {ctx.ui(label)}
      <input name={key} defaultValue={values?.[key]} aria-invalid={invalid(key)} {...props} />
      {problem(key)}
    </label>
  );
  const details = (label: UiKey, required: boolean, maxLength: number) => (
    <label>
      {ctx.ui(label)}
      <textarea name="details" rows={required ? 4 : 2} required={required} maxLength={maxLength} defaultValue={values?.details} aria-invalid={invalid("details")} />
      {problem("details")}
    </label>
  );
  return (
    <form action={ctx.pathUrl("food-request")} method="post">
      {input("name", "yourName", { required: true, maxLength: 100, autoComplete: "name" })}
      <div className="two">
        {input("phone", "yourPhone", { type: "tel", required: true, maxLength: 20, autoComplete: "tel" })}
        {input("email", "yourEmail", { type: "email", maxLength: 254, autoComplete: "email" })}
      </div>
      <div className="two">
        {input("date", table ? "apptDate" : "foodDateNeeded", { type: "date", required: true, min: dates?.min, max: dates?.max })}
        {input("time", table ? "foodTime" : "foodTimeOptional", { type: "time", required: table })}
      </div>
      {table ? (
        <>
          {input("guests", "foodGuests", { type: "number", required: true, min: 1, max: MAX_GUESTS, inputMode: "numeric" })}
          {details("foodNote", false, 500)}
        </>
      ) : (
        <>
          {details("foodDetails", true, 1000)}
          <div className="two">
            {input("quantity", "foodQuantity", { maxLength: 100 })}
            <label>
              {ctx.ui("foodHandover")}
              <select name="handover" defaultValue={values?.handover ?? ""} aria-invalid={invalid("handover")}>
                {HANDOVERS.map((h) => (
                  <option key={h} value={h}>
                    {ctx.ui(HANDOVER_LABELS[h])}
                  </option>
                ))}
              </select>
              {problem("handover")}
            </label>
          </div>
        </>
      )}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="locale" value={ctx.locale} />
      {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
      <div className="sr-only" aria-hidden="true">
        <input name="company_url" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="consent">
        <input type="checkbox" name="consent" value="yes" required defaultChecked={values?.consent === "yes"} aria-invalid={invalid("consent")} />
        <span>{ctx.ui("apptConsent")}</span>
      </label>
      {problem("consent")}
      <button className="btn btn-solid" type="submit">
        {ctx.ui(table ? "foodSendTable" : "foodSendOrder")}
      </button>
    </form>
  );
}

export const section: SectionDef = {
  type: "foodrequest",
  version: "1.0.0",
  description: "Table request or order request: a stored form on dynamic websites, otherwise WhatsApp and call buttons.",
  variants: REQUEST_KINDS,
  css,
  render(ctx, s) {
    const kind: RequestKind = s.variant === "order" ? "order" : "table";
    // A page with both forms shows the opening hours once.
    const repeated = kind === "order" && ctx.page?.sections.some((x) => x.type === "foodrequest" && x.variant === "table");
    const hours = repeated ? [] : ctx.site.business.hours;
    return (
      <section className={sectionClass("foodrequest", s)}>
        <div className="wrap">
          <Head ctx={ctx} section={s} />
          <div className="cols">
            <div className="notes">
              {/* The note says "this is a request"; tables are booked on their own pages, which say what applies. */}
              {kind === "table" && booksTables(ctx) ? null : <p>{ctx.ui(kind === "table" ? "foodTableNote" : "foodOrderNote")}</p>}
              {hours.length ? (
                <div>
                  <p className="eyebrow">{ctx.ui("hours")}</p>
                  {hours.map((h) => (
                    <p key={ctx.t(h.days)}>
                      {ctx.t(h.days)}: {ctx.t(h.time)}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="box">
              {kind === "table" && booksTables(ctx) ? (
                /* Leads to the table booking pages; a button of a form, because the server answers that address, not a file. */
                <form className="tablelink" action={ctx.pathUrl("tables")} method="get">
                  <p>{ctx.ui("tablesIntro")}</p>
                  <input type="hidden" name="lang" value={ctx.locale} />
                  <button className="btn btn-solid" type="submit">
                    {ctx.ui("tablesBook")}
                  </button>
                </form>
              ) : storesRequests(ctx) ? (
                <RequestForm ctx={ctx} kind={kind} />
              ) : (
                <DirectContact ctx={ctx} message={ctx.ui(kind === "table" ? "foodWaTable" : "foodWaOrder")} />
              )}
            </div>
          </div>
        </div>
      </section>
    );
  },
};
