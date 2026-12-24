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

/**
 * Pictures cannot be edited here, so a saved part takes them from the current website file. A saved
 * picture name that the file no longer has would otherwise make every saved edit unusable.
 */
function withFilePictures(items: Item[], file: Item[], site: SiteConfig): Item[] {
  const key = (item: Item) => JSON.stringify(item.id ?? item.name ?? null);
  const current = new Map(file.map((item) => [key(item), item]));
  const known = (picture: unknown) => Boolean(site.assets[String(picture)]);
  for (const item of items) {
    const match = current.get(key(item));
    if ("image" in item) item.image = match ? (match.image ?? "") : known(item.image) ? item.image : "";
    if (Array.isArray(item.photos)) item.photos = match ? (match.photos ?? []) : item.photos.filter(known);
  }
  return items;
}

/**
 * The file with the saved parts on top. A saved part that no longer fits the file is left out and
 * reported to `skipped`; it stays in the database, and the other parts are still shown.
 */
export function applyOverrides(base: SiteConfig, overrides: Overrides, skipped: (label: string, key: string, reason: string) => void = () => {}): SiteConfig {
  let site = parseSite(structuredClone(base));
  for (const section of SECTIONS) {
    const override = overrides[section.key];
    if (!override) continue;
    try {
      const next = structuredClone(site);
      section.write(next, withFilePictures(structuredClone(override.items), section.read(base), base));
      site = parseSite(next);
    } catch (error) {
      skipped(section.label, section.key, (error as Error).message);
    }
  }
  return site;
}

const problemText = (parts: string[]) =>
  `Changes saved in the admin area for ${parts.join(", ")} could not be applied to the current website file, so visitors see the file version of ${parts.length > 1 ? "those parts" : "that part"}. Nothing was deleted. Choose "Use the file version" there, restore an earlier version under Content, or ask your developer.`;

/** Applies what fits and says which parts did not. */
function fitted(base: SiteConfig, overrides: Overrides): { site: SiteConfig; keys: string[]; problem: string } {
  const labels: string[] = [];
  const keys: string[] = [];
  const site = applyOverrides(base, overrides, (label, key, reason) => {
    labels.push(label);
    keys.push(key);
    console.error(`Saved content for ${label} could not be applied: ${reason}`);
  });
  return { site, keys, problem: labels.length ? problemText(labels) : "" };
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
export async function saveRevision(app: AppContext, overrides: Overrides, userId: number, note: string, changed?: string): Promise<void> {
  const { site, keys, problem } = fitted(app.website.base, overrides);
  // The part being saved must fit; so must everything in a version that is put back as a whole.
  if (changed ? keys.includes(changed) : keys.length) throw new Error(problem);
  const previous = app.website.current();
  app.website.publish(site);
  try {
    const result = await app.db.run("INSERT INTO content_revisions (created_at, user_id, note, overrides) VALUES (?, ?, ?, ?)", app.now(), userId, note, JSON.stringify(overrides));
    await app.db.run("DELETE FROM content_revisions WHERE id <= ?", result.lastId - KEEP);
  } catch (error) {
    app.website.publish(previous);
    throw error;
  }
  app.website.problem = problem;
}

export async function restoreSaved(app: AppContext): Promise<void> {
  const { site, problem } = fitted(app.website.base, await latestOverrides(app.db));
  app.website.publish(site);
  app.website.problem = problem;
}

export const history = (db: Database) =>
  db.all<Revision>("SELECT r.id, r.created_at, r.note, u.name AS author FROM content_revisions r LEFT JOIN users u ON u.id = r.user_id ORDER BY r.id DESC LIMIT 30");

export async function revisionOverrides(db: Database, id: number): Promise<Overrides | null> {
  const row = await db.get<{ overrides: string }>("SELECT overrides FROM content_revisions WHERE id = ?", id);
  return row ? (JSON.parse(row.overrides) as Overrides) : null;
}
