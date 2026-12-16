/**
 * A stand-in of Stripe on this computer, for tests only: it answers the few Checkout Session calls
 * the payments module makes. Nothing leaves the computer, no real account or key is used and no money moves.
 */
import { createServer as createHttp } from "node:http";
import type { AddressInfo } from "node:net";

export interface Session {
  id: string;
  form: URLSearchParams;
  status: "open" | "complete" | "expired";
  paymentStatus: "paid" | "unpaid";
  amount: number;
}

export async function fakeStripe(secret: string) {
  const sessions = new Map<string, Session>();
  const log: { method: string; path: string; authorization: string; idempotency: string }[] = [];
  const state = { fail: 0, failText: "" };
  const json = (s: Session) => ({
    id: s.id,
    url: `https://checkout.stripe.example/c/pay/${s.id}`,
    status: s.status,
    payment_status: s.paymentStatus,
    amount_total: s.amount,
    currency: s.form.get("line_items[0][price_data][currency]"),
    client_reference_id: s.form.get("client_reference_id"),
  });
  const server = createHttp((request, response) => {
    let text = "";
    request.on("data", (d) => (text += d));
    request.on("end", () => {
      const authorization = request.headers.authorization ?? "";
      const path = request.url ?? "";
      log.push({ method: request.method ?? "", path, authorization, idempotency: String(request.headers["idempotency-key"] ?? "") });
      const reply = (status: number, body: unknown) => {
        response.writeHead(status, { "Content-Type": "application/json", Connection: "close" });
        response.end(JSON.stringify(body));
      };
      if (state.fail) return reply(state.fail, { error: { type: "invalid_request_error", message: state.failText } });
      if (authorization !== `Bearer ${secret}`) return reply(401, { error: { type: "invalid_request_error", message: "Invalid API Key provided" } });
      if (request.method === "POST" && path === "/v1/checkout/sessions") {
        const form = new URLSearchParams(text);
        const session: Session = { id: `cs_test_${sessions.size + 1}`, form, status: "open", paymentStatus: "unpaid", amount: Number(form.get("line_items[0][price_data][unit_amount]")) };
        sessions.set(session.id, session);
        return reply(200, json(session));
      }
      const found = /^\/v1\/checkout\/sessions\/([A-Za-z0-9_]+)(\/expire)?$/.exec(path);
      const session = found ? sessions.get(found[1] as string) : undefined;
      if (!session) return reply(404, { error: { type: "invalid_request_error", message: "No such checkout.session" } });
      if (found?.[2] && request.method === "POST") {
        if (session.status !== "open") return reply(400, { error: { type: "invalid_request_error", message: "Only an open Checkout Session can be expired." } });
        session.status = "expired";
      }
      return reply(200, json(session));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return {
    sessions,
    log,
    state,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    /** The visitor pays on Stripe's page; a payment that settles later (a bank debit) stays "unpaid" until `settle` */
    pay(id: string, later = false) {
      const session = sessions.get(id) as Session;
      session.status = "complete";
      session.paymentStatus = later ? "unpaid" : "paid";
    },
    settle(id: string) {
      (sessions.get(id) as Session).paymentStatus = "paid";
    },
    last: () => [...sessions.values()].at(-1) as Session,
    close: () => new Promise((done) => server.close(done)),
  };
}
