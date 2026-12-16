/**
 * The arithmetic of an invoice, in whole numbers only: money in the smallest unit (cents, paise),
 * quantities in hundredths, tax rates in hundredths of a percent. The tax is worked out line by line
 * and rounded to the smallest unit, then added up, so that the printed lines always add to the total.
 * shortcut: prices are without tax and money has two decimals; prices that include tax and currencies
 * without decimals (such as the yen) are not handled.
 */
export const MAX_QTY = 10_000_000;
export const MAX_UNIT = 100_000_000;
export const MAX_RATE = 10_000;

export interface Line {
  description: string;
  /** hundredths: 150 is one and a half */
  qty: number;
  /** smallest unit of money, without tax */
  unit: number;
  /** hundredths of a percent: 1800 is 18% */
  rate: number;
}

/** Text such as "1,250.5" or "10" as hundredths, or null when it is not a number with at most two decimals. */
export function hundredths(text: string, most: number, least = 0): number | null {
  const clean = text.trim().replace(/,/g, "");
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  const value = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return value >= least && value <= most ? value : null;
}

// BigInt for the products, which can pass what a plain number holds exactly; the results are small again.
const divided = (product: bigint, by: bigint) => Number((product + by / 2n) / by);
export const lineNet = (line: Line) => divided(BigInt(line.qty) * BigInt(line.unit), 100n);
export const lineTax = (line: Line) => divided(BigInt(lineNet(line)) * BigInt(line.rate), 10_000n);

export function totals(lines: Line[]): { net: number; tax: number; total: number } {
  const net = lines.reduce((sum, l) => sum + lineNet(l), 0);
  const tax = lines.reduce((sum, l) => sum + lineTax(l), 0);
  return { net, tax, total: net + tax };
}

/** Hundredths as text that can be typed back into a form: 150 becomes "1.5". */
export const plain = (value: number) => (value % 100 === 0 ? String(value / 100) : (value / 100).toFixed(2).replace(/0$/, ""));
