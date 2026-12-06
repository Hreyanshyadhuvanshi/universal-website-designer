/**
 * Messages about bookings, against a stand-in mail server and a stand-in WhatsApp service
 * on this computer. Nothing leaves the computer and no real account is used.
 */
import assert from "node:assert/strict";
import { createServer as createHttp } from "node:http";
import { type AddressInfo, createServer as createTcp } from "node:net";
import { after, before, beforeEach, describe, test } from "node:test";
import { pick, ui } from "../../../i18n";
import { bookingSchema } from "../../../schema";
import { loadConfig } from "../../config";
import { hasModule, modulesOfSite, password, siteConfig, siteRoot, startTestServer, type TestServer } from "../../testing/harness";
import { formatDate, formatTime } from "./format";
import { fileSetup, fingerprint } from "./store";
import { drain, type MessageRow, work } from "../notifications/queue";
import { mailServer, whatsappAccount } from "../notifications/settings";
import { composeMail } from "../notifications/smtp";

const site = siteConfig();
const language: string = site.locales.default;
const service = site.content.services[0];
const skip = hasModule("appointment-booking") && service ? false : "this website takes no bookings";

// A fixed moment: Thursday 3 December 2026, 10:00 in India.
const NOW = Date.parse("2026-12-03T04:30:00Z");
const HOUR = 3_600_000;
const ORIGIN = "https://shop.example.com";
const VISITOR = "visitor@example.test";
const OFFICE = "office@example.test";
const everyDay = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, from: "10:00", to: "18:00" }));

interface Mail {
  to: string;
  subject: string;
  text: string;
}

