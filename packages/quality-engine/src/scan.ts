/** Text scans used on both the generated website and the exported package. */
import { readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { listFiles } from "@uwe/engine/paths";

const TEXT = new Set([".sql", ".ts", ".tsx", ".js", ".mjs", ".json", ".html", ".css", ".md", ".txt", ".xml", ".toml", ".conf", ".yml", ".yaml", ".env", ".example", ".svg", ""]);

const SECRET_PATTERNS: [string, RegExp][] = [
  ["private key", /-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Anthropic or OpenAI key", /\bsk-(ant-)?[A-Za-z0-9_-]{24,}\b/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ["Razorpay live key", /\brzp_live_[A-Za-z0-9]{10,}\b/],
  ["Stripe live key", /\b(sk|rk)_live_[A-Za-z0-9]{10,}\b/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
  ["hard-coded password", /\b(password|passwd|secret|api[_-]?key)\b\s*[:=]\s*["'][^"'\s]{8,}["']/i],
];

const LOCAL_PATH = /(\b[A-Za-z]:\\{1,2}(Users|Universal-Website-Engine)\b|\b[A-Za-z]:\/(Users|Universal-Website-Engine)\b|\/home\/[a-z]+\/)/i;

export interface Finding {
  file: string;
  what: string;
}

export function scanTree(root: string, options: { skip?: string[]; forbidden?: [string, RegExp][] } = {}): { secrets: Finding[]; localPaths: Finding[]; forbidden: Finding[]; scanned: number } {
  const skip = new Set(options.skip ?? ["node_modules", "dist"]);
  const secrets: Finding[] = [];
  const localPaths: Finding[] = [];
  const forbidden: Finding[] = [];
  let scanned = 0;
  for (const file of listFiles(root, (n) => skip.has(n))) {
    const name = file.split("/").pop() as string;
    if (name === ".env" || /^\.env\.(local|production)$/.test(name)) secrets.push({ file, what: "environment file must not be shipped" });
    const full = join(root, file);
    if (!TEXT.has(extname(file).toLowerCase()) || statSync(full).size > 2_000_000) continue;
    const text = readFileSync(full, "utf8");
    scanned++;
    for (const [what, pattern] of SECRET_PATTERNS) if (pattern.test(text)) secrets.push({ file, what });
    if (LOCAL_PATH.test(text)) localPaths.push({ file, what: "absolute local path" });
    for (const [what, pattern] of options.forbidden ?? []) if (pattern.test(text)) forbidden.push({ file, what });
  }
  return { secrets, localPaths, forbidden, scanned };
}

export const describe = (findings: Finding[]) => findings.slice(0, 8).map((f) => `${f.file}: ${f.what}`).join("; ");
