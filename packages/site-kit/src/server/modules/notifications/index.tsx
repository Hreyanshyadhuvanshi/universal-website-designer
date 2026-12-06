/**
 * Messages: tells visitors and the business what happened, by email through the business's
 * own mail account and by WhatsApp, either by hand or through Meta's official service.
 * Other modules say what happened; this one decides whether and how to write.
 */
import type { ServerModule } from "../../contract";
import { envNumber } from "../../config";
import { adminRoutes } from "./admin";
import { announce, recover, work } from "./queue";
import { channelsOf, kindOf, loadSettings, mailServer, sources, whatsappAccount } from "./settings";

export const notifications: ServerModule = {
  id: "notifications",
  version: "1.0.0",
  tables: ["messages", "message_settings"],
  permissions: [
    { id: "messages.send", description: "See messages, send waiting WhatsApp messages and retry failed ones", roles: ["owner", "manager", "employee"] },
    { id: "messages.setup", description: "Choose which messages are sent and how, and send a test email", roles: ["owner", "manager"] },
  ],
  envVars: [
    { name: "SMTP_HOST", description: "Mail server of the business's email account, for example smtp.your-provider.example. Empty means no email is sent.", default: "", requiredInProduction: false, secret: false },
    { name: "SMTP_PORT", description: "Port of the mail server: usually 587 with starttls, 465 with tls.", default: "587", requiredInProduction: false, secret: false },
    { name: "SMTP_SECURITY", description: "How the connection is encrypted: starttls or tls. (none only for a mail program on the same computer.)", default: "starttls", requiredInProduction: false, secret: false },
    { name: "SMTP_USER", description: "Sign-in name of the mail account.", default: "", requiredInProduction: false, secret: true },
    { name: "SMTP_PASSWORD", description: "Password of the mail account (often a separate app password).", default: "", requiredInProduction: false, secret: true },
    { name: "MAIL_FROM", description: "Email address messages are sent from.", default: "", requiredInProduction: false, secret: false },
    { name: "WHATSAPP_PHONE_NUMBER_ID", description: "For automatic WhatsApp: the phone number ID from the business's Meta account. Empty means WhatsApp messages are sent by hand.", default: "", requiredInProduction: false, secret: false },
    { name: "WHATSAPP_TOKEN", description: "For automatic WhatsApp: the access token of the business's Meta account.", default: "", requiredInProduction: false, secret: true },
    { name: "WHATSAPP_API_VERSION", description: "Version of Meta's Graph API; check Meta's documentation when it is retired.", default: "v27.0", requiredInProduction: false, secret: false },
    { name: "WHATSAPP_API_URL", description: "Address of Meta's Graph API.", default: "https://graph.facebook.com", requiredInProduction: false, secret: false },
    { name: "MESSAGES_PER_ADDRESS_PER_DAY", description: "Most messages sent to one visitor's address or number in a day.", default: "10", requiredInProduction: false, secret: false },
  ],
  migrations: ["0001_messages.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/messages", label: "Messages", permission: "messages.send" }],
  async maintain(app) {
    // A wrong setting stops the website at start, not at the first message.
    mailServer(app);
    whatsappAccount(app);
    envNumber(app.config, "MESSAGES_PER_ADDRESS_PER_DAY", 1, 1000);
    await loadSettings(app);
    await recover(app);
  },
  work,
  messenger: {
    announce,
    async offers(app, source) {
      const settings = await loadSettings(app);
      const kinds = sources(app).find((m) => m.id === source)?.notices?.kinds ?? [];
      const used = (channel: "email" | "whatsapp") => kinds.some((k) => k.audience === "visitor" && !!kindOf(app, source, k.id) && channelsOf(settings, source, k)[channel]);
      return { email: !!mailServer(app) && used("email"), whatsapp: used("whatsapp") };
    },
  },
  routes: adminRoutes,
};
