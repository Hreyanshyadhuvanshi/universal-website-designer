/**
 * Commands of a dynamic website, run from the project folder:
 * serve, migrate, create-user, set-password, enable-user, disable-user, list-users,
 * backup, restore, export-content.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { parseArgs } from "node:util";
import { registry } from "../sections/index";
import { parseSite } from "../schema";
import { createUser, findUser, listUsers, setActive, setPassword } from "./accounts";
import { createApp } from "./app";
import { loadConfig } from "./config";
import type { ServerModule } from "./contract";
import { openSqlite } from "./db";
import { migrate } from "./migrate";
import { serverModules } from "./modules/index";
import { checksum, restoreDatabase } from "./restore";
import { openWebsite } from "./website";

const HELP = `Commands:
  serve                                  start the website
  migrate                                create or update the database tables
  create-user --email E --name N [--role owner|manager|employee]
  set-password --email E                 also signs that account out everywhere
  disable-user --email E | enable-user --email E
  list-users
  backup [--to FILE]                     consistent copy of the database
  restore --from FILE                    put a backup back (stop the website first; the old database is kept in backups/)
  export-content --to FILE               current content, including admin edits`;

/** Typed passwords are not shown. Without a keyboard, ADMIN_PASSWORD or one input line is used. */
async function askPassword(): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  const terminal = !!process.stdin.isTTY;
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const reader = createInterface({ input: process.stdin, output: silent, terminal });
  const line = () => new Promise<string>((done) => reader.once("line", done));
  process.stdout.write("Password (not shown): ");
  const first = await line();
  if (terminal) {
    process.stdout.write("\nSame password again: ");
    if ((await line()) !== first) throw new Error("The two passwords are different");
  }
  process.stdout.write("\n");
  reader.close();
  return first;
}

export async function run(argv: string[], root = process.cwd()): Promise<void> {
  const { positionals, values } = parseArgs({ args: argv, allowPositionals: true, options: { email: { type: "string" }, name: { type: "string" }, role: { type: "string" }, to: { type: "string" }, from: { type: "string" } } });
  const command = positionals[0] ?? "";
  const envFile = join(root, ".env");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const site = parseSite(JSON.parse(readFileSync(join(root, "content", "site.json"), "utf8")));
  const modules = (site.server?.modules ?? []).map((id): ServerModule => {
    const found = serverModules[id];
    if (!found) throw new Error(`The website needs the module "${id}", which is not part of this project`);
    return found;
  });
  if (!modules.length) throw new Error("content/site.json has no server modules; this is a static website");
  const config = loadConfig(process.env, modules, root);
  if (command === "restore") {
    if (!values.from) throw new Error(`Missing --from\n${HELP}`);
    const safety = await restoreDatabase(config.databaseFile, resolve(root, values.from), join(root, "backups"));
    console.log(`Database restored from ${values.from}.${safety ? ` The database that was replaced is kept at ${safety}.` : ""}\nNow run the migrate command, then start the website.`);
    return;
  }
  const db = openSqlite(config.databaseFile);
  const need = (value: string | undefined, what: string) => {
    if (!value) throw new Error(`Missing --${what}\n${HELP}`);
    return value;
  };
  const account = async () => {
    const user = await findUser(db, need(values.email, "email"));
    if (!user) throw new Error("No account has that email address");
    return user;
  };

  if (command === "serve") {
    const { server } = await createApp({ siteDir: root, registry, modules, db, config });
    if (!(await listUsers(db)).length) console.warn("No account exists yet: create one with the create-user command.");
    await new Promise<void>((done, fail) => {
      server.once("error", fail);
      server.listen(config.port, config.host, done);
    });
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : config.port;
    console.log(`Website: http://${config.host}:${port}/${config.publicOrigin ? ` (public address ${config.publicOrigin})` : " (local use only)"}`);
    const stop = () => {
      server.close(() => void db.close().then(() => process.exit(0)));
      setTimeout(() => process.exit(0), 5000).unref();
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    return;
  }

  try {
    if (command === "migrate") {
      const done = await migrate(db, modules);
      console.log(done.length ? `Applied: ${done.join(", ")}` : "The database is already up to date.");
    } else if (command === "create-user") {
      const email = need(values.email, "email");
      const name = need(values.name, "name");
      await createUser(db, { email, name, role: values.role ?? "owner", password: await askPassword() });
      console.log("Account created.");
    } else if (command === "set-password") {
      const user = await account();
      await setPassword(db, user.id, await askPassword());
      console.log("Password changed; the account was signed out everywhere.");
    } else if (command === "disable-user" || command === "enable-user") {
      await setActive(db, (await account()).id, command === "enable-user");
      console.log("Done.");
    } else if (command === "list-users") {
      for (const u of await listUsers(db)) console.log(`${u.email}\t${u.name}\t${u.role}\t${u.active ? "active" : "disabled"}`);
    } else if (command === "backup") {
      const target = resolve(root, values.to ?? join("backups", `site-${new Date().toISOString().replace(/[:.]/g, "-")}.db`));
      if (existsSync(target)) throw new Error("The backup file already exists");
      await db.backupTo(target);
      writeFileSync(`${target}.sha256`, `${checksum(target)}\n`);
      console.log(`Backup written: ${target}`);
    } else if (command === "export-content") {
      const target = resolve(root, need(values.to, "to"));
      if (existsSync(target)) throw new Error("The target file already exists; choose a new name");
      let edited = openWebsite(root, registry).base;
      for (const module of modules) edited = (await module.currentContent?.(edited, db)) ?? edited;
      writeFileSync(target, `${JSON.stringify(edited, null, 2)}\n`);
      console.log(`Content written: ${target}`);
    } else {
      throw new Error(HELP);
    }
  } finally {
    await db.close();
  }
}

run(process.argv.slice(2)).catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
