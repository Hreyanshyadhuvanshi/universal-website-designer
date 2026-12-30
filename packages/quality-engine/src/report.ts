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

/** What a website does not have, for the NOT APPLICABLE lines; what it has is checked in the real-browser flow. */
export function absentFeatures(modules: string[] | undefined): string[] {
  const has = (...ids: string[]) => ids.some((id) => modules?.includes(id));
  const books = has("appointment-booking", "class-seats", "table-bookings", "room-bookings");
  const shop = has("online-store");
  return [
    ...(modules ? [] : ["Admin login and permissions", "Database migrations"]),
    // Every kind of booking brings the payments module with it, so only the cart is missing then.
    ...(books && shop ? [] : books ? ["Cart and checkout"] : shop ? ["Booking"] : ["Booking, cart, checkout and payments"]),
  ];
}

/** Checks that only a live website can settle. */
const DEPLOYMENT = /^(Canonical URLs|Public server|Enquiry form delivery|Email notification)/;

/** What is open, sorted by who has to deal with it. Changes no result and no blocker. */
export function gapSections(checks: Check[], needed: string[], agencyOwn: boolean): { title: string; items: string[] }[] {
  const open = (result: Result, deployment: boolean) =>
    checks.filter((c) => c.result === result && c.name !== "No missing information placeholders" && DEPLOYMENT.test(c.name) === deployment);
  const line = (c: Check) => `${c.name}: ${c.detail}`;
  return [
    { title: "Missing customer information (blocks delivery)", items: agencyOwn ? [] : needed },
    { title: "Missing agency information (blocks delivery)", items: agencyOwn ? needed : [] },
    { title: "Technical failures", items: open("FAIL", false).map(line) },
    { title: "Optional or advisory", items: open("WARNING", false).map(line) },
    { title: "Needed only at deployment", items: [...open("FAIL", true), ...open("WARNING", true), ...open("NOT TESTED", true)].map(line) },
    { title: "For a person to check", items: open("NOT TESTED", false).map(line) },
  ];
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
