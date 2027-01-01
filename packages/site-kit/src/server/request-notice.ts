/**
 * "A new request came in" for the modules that only collect requests (enquiries, consultations,
 * visits …). Tells the business, by email or WhatsApp, as set up in the notifications module.
 * Only the name and phone are put in the message; what the visitor wrote is read in the admin area.
 */
import type { AppContext } from "./app";
import type { Notice, NoticeSource } from "./contract";

export interface RequestNoticeSpec {
  /** The table of the requests; fixed in code, never from a visitor */
  table: string;
  /** SQL for the person's name, for example "name" or "student" */
  who?: string;
  /** English, for example "New consultation request from the website" */
  label: string;
  /** false when the table has no email column */
  email?: false;
  /** The admin list, for example "/admin/consultations"; a request is at its path plus "/id" */
  path: string;
  /** The statuses that mean the request is over; only such requests may be deleted when they get old */
  done: string[];
}

/** What a request module declares: its message to the business, and which requests may be cleared out when they are old */
export const requestParts = (spec: RequestNoticeSpec) => ({ notices: requestNotices(spec), requests: { table: spec.table, done: spec.done }, people: { table: spec.table, who: spec.who ?? "name", path: spec.path, email: spec.email } });

function requestNotices(spec: RequestNoticeSpec): NoticeSource {
  const row = (app: AppContext, ref: number) => app.db.get<{ who: string; phone: string }>(`SELECT ${spec.who ?? "name"} AS who, phone FROM ${spec.table} WHERE id = ?`, ref);
  const about = (ref: number, who: string) => ({ label: who, path: `${spec.path}/${ref}` });
  const id = spec.table.replace(/[^a-z0-9]/g, "_");
  return {
    kinds: [
      {
        id: "new",
        label: spec.label,
        audience: "business",
        defaults: { email: true, whatsapp: false },
        template: {
          name: `business_new_${id}`,
          body: {
            en: "New request from {{1}}, phone {{2}}. Open the admin area to see it.",
            hi: "नया अनुरोध: {{1}}, फ़ोन {{2}}। देखने के लिए एडमिन पन्ना खोलें।",
          },
        },
      },
    ],
    async compose(app, kind, ref): Promise<Notice | null> {
      const found = kind === "new" ? await row(app, ref) : undefined;
      if (!found) return null;
      const origin = app.config.publicOrigin;
      const lines = [spec.label, "", `Name: ${found.who}`, `Phone: ${found.phone}`];
      if (origin) lines.push("", `${origin}${spec.path}/${ref}`);
      return { email: "", phone: "", locale: app.website.current().locales.default, subject: `${spec.label}: ${found.who}`, text: lines.join("\n"), values: [found.who, found.phone], about: about(ref, found.who) };
    },
    async about(app, ref) {
      const found = await row(app, ref);
      return found ? about(ref, found.who) : null;
    },
  };
}
