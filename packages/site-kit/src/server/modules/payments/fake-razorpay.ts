/**
 * A stand-in of Razorpay on this computer, for tests only: it answers the few calls the payments
 * module makes. Nothing leaves the computer, no real account or key is used and no money moves.
 */
import { createServer as createHttp } from "node:http";
import type { AddressInfo } from "node:net";

export const KEY_ID = "rzp_test_abcDEF123456";

export interface Link {
  id: string;
  body: { amount: number; currency: string; reference_id: string; description: string; accept_partial: boolean; callback_url: string; callback_method: string; expire_by: number; customer: { name: string; contact: string }; notify: { sms: boolean; email: boolean } };
  status: "created" | "paid" | "expired" | "cancelled";
  amount: number;
  amountPaid: number;
}

export async function fakeRazorpay(secret: string) {
  const links = new Map<string, Link>();
  const log: { method: string; path: string; authorization: string }[] = [];
  const state = { fail: 0, failText: "" };
  const json = (link: Link) => ({ id: link.id, short_url: `https://rzp.example/${link.id}`, status: link.status, amount: link.amount, amount_paid: link.amountPaid, currency: link.body.currency, reference_id: link.body.reference_id });
  const server = createHttp((request, response) => {
    let text = "";
    request.on("data", (d) => (text += d));
    request.on("end", () => {
      const authorization = request.headers.authorization ?? "";
      const path = request.url ?? "";
      log.push({ method: request.method ?? "", path, authorization });
      const reply = (status: number, body: unknown) => {
        response.writeHead(status, { "Content-Type": "application/json", Connection: "close" });
        response.end(JSON.stringify(body));
      };
      if (state.fail) return reply(state.fail, { error: { code: "BAD_REQUEST_ERROR", description: state.failText } });
      if (authorization !== `Basic ${Buffer.from(`${KEY_ID}:${secret}`).toString("base64")}`) return reply(401, { error: { description: "Authentication failed" } });
      if (request.method === "POST" && path === "/v1/payment_links/") {
        const body = JSON.parse(text) as Link["body"];
        const link: Link = { id: `plink_${links.size + 1}`, body, status: "created", amount: body.amount, amountPaid: 0 };
        links.set(link.id, link);
        return reply(200, json(link));
      }
      const found = /^\/v1\/payment_links\/([A-Za-z0-9_]+)(\/cancel)?$/.exec(path);
      const link = found ? links.get(found[1] as string) : undefined;
      if (!link) return reply(404, { error: { description: "No such payment link" } });
      if (found?.[2] && request.method === "POST") link.status = "cancelled";
      return reply(200, json(link));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return {
    links,
    log,
    state,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    /** The visitor pays on Razorpay's page */
    pay(id: string) {
      const link = links.get(id) as Link;
      link.status = "paid";
      link.amountPaid = link.amount;
    },
    last: () => [...links.values()].at(-1) as Link,
    close: () => new Promise((done) => server.close(done)),
  };
}
