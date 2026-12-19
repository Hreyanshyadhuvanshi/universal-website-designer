import type { RenderContext, SectionDef } from "../context";
import { sectionClass } from "../parts";
import type { CustomForm as Form, CustomFormField as Field } from "../schema";

const css = `
.customform .narrow{max-width:40rem}
.customform form{display:grid;gap:1rem}
.customform label,.customform legend{display:grid;gap:.35rem;font-weight:600;font-size:.95rem}
.customform fieldset{border:0;margin:0;padding:0;display:grid;gap:.5rem}
.customform .choice{display:flex;gap:.6rem;align-items:center;font-weight:400}
.customform input:not([type=radio],[type=checkbox]),.customform textarea{font:inherit;color:var(--text);background:var(--bg);border:1px solid var(--muted);border-radius:var(--radius);padding:.75rem .9rem;width:100%}
.customform [aria-invalid]{border:2px solid var(--link)}
.customform .field-error{font-weight:700;color:var(--text)}
.customform .field-error::before{content:"⚠ "}
`;

/** What the visitor typed, by field id: the text, or for choices the numbers of the options picked. */
export type FormValues = Record<string, string[]>;
export type FormErrors = Record<string, "required" | "invalid">;

const INPUT_TYPE = { text: "text", email: "email", phone: "tel", number: "text", date: "date" } as const;

function Control({ ctx, field, values }: { ctx: RenderContext; field: Field; values: string[] }) {
  const name = `f_${field.id}`;
  const label = ctx.t(field.label);
  if (field.kind === "longtext") {
    return (
      <label>
        {label}
        <textarea name={name} rows={4} required={field.required} maxLength={2000} defaultValue={values[0]} />
      </label>
    );
  }
  if (field.kind === "choice" || field.kind === "choices") {
    const radio = field.kind === "choice";
    return (
      <fieldset>
        <legend>{label}</legend>
        {field.options.map((option, i) => (
          <label key={ctx.t(option)} className="choice">
            <input type={radio ? "radio" : "checkbox"} name={name} value={i} required={radio && field.required && i === 0} defaultChecked={values.includes(String(i))} />
            {ctx.t(option)}
          </label>
        ))}
      </fieldset>
    );
  }
  if (field.kind === "yesno") {
    return (
      <fieldset>
        <legend>{label}</legend>
        <label className="choice">
          <input type="checkbox" name={name} value="yes" required={field.required} defaultChecked={values[0] === "yes"} />
          {ctx.ui("formYes")}
        </label>
      </fieldset>
    );
  }
  const type = INPUT_TYPE[field.kind];
  return (
    <label>
      {label}
      <input name={name} type={type} inputMode={field.kind === "number" ? "decimal" : undefined} required={field.required} maxLength={field.kind === "email" ? 254 : field.kind === "phone" || field.kind === "number" ? 20 : 200} defaultValue={values[0]} />
    </label>
  );
}

/** A form that the business defined itself. A dynamic website receives it, checks every answer against the definition and keeps it for staff. */
export function CustomFormView({ ctx, form, values = {}, errors = {} }: { ctx: RenderContext; form: Form; values?: FormValues; errors?: FormErrors }) {
  return (
    <form action={ctx.pathUrl("custom-form")} method="post">
      <input type="hidden" name="form" value={form.id} />
      <input type="hidden" name="locale" value={ctx.locale} />
      {/* A trap for automatic form fillers: hidden from people and from screen readers. */}
      <div className="sr-only" aria-hidden="true">
        <input name="company_url" tabIndex={-1} autoComplete="off" />
      </div>
      {form.fields.map((field) => (
        <div key={field.id}>
          <Control ctx={ctx} field={field} values={values[field.id] ?? []} />
          {errors[field.id] ? (
            <span className="field-error" role="alert">
              {ctx.ui(errors[field.id] === "required" ? "formRequired" : "formInvalid")}
            </span>
          ) : null}
        </div>
      ))}
      <button className="btn btn-solid" type="submit">
        {ctx.t(form.submit) || ctx.ui("send")}
      </button>
    </form>
  );
}

export const section: SectionDef = {
  type: "customform",
  version: "1.0.0",
  description: "A form with questions the business chose itself, kept for staff in the admin area; only for websites with a server.",
  variants: ["simple"],
  css,
  hasContent: (site, s) => Boolean(site.server?.modules.includes("custom-forms")) && site.customForms.some((f) => f.id === s.props.form),
  render(ctx, s) {
    const form = ctx.site.customForms.find((f) => f.id === s.props.form);
    if (!form) return null;
    return (
      <section className={sectionClass("customform", s)}>
        <div className="wrap narrow">
          <CustomFormView ctx={ctx} form={form} />
        </div>
      </section>
    );
  },
};
