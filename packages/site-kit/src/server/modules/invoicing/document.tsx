/**
 * The invoice as the customer reads it, in the language chosen for it. Everything inside carries
 * class "words" (exactly), so that the staff-screen translation leaves the invoice's own language alone.
 */
import { ui } from "../../../i18n";
import type { Business } from "../../../schema";
import { formatDay, formatMoney } from "../../dates";
import { type Line, lineAmount, lineTax, plain } from "./calc";
import type { Invoice } from "./index";
import { numberOf } from "./index";

export interface Seller {
  name: string;
  address: string;
  phone: string;
  email: string;
  taxLabel: string;
  taxNumber: string;
  paymentNote: string;
  footerNote: string;
}

/** With `quotation` the same page reads as a quotation: its own title and number, "valid until" instead of the due date, and no way to pay. */
export function Document({ invoice, lines, seller, business, quotation = false }: { invoice: Invoice; lines: Line[]; seller: Seller; business: Business; quotation?: boolean }) {
  const t = (key: Parameters<typeof ui>[1]) => ui(invoice.locale, key);
  const money = (amount: number) => formatMoney(amount, invoice.currency, invoice.locale, business.country);
  // Tax for each rate that was used, so that a customer can follow how the tax was worked out.
  const inclusive = invoice.inclusive === 1;
  const byRate = new Map<number, number>();
  for (const l of lines) if (l.rate > 0) byRate.set(l.rate, (byRate.get(l.rate) ?? 0) + lineTax(l, inclusive));
  return (
    <div className="invoice">
    <article className="words">
      <header>
        <div>
          <h2>{seller.name}</h2>
          {seller.address ? <p>{seller.address}</p> : null}
          {seller.phone || seller.email ? <p>{[seller.phone, seller.email].filter(Boolean).join(" · ")}</p> : null}
          {seller.taxNumber ? <p>{`${seller.taxLabel}: ${seller.taxNumber}`}</p> : null}
        </div>
        <div className="meta">
          <p className="title">{t(quotation ? "quoWord" : "invWord")}</p>
          {invoice.seq ? <p>{`${t(quotation ? "quoNumber" : "invNumber")} ${numberOf(invoice)}`}</p> : <p>DRAFT</p>}
          <p>{`${t("invDate")}: ${formatDay(invoice.issue_date, invoice.locale)}`}</p>
          <p>{`${t(quotation ? "quoValid" : "invDue")}: ${formatDay(invoice.due_date, invoice.locale)}`}</p>
          {invoice.status === "void" ? <p className="stamp">{t("invVoid")}</p> : null}
          {invoice.status === "paid" ? <p className="stamp">{t("invPaidOn").replace("{date}", formatDay(invoice.paid_on, invoice.locale))}</p> : null}
        </div>
      </header>
      <section>
        <h3>{t(quotation ? "quoPreparedFor" : "invBillTo")}</h3>
        <p>{invoice.customer_name}</p>
        {invoice.customer_address ? <p className="keep">{invoice.customer_address}</p> : null}
        {invoice.customer_tax_number ? <p>{`${seller.taxLabel}: ${invoice.customer_tax_number}`}</p> : null}
      </section>
      <div className="tablewrap">
      <table>
        <thead>
          <tr>
            <th scope="col">{t("invDescription")}</th>
            <th scope="col" className="num">{t("invQty")}</th>
            <th scope="col" className="num">{t("invUnit")}</th>
            <th scope="col" className="num">{seller.taxLabel}</th>
            <th scope="col" className="num">{t("invAmount")}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={`${i}-${l.description}`}>
              <td>{l.description}</td>
              <td className="num">{plain(l.qty)}</td>
              <td className="num">{money(l.unit)}</td>
              <td className="num">{l.rate ? `${plain(l.rate)}%` : "—"}</td>
              <td className="num">{money(lineAmount(l))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <dl className="sum">
        <dt>{t("invSubtotal")}</dt>
        <dd>{money(invoice.net)}</dd>
        {[...byRate].sort((a, b) => a[0] - b[0]).map(([rate, amount]) => (
          <div key={rate} className="row">
            <dt>{`${seller.taxLabel} ${plain(rate)}%`}</dt>
            <dd>{money(amount)}</dd>
          </div>
        ))}
        <dt className="grand">{t("invTotal")}</dt>
        <dd className="grand">{money(invoice.total)}</dd>
      </dl>
      {inclusive ? <p>{t("invInclusive")}</p> : null}
      {invoice.note ? <p className="keep">{invoice.note}</p> : null}
      {seller.paymentNote && !quotation ? (
        <section>
          <h3>{t("invHowToPay")}</h3>
          <p className="keep">{seller.paymentNote}</p>
        </section>
      ) : null}
      {seller.footerNote ? <p className="keep foot">{seller.footerNote}</p> : null}
    </article>
    </div>
  );
}
