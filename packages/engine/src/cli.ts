/** Command line interface: npm run uwe -- <command> */
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { exportProject } from "@uwe/export-engine";
import { runQc } from "@uwe/quality-engine";
import { startStaticServer } from "@uwe/site-kit/node/serve";
import { askPassword } from "@uwe/site-kit/server/ask-password";
import { startDynamicPreview } from "./dynamic-preview";
import { checkLive } from "./live";
import { savedLockKey, setBackupPassword } from "./lock";
import { readJson } from "./paths";
import { approve, backupAll, backupProject, buildPreview, copiesIn, createProject, generate, getSite, listBackups, listProjects, metrics, previewDir, recoverAll, restoreBackup, setArchived } from "./project";
import { componentCatalogue, loadIndustries, loadModules, loadTemplates } from "./registries";
import { fetchBackups, listCopies, openBackup, setServer } from "./server-backups";

const HELP = `Usage: npm run uwe -- <command>
  new --file <details.json>        create a customer project
  generate <id> [--overwrite]      generate the website
  preview <id> [--port 4321]       build and serve locally (dynamic: server with a temporary database)
  qc <id>                          run quality control
  approve <id> --by "<name>"       record human approval of the checked version
  export <id> [--draft]            create and verify the delivery ZIP
  backup <id> | backups <id> | restore <id> --file <name>
  backup-all --to <folder>         back up every project and copy the backups there
  recover --from <folder>          on a new PC: bring back the projects from those copies
  server <id> --address <user@host[:port]>   remember where the website of this customer runs
  check-live [id]                  do the published websites answer, and is their certificate valid
  backup-password                  choose the password that locks the copies (live databases, backup-all)
  fetch-backups [id]               copy the newest database backup from the servers of live websites
  open-backup <id> --to <file.db> [--file <name>]   unlock a copy (the newest) to restore it
  archive <id> | unarchive <id>
  list | metrics | industries | templates | modules | components`;

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { file: { type: "string" }, by: { type: "string" }, port: { type: "string" }, draft: { type: "boolean" }, overwrite: { type: "boolean" }, to: { type: "string" }, from: { type: "string" }, address: { type: "string" } } });
  const [command, id = ""] = positionals;
  const need = (value: string | undefined, what: string) => {
    if (!value) throw new Error(`Missing ${what}.\n${HELP}`);
    return value;
  };
  switch (command) {
    case "new": {
      const file = resolve(need(values.file, "--file"));
      const record = createProject(readJson(file), { importFrom: dirname(file) });
      console.log(`Created ${record.id} (${record.businessName})`);
      break;
    }
    case "generate": {
      const record = await generate(need(id, "project id"), { overwrite: values.overwrite });
      console.log(`Generated ${record.id} in ${record.timings.generationMs} ms`);
      for (const note of record.generated?.notes ?? []) console.log(`  note: ${note}`);
      break;
    }
    case "preview": {
      if (getSite(need(id, "project id")).server) {
        const preview = await startDynamicPreview(id, Number(values.port ?? 4321));
        console.log(`Preview of ${id}: ${preview.url}  (Ctrl+C to stop)`);
        console.log(`Admin area: ${preview.url}admin`);
        console.log(`Temporary sign-in, valid only for this preview: ${preview.email} / ${preview.password}`);
        console.log("Enquiries and changes made here are deleted when the preview stops.");
        process.once("SIGINT", () => void preview.close().then(() => process.exit(0)));
        break;
      }
      buildPreview(id, "/");
      const { url } = await startStaticServer(previewDir(id), Number(values.port ?? 4321));
      console.log(`Preview of ${id}: ${url}  (Ctrl+C to stop)`);
      break;
    }
    case "qc": {
      const report = await runQc(need(id, "project id"));
      for (const c of report.checks) console.log(`${c.result.padEnd(14)} ${c.name}${c.result === "PASS" ? "" : ` — ${c.detail}`}`);
      for (const g of report.gaps) console.log(`${g.title}: ${g.items.length || "none"}`);
      console.log(`Delivery ready (automated): ${report.deliveryReady ? "YES" : "NO"}`);
      if (!report.deliveryReady) process.exitCode = 2;
      break;
    }
    case "approve": {
      approve(need(id, "project id"), need(values.by, "--by"));
      console.log("Approval recorded");
      break;
    }
    case "export": {
      const result = await exportProject(need(id, "project id"), { draft: values.draft });
      for (const c of result.checks) console.log(`${c.result.padEnd(14)} ${c.name} — ${c.detail}`);
      console.log(`${result.verified ? "Verified" : "FAILED"}: ${result.zip} (${(result.durationMs / 1000).toFixed(1)} s)`);
      if (!result.verified) process.exitCode = 2;
      break;
    }
    case "backup":
      console.log(backupProject(need(id, "project id")));
      break;
    case "backup-all": {
      const copies = backupAll(resolve(need(values.to, "--to")));
      console.log(`${copies.length} projects backed up and copied to ${resolve(values.to!)}`);
      if (!savedLockKey()) console.log("WARNING: the copies are not locked. Choose a password first: npm run uwe -- backup-password");
      break;
    }
    case "recover": {
      const from = resolve(need(values.from, "--from"));
      const password = copiesIn(from).some((c) => c.file.endsWith(".locked")) ? await askPassword(false) : "";
      const all = recoverAll(from, password);
      for (const r of all) console.log(`${r.id}  ${r.result}${r.error ? `: ${r.error}` : ""}`);
      if (!all.length) throw new Error("There are no copies made by backup-all in this folder");
      if (all.some((r) => r.error)) process.exitCode = 2;
      break;
    }
    case "check-live": {
      const all = await checkLive(id || undefined);
      if (!all.length) console.log("No website has a published address yet.");
      for (const r of all) console.log(`${r.result.padEnd(8)}${r.id}  ${r.url}  ${r.detail}`);
      if (all.some((r) => r.result !== "PASS")) process.exitCode = 2;
      break;
    }
    case "backups":
      console.log(listBackups(need(id, "project id")).join("\n") || "no backups");
      break;
    case "restore":
      restoreBackup(need(id, "project id"), need(values.file, "--file"));
      console.log("Restored");
      break;
    case "server":
      setServer(need(id, "project id"), need(values.address, "--address"));
      console.log("Saved");
      break;
    case "backup-password":
      console.log("Without this password nobody can open the copies. Write it down in two safe places, not on this computer.");
      setBackupPassword(await askPassword());
      console.log("Saved. Copies made before still need the password they were made with.");
      break;
    case "open-backup": {
      const to = resolve(need(values.to, "--to"));
      if (!listCopies(need(id, "project id")).length) throw new Error(`There is no copy of ${id}`);
      const name = openBackup(id, to, await askPassword(false), values.file);
      console.log(`Opened ${name}: ${to}\nThis file is not locked. Delete it and its .sha256 file when the website is restored.`);
      break;
    }
    case "fetch-backups": {
      const all = await fetchBackups(id || undefined);
      if (!all.length) console.log("No website has a server yet; use the server command first.");
      for (const { id: project, fetched: f, error } of all) {
        if (f) console.log(`${f.tooOld ? "WARNING" : "OK     "} ${project}  ${f.isNew ? "copied" : "already here"}: ${f.file} (made ${f.hours} hours ago)${f.tooOld ? " - the nightly backup on the server does not work" : ""}`);
        else console.log(`FAIL    ${project}  ${error}`);
      }
      if (all.some((x) => x.error || x.fetched?.tooOld)) process.exitCode = 2;
      break;
    }
    case "archive":
    case "unarchive":
      setArchived(need(id, "project id"), command === "archive");
      console.log("Done");
      break;
    case "list":
      for (const p of listProjects()) console.log(`${p.id}  ${p.status.padEnd(10)} ${p.businessName}${p.archived ? " (archived)" : ""}`);
      break;
    case "metrics":
      console.log(metrics());
      break;
    case "industries":
      for (const i of loadIndustries()) console.log(`${i.id.padEnd(24)} ${i.category}`);
      break;
    case "templates":
      for (const t of loadTemplates()) console.log(`${t.id.padEnd(20)} ${t.name} — ${t.description}`);
      break;
    case "modules":
      for (const m of loadModules()) console.log(`${m.id.padEnd(22)} ${m.status.padEnd(10)} phase ${m.phase}`);
      break;
    case "components":
      for (const c of componentCatalogue()) console.log(`${c.type.padEnd(14)} ${c.variants.join(", ")}`);
      break;
    default:
      console.log(HELP);
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
