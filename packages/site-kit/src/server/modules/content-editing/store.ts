/**
 * Edits made in the admin area are kept in the database, on top of content/site.json.
 * The delivered file is never rewritten. Every save is a new version that can be restored.
 */
import { parseSite, type SiteConfig } from "../../../schema";
import type { AppContext } from "../../app";
import type { Database } from "../../db";
import { digest } from "../../security";
import { type EditableSection, type Item, SECTIONS } from "./fields";

export interface Override {
  /** Fingerprint of the file's version of this part when it was first edited */
  base: string;
  items: Item[];
}
export type Overrides = Record<string, Override>;

export interface Revision {
  id: number;
  created_at: number;
  note: string;
  author: string | null;
}

const KEEP = 200;

export const fingerprint = (items: Item[]) => digest(JSON.stringify(items));

export async function latestOverrides(db: Database): Promise<Overrides> {
  const row = await db.get<{ overrides: string }>("SELECT overrides FROM content_revisions ORDER BY id DESC LIMIT 1");
  return row ? (JSON.parse(row.overrides) as Overrides) : {};
}

export function applyOverrides(base: SiteConfig, overrides: Overrides): SiteConfig {
  const site = structuredClone(base);
  for (const section of SECTIONS) {
    const override = overrides[section.key];
    if (override) section.write(site, structuredClone(override.items));
  }
  return parseSite(site);
}

/** True when content/site.json changed after this part was edited in the admin area. */
export const fileChanged = (base: SiteConfig, section: EditableSection, override: Override | undefined) => !!override && override.base !== fingerprint(section.read(base));

let queue: Promise<unknown> = Promise.resolve();

/** One change at a time, so that two saves cannot overwrite each other unnoticed. */
export function exclusively<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => {});
  return next;
}

/** Show the new content and record it. Nothing changes if either step fails. */
export async function saveRevision(app: AppContext, overrides: Overrides, userId: number, note: string): Promise<void> {
  const site = applyOverrides(app.website.base, overrides);
  const previous = app.website.current();
  app.website.publish(site);
  try {
    const result = await app.db.run("INSERT INTO content_revisions (created_at, user_id, note, overrides) VALUES (?, ?, ?, ?)", app.now(), userId, note, JSON.stringify(overrides));
    await app.db.run("DELETE FROM content_revisions WHERE id <= ?", result.lastId - KEEP);
  } catch (error) {
    app.website.publish(previous);
    throw error;
  }
  app.website.problem = "";
}

export async function restoreSaved(app: AppContext): Promise<void> {
  try {
    app.website.publish(applyOverrides(app.website.base, await latestOverrides(app.db)));
  } catch (error) {
    app.website.problem = "Changes saved in the admin area could not be applied to the current website file, so visitors see the file version. Nothing was deleted. Restore a version under Content, or ask your developer.";
    console.error(`Saved content could not be applied: ${(error as Error).message}`);
  }
}

export const history = (db: Database) =>
  db.all<Revision>("SELECT r.id, r.created_at, r.note, u.name AS author FROM content_revisions r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.id DESC LIMIT 30");

export async function revisionOverrides(db: Database, id: number): Promise<Overrides | null> {
  const row = await db.get<{ overrides: string }>("SELECT overrides FROM content_revisions WHERE id = ?", id);
  return row ? (JSON.parse(row.overrides) as Overrides) : null;
}
