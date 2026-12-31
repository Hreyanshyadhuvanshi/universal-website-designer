/** Admin screens for editing the website's text and lists. */
import { dateFormat } from "../../../formats";
import { LOCALE_NAMES } from "../../../i18n";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import type { Route, ServerModule } from "../../contract";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { adminPage, Csrf, Notice } from "../../views";
import { type EditableSection, type Field, fieldsOf, inputName, isLocalised, type Item, maxItems, readSubmitted, SECTIONS, sectionsFor, shown } from "./fields";
import { applyOverrides, exclusively, fileChanged, fingerprint, history, latestOverrides, restoreSaved, revisionOverrides, saveRevision } from "./store";

const PERMISSION = "content.edit";
const FORM_LIMIT = 512 * 1024;

function sectionOf(app: AppContext, key: string): EditableSection {
  const section = sectionsFor(app.website.base).find((s) => s.key === key);
  if (!section) throw new HttpError(404, "This website has no such part");
  return section;
}

function Inputs({ app, field, row, item, form }: { app: AppContext; field: Field; row: number; item: Item | undefined; form: URLSearchParams | null }) {
  const site = app.website.current();
  const locales = isLocalised(field) ? site.locales.list : [""];
  return (
    <div className={locales.length > 1 ? "pair" : undefined}>
      {locales.map((locale) => {
        const name = inputName(row, field, locale);
        const stored = locale ? shown(item?.[field.key], locale, site) : String(item?.[field.key] ?? "");
        const value = form ? (form.get(name) ?? "") : stored;
        const label = `${field.label}${field.required ? " *" : ""}${locales.length > 1 ? ` (${LOCALE_NAMES[locale] ?? locale})` : ""}`;
        return (
          // biome-ignore lint/a11y/noLabelWithoutControl: the control is the conditional child
          <label key={name} lang={locale || undefined}>
            {label}
            {field.kind === "choice" ? (
              <select name={name} defaultValue={value}>
                {field.options?.map(([option, shownAs]) => (
                  <option key={option} value={option}>
                    {shownAs}
                  </option>
                ))}
              </select>
            ) : field.kind === "long" ? (
              <textarea name={name} rows={3} defaultValue={value} />
            ) : (
              <input name={name} type={field.kind === "email" ? "email" : "text"} defaultValue={value} />
            )}
          </label>
        );
      })}
    </div>
  );
}

