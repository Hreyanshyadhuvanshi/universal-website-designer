/**
 * The list of messages to send. A message is written down first and sent afterwards, so that
 * a mail or WhatsApp problem never loses a booking; what fails is tried again, then shown.
 */
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import type { Notice, NoticeKind } from "../../contract";
import { digest, hit } from "../../security";
import { channelsOf, composeNotice, kindOf, loadSettings, mailServer, type Settings, sources, templateOf, whatsappAccount } from "./settings";
import { SendError, sendMail } from "./smtp";
import { sendWhatsApp } from "./whatsapp";

export type Channel = "email" | "whatsapp";
export const CHANNELS: readonly Channel[] = ["email", "whatsapp"];

export interface MessageRow {
  id: number;
  created_at: number;
  updated_at: number;
  source: string;
  kind: string;
  ref: number;
  channel: Channel;
  manual: number;
  state: "waiting" | "sending" | "sent" | "failed" | "skipped";
  send_after: number;
  attempts: number;
  note: string;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Waits between attempts, in minutes; after the last one the message is shown as failed */
const WAITS = [1, 5, 30, 120];
const KEEP_DAYS = 90;
const AT_ONCE = 100;

/** The address a message goes to, or "" when there is none */
export function addressOf(app: AppContext, settings: Settings, kind: NoticeKind, notice: Notice, channel: Channel): string {
  if (kind.audience === "visitor") return channel === "email" ? notice.email : notice.phone;
  const business = app.website.current().business;
  return channel === "email" ? settings.businessEmail || business.email : settings.businessPhone || business.whatsapp;
}

async function plan(app: AppContext, settings: Settings, source: string, kindId: string, ref: number, once = ""): Promise<void> {
  const found = kindOf(app, source, kindId);
  if (!found) return;
  const { kind } = found;
  for (const channel of CHANNELS) {
    if (!channelsOf(settings, source, kind)[channel]) continue;
    // Without a mail server nothing is collected, so that setting one up later does not
    // send a pile of old messages.
    if (channel === "email" && !mailServer(app)) continue;
    const manual = channel === "whatsapp" && !whatsappAccount(app);
    // Nobody can send the business's own notice to itself by hand.
    if (manual && kind.audience === "business") continue;
    const notice = await composeNotice(app, found, kindId, ref, channel);
    if (!notice || !addressOf(app, settings, kind, notice, channel)) continue;
    const now = app.now();
    await app.db.run(
      "INSERT OR IGNORE INTO messages (created_at, updated_at, source, kind, ref, channel, manual, state, send_after, once) VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting', ?, ?)",
      now,
      now,
      source,
      kindId,
      ref,
      channel,
      manual ? 1 : 0,
      now,
      once ? `${once}:${channel}` : null,
    );
  }
}

export async function announce(app: AppContext, source: string, kindId: string, ref: number): Promise<void> {
  try {
    const found = kindOf(app, source, kindId);
    if (!found) return;
    // A newer message about the same thing replaces older ones for the same reader that still wait.
    const same = found.notices.kinds.filter((k) => k.audience === found.kind.audience).map((k) => k.id);
    await app.db.run(`UPDATE messages SET state = 'skipped', note = 'replaced by a newer message', updated_at = ? WHERE source = ? AND ref = ? AND state = 'waiting' AND kind IN (${same.map(() => "?").join(", ")})`, app.now(), source, ref, ...same);
    await plan(app, await loadSettings(app), source, kindId, ref);
    void drain(app);
  } catch (error) {
    app.log(`${new Date().toISOString()} messages: ${(error as Error).message}`);
  }
}

async function deliver(app: AppContext, row: MessageRow): Promise<void> {
  const finish = (state: MessageRow["state"], note = "", sendAfter = row.send_after, attempts = row.attempts) =>
    app.db.run("UPDATE messages SET state = ?, note = ?, send_after = ?, attempts = ?, updated_at = ? WHERE id = ?", state, note.slice(0, 300), sendAfter, attempts, app.now(), row.id);
  try {
    const settings = await loadSettings(app);
    const found = kindOf(app, row.source, row.kind);
    if (!found || !channelsOf(settings, row.source, found.kind)[row.channel]) return void (await finish("skipped", "switched off"));
    const notice = await composeNotice(app, found, row.kind, row.ref, row.channel);
    if (!notice) return void (await finish("skipped", "no longer applies"));
    const to = addressOf(app, settings, found.kind, notice, row.channel);
    if (!to) return void (await finish("skipped", "no address to write to"));
    // Somebody may type another person's address into a public form.
    if (found.kind.audience === "visitor" && row.attempts === 0) {
      const allowed = await hit(app.db, `message:${digest(to.toLowerCase())}`, envNumber(app.config, "MESSAGES_PER_ADDRESS_PER_DAY", 1, 1000), DAY, app.now());
      if (!allowed.allowed) return void (await finish("skipped", "too many messages to this address today"));
    }
    if (row.channel === "email") {
      const server = mailServer(app);
      if (!server) return void (await finish("failed", "email is not set up"));
      const extra = notice.personal ? `\n\n${await notice.personal()}` : "";
      await sendMail(server, { to, fromName: app.website.current().business.name, subject: notice.subject, text: `${notice.text}${extra}\n` }, app.now());
    } else {
      const account = whatsappAccount(app);
      if (!account) return void (await finish("failed", "automatic WhatsApp is not set up"));
      await sendWhatsApp(account, { phone: to, template: templateOf(settings, row.source, found.kind), language: notice.locale, values: notice.values });
    }
    await finish("sent", "", row.send_after, row.attempts + 1);
  } catch (error) {
    const attempts = row.attempts + 1;
    const again = !(error instanceof SendError && error.permanent) && attempts <= WAITS.length;
    await finish(again ? "waiting" : "failed", (error as Error).message, again ? app.now() + (WAITS[attempts - 1] as number) * MINUTE : row.send_after, attempts);
  }
}

async function sendWaiting(app: AppContext): Promise<void> {
  const rows = await app.db.all<MessageRow>("SELECT * FROM messages WHERE state = 'waiting' AND manual = 0 AND send_after <= ? ORDER BY id LIMIT ?", app.now(), AT_ONCE);
  for (const row of rows) {
    // Taken before sending, so that one message cannot be sent twice.
    const taken = await app.db.run("UPDATE messages SET state = 'sending', updated_at = ? WHERE id = ? AND state = 'waiting'", app.now(), row.id);
    if (taken.changes) await deliver(app, row);
  }
}

const queues = new WeakMap<AppContext, Promise<void>>();

/** Send what is due, one run at a time. */
export function drain(app: AppContext): Promise<void> {
  const next = (queues.get(app) ?? Promise.resolve()).then(() => sendWaiting(app)).catch((error: Error) => app.log(`${new Date().toISOString()} messages: ${error.message}`));
  queues.set(app, next);
  return next;
}

/** Every minute: queue due reminders, forget old rows and messages that no longer apply, send. */
export async function work(app: AppContext): Promise<void> {
  const settings = await loadSettings(app);
  for (const module of sources(app)) {
    const reminders = module.notices?.kinds.filter((k) => k.reminder) ?? [];
    if (!reminders.length || !module.notices?.due) continue;
    for (const kind of reminders) {
      if (!CHANNELS.some((c) => channelsOf(settings, module.id, kind)[c])) continue;
      for (const item of await module.notices.due(app, settings.reminderHours)) await plan(app, settings, module.id, kind.id, item.ref, `${module.id}.${kind.id}:${item.ref}:${item.stamp}`);
    }
  }
  const byHand = await app.db.all<MessageRow>("SELECT * FROM messages WHERE state = 'waiting' AND manual = 1 ORDER BY updated_at LIMIT ?", AT_ONCE);
  for (const row of byHand) {
    const hand = kindOf(app, row.source, row.kind);
    const notice = hand && (await composeNotice(app, hand, row.kind, row.ref, row.channel));
    if (!notice) await app.db.run("UPDATE messages SET state = 'skipped', note = 'no longer applies', updated_at = ? WHERE id = ? AND state = 'waiting'", app.now(), row.id);
  }
  await app.db.run("DELETE FROM messages WHERE state <> 'waiting' AND updated_at < ?", app.now() - KEEP_DAYS * DAY);
  await drain(app);
}

/** At start: a message that was being sent when the server stopped may or may not have gone. */
export const recover = (app: AppContext) => app.db.run("UPDATE messages SET state = 'failed', note = 'the server stopped while sending; check before trying again', updated_at = ? WHERE state = 'sending'", app.now());
