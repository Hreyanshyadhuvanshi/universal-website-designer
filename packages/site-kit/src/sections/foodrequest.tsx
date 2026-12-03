/**
 * Table request and order request. A dynamic website receives the request itself; every
 * other website offers WhatsApp and a call. It is always a request, never a confirmed
 * booking or order, and nothing is paid here.
 */
import type { RenderContext, SectionDef } from "../context";
import type { UiKey } from "../i18n";
import { DirectContact, Head, requestCss, sectionClass } from "../parts";
import type { SiteConfig } from "../schema";

const css = requestCss(".foodrequest");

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
              <p>{ctx.ui(kind === "table" ? "foodTableNote" : "foodOrderNote")}</p>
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
            <div className="box">{storesRequests(ctx) ? <RequestForm ctx={ctx} kind={kind} /> : <DirectContact ctx={ctx} message={ctx.ui(kind === "table" ? "foodWaTable" : "foodWaOrder")} />}</div>
          </div>
        </div>
      </section>
    );
  },
};
