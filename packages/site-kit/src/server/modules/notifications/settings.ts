/**
 * What the owner chose in the admin area, and what the server's own settings (.env) allow.
 * Passwords and tokens are read from the environment only and never reach the database.
 */
import { z } from "zod";
import { emailSchema, phoneSchema } from "../../../schema";
import type { AppContext } from "../../app";
import { envNumber } from "../../config";
import type { Notice, NoticeKind, ServerModule } from "../../contract";
import { ownerNotice } from "./owner";
import type { MailServer } from "./smtp";
import type { WhatsAppAccount } from "./whatsapp";

export const TEMPLATE_NAME = /^[a-z0-9_]{1,512}$/;

export const settingsSchema = z.object({
  /** "source.kind" → channels; a kind without an entry uses its defaults */
  channels: z.record(z.string().max(100), z.object({ email: z.boolean(), whatsapp: z.boolean() })).default({}),
  /** "source.kind" → name of the template approved by WhatsApp */
  templates: z.record(z.string().max(100), z.string().regex(TEMPLATE_NAME)).default({}),
  reminderHours: z.number().int().min(1).max(168).default(24),
  /** Where the business is told; empty means the address on the website */
  businessEmail: emailSchema.default(""),
  businessPhone: phoneSchema.default(""),
});
export type Settings = z.infer<typeof settingsSchema>;

export const keyOf = (source: string, kind: string) => `${source}.${kind}`;
export const channelsOf = (settings: Settings, source: string, kind: NoticeKind) => settings.channels[keyOf(source, kind.id)] ?? kind.defaults;
export const templateOf = (settings: Settings, source: string, kind: NoticeKind) => settings.templates[keyOf(source, kind.id)] ?? kind.template.name;
export const sources = (app: AppContext): ServerModule[] => app.modules.filter((m) => m.notices);
export const kindOf = (app: AppContext, source: string, kind: string) => {
  const module = sources(app).find((m) => m.id === source);
  const found = module?.notices?.kinds.find((k) => k.id === kind);
  return module?.notices && found ? { notices: module.notices, kind: found } : undefined;
};

/** One message, ready to send: a message to the business has its fixed words in the website's language */
export async function composeNotice(app: AppContext, found: NonNullable<ReturnType<typeof kindOf>>, kind: string, ref: number, channel: "email" | "whatsapp"): Promise<Notice | null> {
  const notice = await found.notices.compose(app, kind, ref, channel);
  return notice && ownerNotice(found.kind, notice);
}

export async function loadSettings(app: AppContext): Promise<Settings> {
  const row = await app.db.get<{ settings: string }>("SELECT settings FROM message_settings ORDER BY id DESC LIMIT 1");
  return settingsSchema.parse(row ? JSON.parse(row.settings) : {});
}

export async function saveSettings(app: AppContext, settings: Settings, userId: number): Promise<void> {
  const result = await app.db.run("INSERT INTO message_settings (created_at, user_id, settings) VALUES (?, ?, ?)", app.now(), userId, JSON.stringify(settings));
  await app.db.run("DELETE FROM message_settings WHERE id <= ?", result.lastId - 20);
}

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);

/** null while email is not set up; throws on a setting that cannot be right. */
export function mailServer(app: AppContext): MailServer | null {
  const { env, secrets } = app.config;
  if (!env.SMTP_HOST) return null;
  const host = env.SMTP_HOST;
  const security = env.SMTP_SECURITY as MailServer["security"];
  if (!["starttls", "tls", "none"].includes(security)) throw new Error("SMTP_SECURITY must be starttls, tls or none");
  if (security === "none" && !LOOPBACK.has(host)) throw new Error("SMTP_SECURITY=none is only for a mail program on this computer; use starttls or tls");
  const from = env.MAIL_FROM ?? "";
  if (!from || !emailSchema.safeParse(from).success) throw new Error("Set MAIL_FROM to the email address messages are sent from");
  return { host, port: envNumber(app.config, "SMTP_PORT", 1, 65535), security, user: secrets.SMTP_USER ?? "", password: secrets.SMTP_PASSWORD ?? "", from };
}

/** null while automatic WhatsApp is not set up; messages are then sent by hand. */
export function whatsappAccount(app: AppContext): WhatsAppAccount | null {
  const { env, secrets } = app.config;
  const token = secrets.WHATSAPP_TOKEN ?? "";
  const phoneId = env.WHATSAPP_PHONE_NUMBER_ID ?? "";
  if (!token && !phoneId) return null;
  if (!token || !/^\d{5,30}$/.test(phoneId)) throw new Error("Automatic WhatsApp needs both WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID (digits only)");
  const version = env.WHATSAPP_API_VERSION ?? "";
  if (!/^v\d{1,3}\.\d{1,2}$/.test(version)) throw new Error("WHATSAPP_API_VERSION looks like v27.0");
  let url: URL;
  try {
    url = new URL(env.WHATSAPP_API_URL ?? "");
  } catch {
    throw new Error("WHATSAPP_API_URL is not a valid address");
  }
  if (url.protocol !== "https:" && !LOOPBACK.has(url.hostname)) throw new Error("WHATSAPP_API_URL must use https://");
  return { url: url.origin, version, phoneId, token };
}