async function fakeMail() {
  const mails: Mail[] = [];
  const signIns: string[] = [];
  const state = { recipient: "250 fine" };
  const server = createTcp((socket) => {
    let text = "";
    let to = "";
    let data = false;
    socket.on("error", () => {});
    socket.write("220 stand-in\r\n");
    socket.on("data", (chunk) => {
      text += chunk.toString("utf8");
      for (;;) {
        if (data) {
          const end = text.indexOf("\r\n.\r\n");
          if (end < 0) return;
          const [head = "", body = ""] = text.slice(0, end).split("\r\n\r\n");
          const subject = [...(/^Subject: ((?:.*)(?:\r\n .*)*)/m.exec(head)?.[1] ?? "").matchAll(/=\?UTF-8\?B\?([^?]*)\?=/g)].map((m) => Buffer.from(m[1] as string, "base64"));
          mails.push({ to, subject: Buffer.concat(subject).toString("utf8"), text: Buffer.from(body, "base64").toString("utf8") });
          text = text.slice(end + 5);
          data = false;
          socket.write("250 accepted\r\n");
          continue;
        }
        const end = text.indexOf("\r\n");
        if (end < 0) return;
        const line = text.slice(0, end);
        text = text.slice(end + 2);
        if (line.startsWith("EHLO")) socket.write("250-stand-in\r\n250 AUTH PLAIN LOGIN\r\n");
        else if (line.startsWith("AUTH PLAIN ")) {
          signIns.push(Buffer.from(line.slice(11), "base64").toString("utf8"));
          socket.write("235 signed in\r\n");
        } else if (line.startsWith("MAIL FROM")) socket.write("250 fine\r\n");
        else if (line.startsWith("RCPT TO")) {
          to = line.slice(line.indexOf("<") + 1, line.indexOf(">"));
          socket.write(`${state.recipient}\r\n`);
        } else if (line === "DATA") {
          data = true;
          socket.write("354 go on\r\n");
        } else if (line === "QUIT") socket.end("221 bye\r\n");
        else socket.write("500 unknown\r\n");
      }
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { mails, signIns, state, port: (server.address() as AddressInfo).port, close: () => new Promise((done) => server.close(done)) };
}

async function fakeWhatsApp() {
  const sent: { path: string; authorization: string; body: { to: string; template: { name: string; language: { code: string }; components: { parameters: { text: string }[] }[] } } }[] = [];
  const state = { status: 200, error: "" };
  const server = createHttp((request, response) => {
    let text = "";
    request.on("data", (d) => (text += d));
    request.on("end", () => {
      if (state.status === 200) sent.push({ path: request.url ?? "", authorization: request.headers.authorization ?? "", body: JSON.parse(text) });
      response.writeHead(state.status, { "Content-Type": "application/json", Connection: "close" });
      response.end(JSON.stringify(state.status === 200 ? { messages: [{ id: "wamid.test" }] } : { error: { message: state.error, code: 100 } }));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { sent, state, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => new Promise((done) => server.close(done)) };
}

async function reset(server: TestServer, mode: "approval" | "instant" = "approval") {
  for (const table of ["rate_limits", "bookings", "messages", "message_settings", "booking_setup"]) await server.db.run(`DELETE FROM ${table}`);
  const setup = bookingSchema.parse({ mode, daysAhead: 30, services: [{ service: service.id, minutes: 30 }], people: [{ id: "person-1", name: "Test Person", hours: everyDay }] });
  await server.db.run("INSERT INTO booking_setup (created_at, base, setup) VALUES (?, ?, ?)", NOW, fingerprint(fileSetup(server.app)), JSON.stringify(setup));
  await server.db.run("INSERT INTO message_settings (created_at, settings) VALUES (?, ?)", NOW, JSON.stringify({ businessEmail: OFFICE, businessPhone: "+91 00000 00099" }));
  server.clock.now = NOW;
}

const visitorForm = { service: service?.id ?? "", person: "person-1", date: "2026-12-05", time: "11:00", name: "Zed Visitor http://spam.example", phone: "+91 00000 00001", email: "", consent: "yes", locale: language, company_url: "" };

/** Book, wait for sending, and return the booking's number */
async function book(server: TestServer, change: Record<string, string> = {}): Promise<number> {
  const reply = await server.browser().send("/book", { form: { ...visitorForm, ...change } });
  assert.equal(reply.status, 303, reply.body.slice(0, 300));
  await drain(server.app);
  return (await server.db.get<{ id: number }>("SELECT MAX(id) AS id FROM bookings"))?.id as number;
}

const messages = (server: TestServer) => server.db.all<MessageRow>("SELECT * FROM messages ORDER BY id");

async function staff(server: TestServer) {
  const browser = await server.signedIn("owner");
  const token = await browser.field("/admin/messages/settings");
  return {
    browser,
    async send(path: string, form: Record<string, string> = {}) {
      const reply = await browser.send(path, { form: { _csrf: token, ...form } });
      await drain(server.app);
      return reply;
    },
  };
}

describe("messages without a mail or WhatsApp account", { skip }, () => {
  let server: TestServer;
  before(async () => {
    server = await startTestServer();
  });
  after(() => server.close());
  beforeEach(() => reset(server));

  test("no email is collected; WhatsApp messages wait for a person to send them", async () => {
    const times = await server.browser().send(`/book/times?service=${service.id}&date=2026-12-05&lang=${language}`);
    assert.ok(times.body.includes('name="whatsapp"'));
    assert.ok(!times.body.includes(ui(language, "bookEmailUpdates")));

    const id = await book(server, { whatsapp: "yes", email: VISITOR });
    assert.deepEqual(await messages(server), []);

    const owner = await staff(server);
    assert.equal((await owner.send(`/admin/appointment-bookings/${id}/status`, { status: "confirmed" })).status, 303);
    const [row, ...others] = await messages(server);
    assert.equal(others.length, 0);
    assert.deepEqual([row?.kind, row?.channel, row?.manual, row?.state], ["confirmed", "whatsapp", 1, "waiting"]);

    const page = await owner.browser.send("/admin/messages");
    const link = /href="https:\/\/wa\.me\/910000000001\?text=([^"]+)"/.exec(page.body)?.[1];
    assert.ok(link, "a WhatsApp link to the visitor's number");
    const text = decodeURIComponent(link);
    assert.ok(text.includes(ui(language, "msgConfirmed")));
    assert.ok(text.includes(formatTime(660, language)) && text.includes(formatDate("2026-12-05", language)));
    assert.ok(!text.includes("spam.example"), "nothing the visitor typed is repeated to them");

    assert.equal((await owner.send(`/admin/messages/${row?.id}/done`)).status, 303);
    assert.equal((await messages(server))[0]?.state, "sent");
    assert.equal((await owner.send(`/admin/messages/${row?.id}/done`)).status, 409);
  });

  test("nothing is sent to somebody who did not ask", async () => {
    const id = await book(server);
    const owner = await staff(server);
    await owner.send(`/admin/appointment-bookings/${id}/status`, { status: "confirmed" });
    assert.deepEqual(await messages(server), []);
  });

  test("a newer message replaces one that still waits, and a message that no longer applies disappears", async () => {
    const id = await book(server, { whatsapp: "yes" });
    const owner = await staff(server);
    await owner.send(`/admin/appointment-bookings/${id}/status`, { status: "confirmed" });
    await owner.send(`/admin/appointment-bookings/${id}/move`, { date: "2026-12-06", time: "12:00", person: "person-1" });
    assert.deepEqual((await messages(server)).map((m) => [m.kind, m.state]), [["confirmed", "skipped"], ["moved", "waiting"]]);
    server.clock.now = NOW + 10 * 24 * HOUR;
    await work(server.app);
    assert.ok((await messages(server)).every((m) => m.state === "skipped"));
  });
});

describe("messages by email", { skip }, () => {
  let server: TestServer;
  let mail: Awaited<ReturnType<typeof fakeMail>>;
  const secret = password();
  before(async () => {
    mail = await fakeMail();
    server = await startTestServer({ PUBLIC_ORIGIN: ORIGIN, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(mail.port), SMTP_SECURITY: "none", SMTP_USER: "mailer", SMTP_PASSWORD: secret, MAIL_FROM: "bookings@example.test", MESSAGES_PER_ADDRESS_PER_DAY: "4" });
  });
  after(async () => {
    await server.close();
    await mail.close();
  });
  beforeEach(async () => {
    await reset(server);
    mail.mails.length = 0;
    mail.state.recipient = "250 fine";
  });

  test("a new booking tells the visitor and the business, with a private address that works", async () => {
    await book(server, { email: VISITOR });
    assert.deepEqual(mail.mails.map((m) => m.to).sort(), [OFFICE, VISITOR]);
    assert.equal(mail.signIns.at(-1), `\0mailer\0${secret}`);

    const told = mail.mails.find((m) => m.to === VISITOR) as Mail;
    assert.ok(told.subject.includes(site.business.name) && told.subject.includes(ui(language, "bookPendingTitle")), told.subject);
    assert.ok(told.text.includes(ui(language, "msgReceived")));
    assert.ok(told.text.includes(pick(service.name, language, language)));
    assert.ok(told.text.includes(formatTime(660, language)));
    assert.ok(!told.text.includes("spam.example"), "nothing the visitor typed is repeated to them");

    const office = mail.mails.find((m) => m.to === OFFICE) as Mail;
    assert.ok(office.text.includes("Zed Visitor") && office.text.includes("+91 00000 00001"));
    assert.ok(office.text.includes(`${ORIGIN}/admin/appointment-bookings/`));

    const address = new RegExp(`${ORIGIN.replaceAll(".", "\\.")}(/book/mine\\?key=[A-Za-z0-9_-]+&lang=\\w+)`).exec(told.text)?.[1];
    assert.ok(address, "a private address in the email");
    const page = await server.browser().send(address);
    assert.equal(page.status, 200);
    assert.ok(page.body.includes("Zed Visitor"));
    const stored = JSON.stringify(await server.db.all("SELECT * FROM booking_links"));
    assert.ok(!stored.includes(new URL(address, ORIGIN).searchParams.get("key") as string), "only a fingerprint is stored");
    assert.deepEqual((await messages(server)).map((m) => m.state), ["sent", "sent"]);

    // The log still leads to the booking after "not yet confirmed" has stopped being true.
    const id = (await server.db.get<{ id: number }>("SELECT MAX(id) AS id FROM bookings"))?.id;
    const owner = await staff(server);
    await owner.send(`/admin/appointment-bookings/${id}/status`, { status: "confirmed" });
    const log = (await owner.browser.send("/admin/messages")).body;
    assert.equal(log.split(`href="/admin/appointment-bookings/${id}"`).length - 1, 3);
  });

  test("staff changes and a visitor's cancellation are told to the right reader", async () => {
    const id = await book(server, { email: VISITOR });
    const owner = await staff(server);
    mail.mails.length = 0;
    await owner.send(`/admin/appointment-bookings/${id}/status`, { status: "confirmed" });
    await owner.send(`/admin/appointment-bookings/${id}/move`, { date: "2026-12-06", time: "12:00", person: "person-1" });
    await owner.send(`/admin/appointment-bookings/${id}/status`, { status: "cancelled" });
    assert.deepEqual(mail.mails.map((m) => m.to), [VISITOR, VISITOR, VISITOR]);
    assert.ok(mail.mails[0]?.text.includes(ui(language, "msgConfirmed")));
    assert.ok(mail.mails[1]?.text.includes(ui(language, "msgMoved")) && mail.mails[1].text.includes(formatTime(720, language)));
    assert.ok(mail.mails[2]?.text.includes(ui(language, "msgCancelled")));

    await reset(server);
    const reply = await server.browser().send("/book", { form: { ...visitorForm, email: VISITOR } });
    await drain(server.app);
    const key = new URL(reply.headers.location as string, ORIGIN).searchParams.get("key") as string;
    mail.mails.length = 0;
    assert.equal((await server.browser().send("/book/cancel", { form: { key, lang: language, confirm: "yes" } })).status, 303);
    await drain(server.app);
    assert.deepEqual(mail.mails.map((m) => m.to), [OFFICE]);
    assert.ok(mail.mails[0]?.subject.startsWith("A visitor cancelled a booking"));
  });

  test("a reminder goes once, again after a move, and not for a booking made at short notice", async () => {
    await reset(server, "instant");
    const early = await book(server, { email: VISITOR });
    mail.mails.length = 0;
    await work(server.app);
    assert.equal(mail.mails.length, 0, "more than a day to go");

    server.clock.now = Date.parse("2026-12-04T06:00:00Z");
    await book(server, { email: "late@example.test", date: "2026-12-05", time: "10:00" });
    mail.mails.length = 0;
    await work(server.app);
    await work(server.app);
    assert.deepEqual(mail.mails.map((m) => m.to), [VISITOR]);
    assert.ok(mail.mails[0]?.text.includes(ui(language, "msgReminder")));

    const owner = await staff(server);
    mail.mails.length = 0;
    await owner.send(`/admin/appointment-bookings/${early}/move`, { date: "2026-12-05", time: "11:30", person: "person-1" });
    await work(server.app);
    assert.deepEqual(mail.mails.map((m) => m.text.includes(ui(language, "msgReminder"))), [false, true]);
  });

  test("a failed email is tried again; a refused address is shown to staff, who can retry", async () => {
    mail.state.recipient = "451 try later";
    await book(server, { email: VISITOR });
    let rows = await messages(server);
    assert.deepEqual(rows.map((m) => [m.state, m.attempts]), [["waiting", 1], ["waiting", 1]]);
    assert.equal((await server.db.all("SELECT id FROM bookings")).length, 1, "the booking stands");

    mail.state.recipient = "250 fine";
    await work(server.app);
    assert.equal(mail.mails.length, 0, "not before the waiting time");
    server.clock.now += 2 * 60_000;
    await work(server.app);
    assert.equal(mail.mails.length, 2);

    await reset(server);
    mail.state.recipient = "550 no such person";
    await book(server, { email: VISITOR });
    rows = await messages(server);
    assert.deepEqual(rows.map((m) => m.state), ["failed", "failed"]);
    assert.ok(rows[0]?.note.includes("550") && !rows[0].note.includes(secret));
    mail.state.recipient = "250 fine";
    mail.mails.length = 0;
    const owner = await staff(server);
    assert.ok((await owner.browser.send("/admin/messages")).body.includes("Try again"));
    assert.equal((await owner.send(`/admin/messages/${rows[0]?.id}/retry`)).status, 303);
    assert.equal(mail.mails.length, 1);
  });

  test("one address gets only so many messages in a day", async () => {
    await book(server, { email: VISITOR });
    for (const time of ["12:00", "13:00"]) await book(server, { email: VISITOR, time, phone: `+91 00000 000${time.slice(0, 2)}` });
    const id = await book(server, { email: VISITOR, time: "14:00", phone: "+91 00000 00014" });
    const owner = await staff(server);
    await owner.send(`/admin/appointment-bookings/${id}/status`, { status: "confirmed" });
    assert.equal(mail.mails.filter((m) => m.to === VISITOR).length, 4);
    assert.equal((await messages(server)).at(-1)?.note, "too many messages to this address today");
    assert.equal(mail.mails.filter((m) => m.to === OFFICE).length, 4, "the business is not limited");
  });

  test("the owner chooses the messages, sends a test, and staff cannot change the choices", async () => {
    const owner = await staff(server);
    const bad = await owner.send("/admin/messages/settings", { reminderHours: "0", "appointment-booking.new.template": "Bad Name" });
    assert.equal(bad.status, 400);
    const saved = await owner.send("/admin/messages/settings", { reminderHours: "3", businessEmail: OFFICE, "appointment-booking.new.email": "yes" });
    assert.equal(saved.status, 303);
    await book(server, { email: VISITOR });
    assert.deepEqual(mail.mails.map((m) => m.to), [OFFICE]);

    mail.mails.length = 0;
    const tested = await owner.send("/admin/messages/settings/test", { to: "me@example.test" });
    assert.equal(tested.status, 200);
    assert.deepEqual(mail.mails.map((m) => m.to), ["me@example.test"]);
    assert.ok(!tested.body.includes(secret), "the password is never shown");
    assert.equal((await owner.send("/admin/messages/settings/test", { to: "a@example.test, b@example.test" })).status, 400);

    const employee = await server.signedIn("employee");
    assert.equal((await employee.send("/admin/messages")).status, 200);
    assert.equal((await employee.send("/admin/messages/settings")).status, 403);
    assert.equal((await server.browser().send("/admin/messages")).status, 303);
  });
});

describe("automatic WhatsApp", { skip }, () => {
  let server: TestServer;
  let service2: Awaited<ReturnType<typeof fakeWhatsApp>>;
  const token = password();
  before(async () => {
    service2 = await fakeWhatsApp();
    server = await startTestServer({ WHATSAPP_TOKEN: token, WHATSAPP_PHONE_NUMBER_ID: "100000000000001", WHATSAPP_API_URL: service2.url });
  });
  after(async () => {
    await server.close();
    await service2.close();
  });
  beforeEach(async () => {
    await reset(server);
    service2.sent.length = 0;
    service2.state.status = 200;
  });

  test("sends the approved template with its values, to the visitor and to the business", async () => {
    const owner = await staff(server);
    await owner.send("/admin/messages/settings", { reminderHours: "24", businessPhone: "+91 00000 00099", "appointment-booking.new.whatsapp": "yes", "appointment-booking.confirmed.whatsapp": "yes", "appointment-booking.confirmed.template": "my_confirmation" });
    const id = await book(server, { whatsapp: "yes" });
    assert.deepEqual(service2.sent.map((s) => [s.body.to, s.body.template.name]), [["+910000000099", "business_new_booking"]]);
    await owner.send(`/admin/appointment-bookings/${id}/status`, { status: "confirmed" });
    const message = service2.sent.at(-1);
    assert.equal(message?.path, "/v27.0/100000000000001/messages");
    assert.equal(message?.authorization, `Bearer ${token}`);
    assert.deepEqual([message?.body.to, message?.body.template.name, message?.body.template.language.code], ["+910000000001", "my_confirmation", language]);
    assert.deepEqual(message?.body.template.components[0]?.parameters.map((p) => p.text), [site.business.name, pick(service.name, language, language), formatDate("2026-12-05", language), formatTime(660, language)].map((v) => v.replace(/\s+/g, " ")));
  });

  test("a wrong token is tried again, a refused message is not, and the token is never kept", async () => {
    const owner = await staff(server);
    service2.state.status = 401;
    service2.state.error = `bad token ${token}`;
    const id = await book(server, { whatsapp: "yes" });
    await owner.send(`/admin/appointment-bookings/${id}/status`, { status: "confirmed" });
    assert.equal((await messages(server)).at(-1)?.state, "waiting");
    service2.state.status = 400;
    server.clock.now += 2 * 60_000;
    await work(server.app);
    const row = (await messages(server)).at(-1);
    assert.equal(row?.state, "failed");
    assert.ok(row?.note.includes("400") && !row.note.includes(token));
    assert.ok(!(await owner.browser.send("/admin/messages")).body.includes(token));
  });
});

describe("mail and WhatsApp settings", () => {
  const settingsOf = (env: Record<string, string>) => ({ config: loadConfig(env, modulesOfSite(), siteRoot) }) as Parameters<typeof mailServer>[0];

  test("are refused when they cannot be right or would send a password unprotected", { skip: hasModule("notifications") ? false : "no messages module" }, () => {
    assert.equal(mailServer(settingsOf({})), null);
    assert.equal(whatsappAccount(settingsOf({})), null);
    assert.throws(() => mailServer(settingsOf({ SMTP_HOST: "mail.example.test", SMTP_SECURITY: "none", MAIL_FROM: "a@example.test" })), /SMTP_SECURITY/);
    assert.throws(() => mailServer(settingsOf({ SMTP_HOST: "mail.example.test" })), /MAIL_FROM/);
    assert.throws(() => whatsappAccount(settingsOf({ WHATSAPP_TOKEN: "x" })), /WHATSAPP_PHONE_NUMBER_ID/);
    assert.throws(() => whatsappAccount(settingsOf({ WHATSAPP_TOKEN: "x", WHATSAPP_PHONE_NUMBER_ID: "123456", WHATSAPP_API_URL: "http://graph.example.test" })), /https/);
  });

  test("an email cannot be turned into a second header or end early", () => {
    const text = composeMail("a@example.test", { to: "b@example.test", fromName: "Shop\r\nBcc: c@example.test", subject: "Hello\r\nBcc: c@example.test", text: "one\r\n.\r\ntwo" }, NOW);
    const head = text.split("\r\n\r\n")[0] as string;
    assert.ok(!/^Bcc:/m.test(head));
    assert.ok(!text.split("\r\n").includes("."));
  });
});
