export type Result = "PASS" | "FAIL" | "WARNING" | "NOT TESTED" | "NOT APPLICABLE";

export interface Check {
  area: "Technical" | "Functional" | "Visual" | "SEO" | "Accessibility" | "Performance" | "Security" | "Content" | "Export";
  name: string;
  result: Result;
  /** A failing critical check blocks delivery. */
  critical: boolean;
  detail: string;
}

export function summarise(checks: Check[]) {
  const counts: Record<Result, number> = { PASS: 0, FAIL: 0, WARNING: 0, "NOT TESTED": 0, "NOT APPLICABLE": 0 };
  for (const c of checks) counts[c.result]++;
  const blockers = checks.filter((c) => c.critical && (c.result === "FAIL" || c.result === "NOT TESTED"));
  return { counts, blockers, deliveryReady: blockers.length === 0 };
}

export function reportMarkdown(title: string, checks: Check[], facts: string[] = []): string {
  const { counts, blockers, deliveryReady } = summarise(checks);
  const cell = (v: string) => v.replace(/\|/g, "\\|").replace(/\n/g, " ");
  return [
    `# ${title}`,
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    `**Delivery ready: ${deliveryReady ? "YES (automated checks)" : "NO"}**`,
    "",
    Object.entries(counts)
      .map(([k, v]) => `${k}: ${v}`)
      .join(" · "),
    "",
    ...(blockers.length ? ["## Blocking problems", "", ...blockers.map((b) => `- ${b.name}: ${b.detail}`), ""] : []),
    ...facts,
    ...(facts.length ? [""] : []),
    "| Area | Check | Result | Critical | Detail |",
    "|---|---|---|---|---|",
    ...checks.map((c) => `| ${c.area} | ${cell(c.name)} | ${c.result} | ${c.critical ? "yes" : "no"} | ${cell(c.detail)} |`),
    "",
    "Automated checks do not replace a human visual and content review.",
    "",
  ].join("\n");
}