async function editor(request: AppRequest, app: AppContext, section: EditableSection, options: { status?: number; errors?: string[]; form?: URLSearchParams } = {}): Promise<AppResponse> {
  const session = request.session!;
  const items = section.read(app.website.current());
  const override = (await latestOverrides(app.db))[section.key];
  const form = options.form ?? null;
  const rows = form ? Math.min(Number(form.get("rows")) || 0, maxItems(section) + 1) : section.fixed ? items.length : section.list ? items.length + 1 : 1;
  const group = form?.get("group") ?? request.query.get("group") ?? "";
  const site = app.website.current();
  const reset = override ? (
    <form method="post" action={`/admin/content/${section.key}/reset`} className="panel">
      <Csrf token={session.csrf} />
      <label className="check">
        <input type="checkbox" name="confirm" value="yes" required /> Discard the admin version of this part and show the website file again
      </label>
      <button type="submit" className="quiet">
        Use the file version
      </button>
    </form>
  ) : null;
  if (section.groupOf && section.groups && !group) {
    return adminPage(app, request, {
      title: section.label,
      main: (
        <>
          <p>
            <a href="/admin/content">← All content</a>
          </p>
          {request.query.has("saved") ? <Notice kind="ok">Saved. The website now shows this version.</Notice> : null}
          <p>Choose a page. You change the words only; the layout and pictures stay as they are.</p>
          <p className="hint">The big heading at the top of the home page comes from Business details.</p>
          <ul className="tiles">
            {section.groups(site).map((g) => (
              <li key={g.id}>
                <a href={`/admin/content/${section.key}?group=${encodeURIComponent(g.id)}`}>{g.label ?? g.name}</a>
              </li>
            ))}
          </ul>
          {reset}
        </>
      ),
    });
  }
  return adminPage(app, request, {
    title: section.label,
    status: options.status,
    main: (
      <>
        <p>
          <a href={section.groupOf ? `/admin/content/${section.key}` : "/admin/content"}>{section.groupOf ? `← ${section.label}` : "← All content"}</a>
        </p>
        {request.query.has("saved") ? <Notice kind="ok">Saved. The website now shows this version.</Notice> : null}
        {options.errors?.length ? (
          <Notice kind="error">
            Not saved. {options.errors.slice(0, 8).join(". ")}.
          </Notice>
        ) : null}
        {fileChanged(app.website.base, section, override) ? <Notice kind="warn">The website file was updated after this part was edited here. Your admin version is still shown. Check it, or use the file version below.</Notice> : null}
        <form method="post" action={`/admin/content/${section.key}`}>
          <Csrf token={session.csrf} />
          <input type="hidden" name="version" value={form?.get("version") ?? fingerprint(items)} />
          <input type="hidden" name="rows" value={rows} />
          <input type="hidden" name="group" value={group} />
          {Array.from({ length: rows }, (_, row) => {
            const item = section.list ? items[row] : items[0];
            if (section.groupOf && (!item || section.groupOf(item) !== group)) return null;
            const isNew = section.list && row >= items.length;
            const where = item && section.describe ? section.describe(item, site) : undefined;
            return (
              <fieldset key={row}>
                {section.groupOf ? <input type="hidden" name={`i${row}.shown`} value="1" /> : null}
                <legend>{where ? where.parts.flatMap((part, i) => (i ? [" › ", <span key={part}>{part}</span>] : [<span key={part}>{part}</span>])) : !section.list ? section.label : isNew ? "Add a new entry (optional)" : `Entry ${row + 1}`}</legend>
                {fieldsOf(section, item).map((field) => (
                  <Inputs key={field.key} app={app} field={field} row={row} item={item} form={form} />
                ))}
                {section.list && !section.fixed && !isNew ? (
                  <label className="check">
                    <input type="checkbox" name={`i${row}.remove`} value="yes" defaultChecked={form?.get(`i${row}.remove`) === "yes"} /> Remove this entry
                  </label>
                ) : null}
              </fieldset>
            );
          })}
          <p className="hint">Only publish facts that are true. Saving changes the live website immediately; earlier versions can be restored.</p>
          <button type="submit">Save and publish</button>
        </form>
        {reset}
      </>
    ),
  });
}

async function save(request: AppRequest, app: AppContext, key: string): Promise<AppResponse> {
  const section = sectionOf(app, key);
  return exclusively(async () => {
    const current = section.read(app.website.current());
    const refuse = (status: number, errors: string[]) => editor(request, app, section, { status, errors, form: request.form });
    if (request.form.get("version") !== fingerprint(current)) {
      return refuse(409, ["This part was changed in another window after you opened the form. Your text is still in the form: copy what you need, then open the page again"]);
    }
    const { items, errors } = readSubmitted(request.form, section, current, app.website.current());
    if (errors.length) return refuse(400, errors);
    const base = app.website.base;
    const overrides = { ...(await latestOverrides(app.db)), [section.key]: { base: fingerprint(section.read(base)), items: section.compact ? section.compact(items, section.read(base)) : items } };
    try {
      const unfit: string[] = [];
      const next = applyOverrides(base, overrides, (_label, key, reason) => key === section.key && unfit.push(reason));
      if (unfit.length) return refuse(400, unfit);
      if (fingerprint(section.read(next)) !== fingerprint(current)) {
        await saveRevision(app, overrides, request.session!.user.id, `edited ${section.label}`, section.key);
        await audit(app.db, request.session!.user.id, "content.saved", section.key, app.now());
      }
    } catch (error) {
      return refuse(400, [(error as Error).message.replace(/\s+/g, " ")]);
    }
    return redirect(`/admin/content/${section.key}?saved=1${request.form.get("group") ? `&group=${encodeURIComponent(request.form.get("group") ?? "")}` : ""}`);
  });
}

async function replace(app: AppContext, overrides: Awaited<ReturnType<typeof latestOverrides>>, userId: number, note: string): Promise<void> {
  try {
    await saveRevision(app, overrides, userId, note);
  } catch (error) {
    throw new HttpError(409, `That version cannot be shown with the current website file: ${(error as Error).message}`);
  }
  await audit(app.db, userId, "content.restored", note, app.now());
}

function confirmed(request: AppRequest): void {
  if (request.form.get("confirm") !== "yes") throw new HttpError(400, "Tick the box to confirm");
}

