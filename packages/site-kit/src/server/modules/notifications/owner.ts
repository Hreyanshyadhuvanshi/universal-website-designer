/**
 * Messages to the business itself, and the wording of WhatsApp templates, in the language of the
 * website. Their English lines come from the booking and store modules; the phrase tables of the
 * admin screens (../../staff) turn them into Hindi, Spanish or French, and a line without a phrase stays
 * English. Visitor messages are not touched here: they are written in the visitor's own language.
 */
import type { Notice, NoticeKind } from "../../contract";
import { staffPhrase } from "../../staff";

const line = (locale: string, text: string) => staffPhrase(locale, text) ?? text;

/** A message to the business with its fixed words in the website's language */
export function ownerNotice(kind: NoticeKind, notice: Notice): Notice {
  if (kind.audience !== "business") return notice;
  const at = notice.subject.indexOf(": ");
  const subject = at < 0 ? line(notice.locale, notice.subject) : `${line(notice.locale, notice.subject.slice(0, at))}: ${notice.subject.slice(at + 2)}`;
  return { ...notice, subject, text: notice.text.split("\n").map((one) => line(notice.locale, one)).join("\n"), values: notice.values.map((value) => line(notice.locale, value)) };
}

/** The wording to have approved by WhatsApp, in one language: the written one, else the phrase table, else English */
export const templateBody = (kind: NoticeKind, locale: string): string => kind.template.body[locale] ?? staffPhrase(locale, kind.template.body.en ?? "") ?? kind.template.body.en ?? "";
