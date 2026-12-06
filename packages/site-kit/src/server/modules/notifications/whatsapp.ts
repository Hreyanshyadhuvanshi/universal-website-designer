/**
 * Automatic WhatsApp through Meta's official Cloud API, with the business's own account and
 * templates that WhatsApp has approved. Meta charges the business for delivered messages.
 */
import { digitsForWhatsApp } from "../../../context";
import { SendError } from "./smtp";

export interface WhatsAppAccount {
  url: string;
  version: string;
  phoneId: string;
  token: string;
}

export interface TemplateMessage {
  phone: string;
  template: string;
  language: string;
  values: string[];
}

interface Answer {
  messages?: { id?: string }[];
  error?: { message?: string; code?: number };
}

/** Success means WhatsApp accepted the message, not that it has arrived. */
export async function sendWhatsApp(account: WhatsAppAccount, message: TemplateMessage): Promise<string> {
  const body = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: `+${digitsForWhatsApp(message.phone)}`,
    type: "template",
    template: {
      name: message.template,
      language: { code: message.language },
      components: [{ type: "body", parameters: message.values.map((value) => ({ type: "text", text: value.replace(/\s+/g, " ").trim() || "-" })) }],
    },
  };
  let response: Response;
  try {
    response = await fetch(`${account.url}/${account.version}/${account.phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${account.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new SendError(`WhatsApp could not be reached: ${(error as Error).message}`);
  }
  const answer = (await response.json().catch(() => ({}))) as Answer;
  const id = answer.messages?.[0]?.id;
  if (response.ok && id) return id;
  const said = (answer.error?.message ?? "").split(account.token).join("…").slice(0, 200);
  // A wrong or expired token (401, 403, code 190) and a busy service can be put right.
  const permanent = response.status >= 400 && response.status < 500 && ![401, 403, 429].includes(response.status) && answer.error?.code !== 190;
  throw new SendError(`WhatsApp answered ${response.status}${said ? `: ${said}` : ""}`, permanent);
}