const sectionRoutes = SECTIONS.flatMap((s): Route[] => [
  { method: "GET", path: `/admin/content/${s.key}`, access: PERMISSION, csrf: "none", description: `Edit form: ${s.label}`, handler: (request, app) => editor(request, app, sectionOf(app, s.key)) },
  { method: "POST", path: `/admin/content/${s.key}`, access: PERMISSION, csrf: "session", maxBody: s.maxItems ? FORM_LIMIT * 4 : FORM_LIMIT, description: `Save: ${s.label}`, handler: (request, app) => save(request, app, s.key) },
  {
    method: "POST",
    path: `/admin/content/${s.key}/reset`,
    access: PERMISSION,
    csrf: "session",
    description: `Return to the file version: ${s.label}`,
    handler(request, app) {
      confirmed(request);
      sectionOf(app, s.key);
      return exclusively(async () => {
        const overrides = await latestOverrides(app.db);
        delete overrides[s.key];
        await replace(app, overrides, request.session!.user.id, `file version of ${s.label}`);
        return redirect(`/admin/content/${s.key}?saved=1`);
      });
    },
  },
]);

export const contentEditing: ServerModule = {
  id: "content-editing",
  version: "1.0.0",
  tables: ["content_revisions"],
  permissions: [{ id: PERMISSION, description: "Change the website's text and lists", roles: ["owner", "manager"] }],
  envVars: [],
  migrations: ["0001_content.sql"],
  migrationsDir: new URL("./migrations/", import.meta.url),
  adminLinks: [{ path: "/admin/content", label: "Content", permission: PERMISSION }],
  maintain: restoreSaved,
  currentContent: async (base, db) => applyOverrides(base, await latestOverrides(db)),
  routes: [
    {
      method: "GET",
      path: "/admin/content",
      access: PERMISSION,
      csrf: "none",
      description: "Parts of the website that can be edited",
      async handler(request, app) {
        const overrides = await latestOverrides(app.db);
        return adminPage(app, request, {
          title: "Content",
          main: (
            <>
              <ul className="tiles">
                {sectionsFor(app.website.base).map((s) => (
                  <li key={s.key}>
                    <a href={`/admin/content/${s.key}`}>
                      {s.label}
                      {s.list ? ` (${s.read(app.website.current()).length})` : ""}
                      {fileChanged(app.website.base, s, overrides[s.key]) ? " — check: file updated" : ""}
                    </a>
                  </li>
                ))}
              </ul>
              <p>
                <a href="/admin/content/history">Earlier versions</a>
              </p>
              <p className="hint">Pictures, page layout and colours cannot be changed here. Ask your developer for those.</p>
            </>
          ),
        });
      },
    },
    {
      method: "GET",
      path: "/admin/content/history",
      access: PERMISSION,
      csrf: "none",
      description: "Saved versions",
      async handler(request, app) {
        const versions = await history(app.db);
        const format = dateFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: app.config.env.DISPLAY_TIME_ZONE || "Asia/Kolkata" });
        return adminPage(app, request, {
          title: "Earlier versions",
          main: (
            <>
              <p>
                <a href="/admin/content">← All content</a>
              </p>
              {request.query.has("restored") ? <Notice kind="ok">That version is shown again.</Notice> : null}
              {versions.length ? (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Saved</th>
                        <th scope="col">By</th>
                        <th scope="col">Change</th>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {versions.map((v, index) => (
                        <tr key={v.id}>
                          <td>{format.format(v.created_at)}</td>
                          <td>{v.author ?? "removed account"}</td>
                          <td>{v.note}</td>
                          <td>
                            {index === 0 ? (
                              "current"
                            ) : (
                              <form method="post" action={`/admin/content/history/${v.id}`}>
                                <Csrf token={request.session!.csrf} />
                                <button type="submit" className="quiet">
                                  Restore
                                </button>
                              </form>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>Nothing has been edited yet.</p>
              )}
            </>
          ),
        });
      },
    },
    {
      method: "POST",
      path: "/admin/content/history/:id",
      access: PERMISSION,
      csrf: "session",
      description: "Restore a saved version",
      handler(request, app) {
        return exclusively(async () => {
          const overrides = await revisionOverrides(app.db, request.id);
          if (!overrides) throw new HttpError(404, "That version does not exist");
          await replace(app, overrides, request.session!.user.id, `restored version ${request.id}`);
          return redirect("/admin/content/history?restored=1");
        });
      },
    },
    ...sectionRoutes,
  ],
};
