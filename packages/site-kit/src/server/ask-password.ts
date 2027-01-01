import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/** Typed passwords are not shown. Without a keyboard, ADMIN_PASSWORD or one input line is used. */
export async function askPassword(twice = true): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  const terminal = !!process.stdin.isTTY;
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const reader = createInterface({ input: process.stdin, output: silent, terminal });
  const line = () => new Promise<string>((done) => reader.once("line", done));
  process.stdout.write("Password (not shown): ");
  const first = await line();
  if (terminal && twice) {
    process.stdout.write("\nSame password again: ");
    if ((await line()) !== first) throw new Error("The two passwords are different");
  }
  process.stdout.write("\n");
  reader.close();
  return first;
}
