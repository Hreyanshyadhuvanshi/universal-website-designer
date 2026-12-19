/** Checks what a visitor typed into a form against the questions of that form. Used by the server and by its tests. */
import { emailSchema, phoneSchema } from "../../../schema";
import type { CustomForm } from "../../../schema";
import { pick } from "../../../i18n";
import { noControls } from "../../security";

export interface Answer {
  id: string;
  label: string;
  value: string;
}
export type Problems = Record<string, "required" | "invalid">;
export interface Checked {
  answers: Answer[];
  problems: Problems;
  /** Exactly what was typed, to show the form again */
  values: Record<string, string[]>;
}

const isDate = (text: string) => {
  const [y, m, d] = text.split("-").map(Number) as [number, number, number];
  const at = new Date(Date.UTC(y, m - 1, d));
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && y >= 1900 && y <= 2200 && at.getUTCFullYear() === y && at.getUTCMonth() === m - 1 && at.getUTCDate() === d;
};
const goodEmail = (text: string) => text.length <= 254 && emailSchema.safeParse(text).success;
const goodPhone = (text: string) => phoneSchema.safeParse(text).success;

/** `get` returns what the visitor sent under a field's name; `main` is the website's main language, in which answers and questions are kept. */
export function checkAnswers(form: CustomForm, get: (name: string) => string[], main: string): Checked {
  const answers: Answer[] = [];
  const problems: Problems = {};
  const values: Record<string, string[]> = {};
  for (const field of form.fields) {
    const sent = get(`f_${field.id}`).map((v) => v.replace(/\r\n/g, "\n").slice(0, 4000));
    values[field.id] = sent;
    const first = (sent[0] ?? "").trim();
    let value = "";
    let ok = true;
    switch (field.kind) {
      case "text":
        value = first;
        ok = value.length <= 200 && noControls(value) && !/\n/.test(value);
        break;
      case "longtext":
        value = first;
        ok = value.length <= 2000 && noControls(value);
        break;
      case "email":
        value = first;
        ok = !value || goodEmail(value);
        break;
      case "phone":
        value = first;
        ok = !value || goodPhone(value);
        break;
      case "number":
        value = first.replace(",", ".");
        ok = !value || /^-?\d{1,12}(\.\d{1,4})?$/.test(value);
        break;
      case "date":
        value = first;
        ok = !value || isDate(value);
        break;
      case "choice":
      case "choices": {
        const picked = [...new Set(sent.map((v) => v.trim()).filter(Boolean))];
        const labels = picked.map((v) => (/^\d{1,3}$/.test(v) ? field.options[Number(v)] : undefined));
        ok = labels.every((l) => l !== undefined) && (field.kind === "choices" || picked.length <= 1);
        value = ok ? picked.map((v) => pick(field.options[Number(v)], main, main)).join("; ") : "";
        break;
      }
      case "yesno":
        ok = first === "" || first === "yes";
        value = first === "yes" ? "Yes" : "No";
        // "Required" means the box has to be ticked, as for a consent.
        if (field.required && first !== "yes") {
          problems[field.id] = "required";
          ok = true;
        }
        break;
    }
    if (!ok) problems[field.id] = "invalid";
    else if (field.required && !value && field.kind !== "yesno") problems[field.id] = "required";
    answers.push({ id: field.id, label: pick(field.label, main, main), value });
  }
  return { answers, problems, values };
}
