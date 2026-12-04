/** Import business lists from CSV (Excel "Save as CSV") files. */

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const source = text.replace(/^﻿/, "");
  for (let i = 0; i < source.length; i++) {
    const ch = source[i] as string;
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (quoted) throw new Error("CSV has an unclosed quotation mark");
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (!header) return [];
  const keys = header.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

/**
 * Turn CSV rows into wizard lists. Columns: name, summary, description, price, duration,
 * category, capacity, features and documents (points separated by ";"), for products also availability,
 * options and code, and for properties purpose, type,
 * location, size, configuration, status and registration, and for pieces of work category,
 * when, location and video. A column such as name_hi supplies
 * the Hindi text of name.
 */
export function importList(kind: "services" | "products" | "faqs" | "properties" | "works", csv: string): Record<string, unknown>[] {
  const allowed = { services: ["name", "summary", "description", "price", "duration", "category", "capacity", "features", "documents"], products: ["name", "summary", "price", "category", "availability", "options", "code", "description", "features"], faqs: ["q", "a"], properties: ["name", "purpose", "type", "location", "price", "size", "configuration", "status", "summary", "description", "features", "registration"], works: ["name", "category", "when", "location", "summary", "description", "video"] }[kind];
  const key = allowed[0] as string;
  const rows = parseCsv(csv);
  if (rows.length && !(key in (rows[0] as object))) throw new Error(`CSV for ${kind} needs a "${key}" column`);
  const value = (column: string, cell: string) => (column === "features" || column === "documents" ? cell.split(";").map((p) => p.trim()).filter(Boolean).join("\n") : cell);
  return rows
    .filter((r) => r[key])
    .map((r) =>
      Object.fromEntries(
        allowed
          .filter((c) => r[c])
          .map((c) => [c, r[`${c}_hi`] ? { en: value(c, r[c] as string), hi: value(c, r[`${c}_hi`] as string) } : value(c, r[c] as string)]),
      ),
    );
}
