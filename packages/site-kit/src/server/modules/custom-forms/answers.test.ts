/** The checking of answers, kind by kind, with a form made for the purpose. */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { CustomForm } from "../../../schema";
import { checkAnswers } from "./answers";

const form = {
  id: "check",
  title: "Check",
  intro: "",
  submit: "",
  thanks: "",
  inNav: true,
  fields: [
    { id: "name", label: { en: "Name", hi: "नाम" }, kind: "text", required: true, options: [] },
    { id: "note", label: "Note", kind: "longtext", required: false, options: [] },
    { id: "mail", label: "Email", kind: "email", required: false, options: [] },
    { id: "tel", label: "Phone", kind: "phone", required: false, options: [] },
    { id: "age", label: "Age", kind: "number", required: false, options: [] },
    { id: "day", label: "Day", kind: "date", required: false, options: [] },
    { id: "kind", label: "Kind", kind: "choice", required: true, options: [{ en: "Dog", hi: "कुत्ता" }, "Cat"] },
    { id: "more", label: "More", kind: "choices", required: false, options: ["A", "B", "C"] },
    { id: "ok", label: "Agree", kind: "yesno", required: true, options: [] },
  ],
} satisfies CustomForm;

const check = (sent: Record<string, string[]>) => checkAnswers(form, (name) => sent[name] ?? [], "en");
const good = { f_name: ["  Test Visitor "], f_kind: ["0"], f_ok: ["yes"] };

describe("answers to a form", () => {
  test("a complete form is accepted, trimmed, and kept with the questions as they were asked", () => {
    const { answers, problems } = check({ ...good, f_note: ["Line one\r\nLine two"], f_mail: ["a@example.test"], f_tel: ["+91 00000 00000"], f_age: ["12,5"], f_day: ["2026-02-28"], f_more: ["2", "0"] });
    assert.deepEqual(problems, {});
    const by = Object.fromEntries(answers.map((a) => [a.id, a.value]));
    assert.deepEqual(by, { name: "Test Visitor", note: "Line one\nLine two", mail: "a@example.test", tel: "+91 00000 00000", age: "12.5", day: "2026-02-28", kind: "Dog", more: "C; A", ok: "Yes" });
    assert.equal(answers[0]?.label, "Name");
  });

  test("required questions need an answer, and a required yes or no needs the box ticked", () => {
    assert.deepEqual(check({ f_name: ["   "], f_ok: [] }).problems, { name: "required", kind: "required", ok: "required" });
    assert.equal(check({ ...good, f_ok: [] }).problems.ok, "required");
  });

  test("a wrong answer is named, and what was typed is given back", () => {
    const sent = { ...good, f_mail: ["not-an-address"], f_tel: ["abc"], f_age: ["twelve"], f_day: ["2026-02-30"], f_kind: ["7"], f_more: ["1", "9"], f_note: ["x".repeat(2001)] };
    const { problems, values } = check(sent);
    assert.deepEqual(problems, { note: "invalid", mail: "invalid", tel: "invalid", age: "invalid", day: "invalid", kind: "invalid", more: "invalid" });
    assert.deepEqual(values.mail, ["not-an-address"]);
  });

  test("a single-choice question takes one option only, and control characters are refused", () => {
    assert.equal(check({ ...good, f_kind: ["0", "1"] }).problems.kind, "invalid");
    assert.equal(check({ ...good, f_name: ["a\u0000b"] }).problems.name, "invalid");
    assert.equal(check({ ...good, f_name: ["two\nlines"] }).problems.name, "invalid");
    assert.equal(check({ ...good, f_name: ["x".repeat(201)] }).problems.name, "invalid");
  });

  test("optional questions may stay empty", () => {
    const { answers, problems } = check(good);
    assert.deepEqual(problems, {});
    assert.equal(answers.find((a) => a.id === "mail")?.value, "");
    assert.equal(answers.find((a) => a.id === "more")?.value, "");
  });
});
