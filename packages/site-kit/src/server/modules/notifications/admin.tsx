/** Staff screens: messages to send by hand, what was sent, and the owner's choices. */
import { digitsForWhatsApp } from "../../../context";
import { emailSchema } from "../../../schema";
import { audit } from "../../accounts";
import type { AppContext } from "../../app";
import { type NoticeKind, roleMay, type Route, type ServerModule } from "../../contract";
import { formatMoment } from "../../dates";
import { type AppRequest, type AppResponse, HttpError, redirect } from "../../http";
import { hit } from "../../security";
import { adminPage, Csrf, Notice } from "../../views";
import { addressOf, CHANNELS, drain, type MessageRow } from "./queue";
import { channelsOf, composeNotice, keyOf, kindOf, loadSettings, mailServer, saveSettings, type Settings, settingsSchema, sources, TEMPLATE_NAME, templateOf, whatsappAccount } from "./settings";
import { templateBody } from "./owner";
import { sendMail } from "./smtp";

const SHOWN = 50;
const STATES: Record<MessageRow["state"], string> = { waiting: "waiting", sending: "being sent", sent: "sent", failed: "failed", skipped: "not sent" };
const channelName = (row: Pick<MessageRow, "channel" | "manual">) => (row.channel === "email" ? "Email" : row.manual ? "WhatsApp, by hand" : "WhatsApp");

function Setup({ app }: { app: AppContext }) {
  const mail = mailServer(app);
  const auto = whatsappAccount(app);
  return (
    <div className="panel">
      <dl>
        <div>
          <dt>Email</dt>
          <dd>{mail ? `Sent from ${mail.from}` : "Not set up: no email is sent. Fill SMTP_HOST, MAIL_FROM and the sign-in in the server's .env file, then restart."}</dd>
        </div>
        <div>
          <dt>WhatsApp</dt>
          <dd>{auto ? "Sent by itself through the business's WhatsApp account (WhatsApp charges for delivered messages)" : "By hand: messages wait here, and a person opens WhatsApp and presses send. Nothing is charged."}</dd>
        </div>
      </dl>
    </div>
  );
}

async function list(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const settings = await loadSettings(app);
  const session = request.session!;
  const byHand = await app.db.all<MessageRow>("SELECT * FROM messages WHERE state = 'waiting' AND manual = 1 ORDER BY id LIMIT ?", SHOWN);
  const cards = (
    await Promise.all(
      byHand.map(async (row) => {
        const found = kindOf(app, row.source, row.kind);
        const notice = found && (await composeNotice(app, found, row.kind, row.ref, row.channel));
        return found && notice ? [{ row, kind: found.kind, notice, to: addressOf(app, settings, found.kind, notice, row.channel) }] : [];
      }),
    )
  ).flat();
  const recent = await app.db.all<MessageRow>("SELECT * FROM messages WHERE NOT (state = 'waiting' AND manual = 1) ORDER BY id DESC LIMIT ?", SHOWN);
  const about = new Map<string, { label: string; path: string }>();
  for (const row of recent) {
    const found = await kindOf(app, row.source, row.kind)?.notices.about(app, row.ref);
    if (found) about.set(`${row.source}:${row.ref}`, found);
  }
  return adminPage(app, request, {
    title: "Messages",
    main: (
      <>
        {request.query.has("saved") ? <Notice kind="ok">Saved.</Notice> : null}
        {roleMay(app.modules, session.user.role, "messages.setup") ? (
          <p className="actions">
            <a href="/admin/messages/settings">Message settings</a>
          </p>
        ) : null}
        <Setup app={app} />
        <h2>To send on WhatsApp yourself ({cards.length})</h2>
        {cards.length ? null : <p className="hint">Nothing is waiting.</p>}
        {cards.map(({ row, kind, notice, to }) => (
          <section className="panel message" key={row.id}>
            <h3>
              {kind.label} · {to}
            </h3>
            <p className="hint">
              <a href={notice.about.path}>{notice.about.label}</a>
            </p>
            <p className="words">{notice.text}</p>
            <p>
              <a className="open" href={`https://wa.me/${digitsForWhatsApp(to)}?text=${encodeURIComponent(notice.text)}`} target="_blank" rel="noopener noreferrer">
                Open WhatsApp
              </a>
            </p>
            <div className="actions">
              <form method="post" action={`/admin/messages/${row.id}/done`}>
                <Csrf token={session.csrf} />
                <button type="submit">I have sent it</button>
              </form>
              <form method="post" action={`/admin/messages/${row.id}/skip`}>
                <Csrf token={session.csrf} />
                <button type="submit" className="quiet">
                  Do not send
                </button>
              </form>
            </div>
          </section>
        ))}
        <h2>Recent messages</h2>
        {recent.length ? (
          <div className="scroll inbox">
            <table>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Message</th>
                  <th scope="col">About</th>
                  <th scope="col">By</th>
                  <th scope="col">State</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((row) => {
                  const link = about.get(`${row.source}:${row.ref}`);
                  return (
                    <tr key={row.id}>
                      <td>{formatMoment(app, row.updated_at)}</td>
                      <td>{kindOf(app, row.source, row.kind)?.kind.label ?? row.kind}</td>
                      <td>{link ? <a href={link.path}>{link.label}</a> : "—"}</td>
                      <td>{channelName(row)}</td>
                      <td>
                        <span className={`badge badge-message-${row.state}`}>{STATES[row.state]}</span>
                        {row.note ? <span className="hint"> {row.note}</span> : null}
                        {row.state === "failed" ? (
                          <form method="post" action={`/admin/messages/${row.id}/retry`}>
                            <Csrf token={session.csrf} />
                            <button type="submit" className="quiet">
                              Try again
                            </button>
                          </form>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="hint">No messages yet.</p>
        )}
      </>
    ),
  });
}

/** Mark one waiting hand-sent message, or put a failed one back in line. */
function mark(state: "sent" | "skipped") {
  return async (request: AppRequest, app: AppContext): Promise<AppResponse> => {
    const result = await app.db.run("UPDATE messages SET state = ?, note = ?, updated_at = ? WHERE id = ? AND state = 'waiting' AND manual = 1", state, state === "sent" ? "marked as sent by staff" : "set aside by staff", app.now(), request.id);
    if (!result.changes) throw new HttpError(409, "This message has changed in the meantime. Open Messages again.");
    await audit(app.db, request.session!.user.id, `message.${state}`, String(request.id), app.now());
    return redirect("/admin/messages?saved=1");
  };
}

async function retry(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const result = await app.db.run("UPDATE messages SET state = 'waiting', note = '', attempts = 0, send_after = ?, updated_at = ? WHERE id = ? AND state = 'failed'", app.now(), app.now(), request.id);
  if (!result.changes) throw new HttpError(409, "This message has changed in the meantime. Open Messages again.");
  await audit(app.db, request.session!.user.id, "message.retry", String(request.id), app.now());
  await drain(app);
  return redirect("/admin/messages?saved=1");
}

const allKinds = (app: AppContext): { module: ServerModule; kind: NoticeKind }[] => sources(app).flatMap((module) => (module.notices?.kinds ?? []).map((kind) => ({ module, kind })));

function valuesOf(app: AppContext, settings: Settings): URLSearchParams {
  const values = new URLSearchParams({ reminderHours: String(settings.reminderHours), businessEmail: settings.businessEmail, businessPhone: settings.businessPhone });
  for (const { module, kind } of allKinds(app)) {
    const key = keyOf(module.id, kind.id);
    for (const channel of CHANNELS) if (channelsOf(settings, module.id, kind)[channel]) values.set(`${key}.${channel}`, "yes");
    values.set(`${key}.template`, templateOf(settings, module.id, kind));
  }
  return values;
}

async function settingsPage(request: AppRequest, app: AppContext, options: { status?: number; errors?: string[]; values?: URLSearchParams; tested?: { ok: boolean; text: string } } = {}): Promise<AppResponse> {
  const settings = await loadSettings(app);
  const values = options.values ?? valuesOf(app, settings);
  const session = request.session!;
  const site = app.website.current();
  const auto = !!whatsappAccount(app);
  const box = (name: string, label: string, disabled = false) => (
    <label className="check">
      <input type="checkbox" name={name} value="yes" defaultChecked={values.get(name) === "yes"} disabled={disabled} /> {label}
    </label>
  );
  return adminPage(app, request, {
    title: "Message settings",
    status: options.status,
    main: (
      <>
        <p>
          <a href="/admin/messages">← Messages</a>
        </p>
        {request.query.has("saved") && !options.errors ? <Notice kind="ok">Saved.</Notice> : null}
        {options.errors ? <Notice kind="error">{options.errors.join(" ")}</Notice> : null}
        {options.tested ? <Notice kind={options.tested.ok ? "ok" : "error"}>{options.tested.text}</Notice> : null}
        <Setup app={app} />
        <form method="post" action="/admin/messages/settings">
          <Csrf token={session.csrf} />
          <fieldset className="panel">
            <legend>Which messages, and how</legend>
            <p className="hint">A visitor gets an email only after giving an email address, and WhatsApp only after ticking the box for it.</p>
            {allKinds(app).map(({ module, kind }) => {
              const key = keyOf(module.id, kind.id);
              const byHandOnly = kind.audience === "business" && !auto;
              return (
                <div className="kind" key={key}>
                  <strong>{kind.label}</strong>
                  <span className="hint">to the {kind.audience}</span>
                  <div className="checks">
                    {box(`${key}.email`, "Email")}
                    {byHandOnly ? <span className="hint">WhatsApp to the business needs automatic WhatsApp</span> : box(`${key}.whatsapp`, "WhatsApp")}
                  </div>
                </div>
              );
            })}
          </fieldset>
          <fieldset className="panel narrow">
            <legend>Details</legend>
            <label>
              Send the reminder this many hours before
              <input type="number" name="reminderHours" min={1} max={168} required defaultValue={values.get("reminderHours") ?? ""} />
            </label>
            <label>
              Tell the business at this email address
              <input type="email" name="businessEmail" maxLength={254} placeholder={site.business.email} defaultValue={values.get("businessEmail") ?? ""} />
            </label>
            <label>
              Tell the business at this WhatsApp number (automatic WhatsApp only)
              <input type="tel" name="businessPhone" maxLength={20} placeholder={site.business.whatsapp} defaultValue={values.get("businessPhone") ?? ""} />
            </label>
            <p className="hint">Left empty, the address and number on the website are used.</p>
          </fieldset>
          <details className="panel">
            <summary>WhatsApp templates (needed only for automatic WhatsApp)</summary>
            <p className="hint">In WhatsApp Manager, create each template in the category "Utility" with this wording, in each language of the website, and write its name here. WhatsApp must approve it before it can be sent.</p>
            {allKinds(app).map(({ module, kind }) => {
              const key = keyOf(module.id, kind.id);
              return (
                <div className="kind" key={key}>
                  <label>
                    {kind.label} (to the {kind.audience}): template name
                    <input name={`${key}.template`} maxLength={512} pattern="[a-z0-9_]+" defaultValue={values.get(`${key}.template`) ?? kind.template.name} />
                  </label>
                  {(kind.audience === "business" ? [site.locales.default] : site.locales.list).map((locale) => (
                    <p className="words" key={locale} lang={locale}>
                      {templateBody(kind, locale)}
                    </p>
                  ))}
                </div>
              );
            })}
          </details>
          <button type="submit">Save</button>
        </form>
        {mailServer(app) ? (
          <form method="post" action="/admin/messages/settings/test" className="panel narrow">
            <Csrf token={session.csrf} />
            <label>
              Send a test email to
              <input type="email" name="to" required maxLength={254} />
            </label>
            <button type="submit" className="quiet">
              Send test email
            </button>
          </form>
        ) : null}
      </>
    ),
  });
}

async function save(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const before = await loadSettings(app);
  const form = request.form;
  const auto = !!whatsappAccount(app);
  const channels = { ...before.channels };
  const templates = { ...before.templates };
  const errors: string[] = [];
  for (const { module, kind } of allKinds(app)) {
    const key = keyOf(module.id, kind.id);
    // A box that was not shown keeps what was chosen before.
    const whatsapp = kind.audience === "business" && !auto ? channelsOf(before, module.id, kind).whatsapp : form.get(`${key}.whatsapp`) === "yes";
    channels[key] = { email: form.get(`${key}.email`) === "yes", whatsapp };
    const template = (form.get(`${key}.template`) ?? "").trim() || kind.template.name;
    if (!TEMPLATE_NAME.test(template)) errors.push(`The template name for "${kind.label}" may use small letters, digits and _ only.`);
    templates[key] = template;
  }
  const parsed = settingsSchema.safeParse({
    channels,
    templates: errors.length ? before.templates : templates,
    reminderHours: Number(form.get("reminderHours") || Number.NaN),
    businessEmail: (form.get("businessEmail") ?? "").trim(),
    businessPhone: (form.get("businessPhone") ?? "").trim(),
  });
  if (!parsed.success) {
    const fields = new Set(parsed.error.issues.map((i) => i.path[0]));
    if (fields.has("reminderHours")) errors.push("The reminder needs a whole number of hours from 1 to 168.");
    if (fields.has("businessEmail")) errors.push("The business email address is not correct.");
    if (fields.has("businessPhone")) errors.push("The business WhatsApp number is not correct.");
    if (!errors.length) errors.push("The settings could not be saved.");
  }
  if (errors.length || !parsed.success) return settingsPage(request, app, { status: 400, errors, values: form });
  await saveSettings(app, parsed.data, request.session!.user.id);
  await audit(app.db, request.session!.user.id, "message.settings", "", app.now());
  return redirect("/admin/messages/settings?saved=1");
}

async function test(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const server = mailServer(app);
  const to = (request.form.get("to") ?? "").trim();
  if (!server) throw new HttpError(409, "Email is not set up");
  if (!to || to.length > 254 || !emailSchema.safeParse(to).success) return settingsPage(request, app, { status: 400, tested: { ok: false, text: "Write one email address to send the test to." } });
  const allowed = await hit(app.db, `message-test:${request.session!.user.id}`, 5, 3_600_000, app.now());
  if (!allowed.allowed) return settingsPage(request, app, { status: 429, tested: { ok: false, text: "Too many tests. Try again in an hour." } });
  await audit(app.db, request.session!.user.id, "message.test", "", app.now());
  const business = app.website.current().business.name;
  try {
    await sendMail(server, { to, fromName: business, subject: `Test message from ${business}`, text: "This is a test of the website's email settings. No reply is needed.\n" }, app.now());
  } catch (error) {
    return settingsPage(request, app, { status: 502, tested: { ok: false, text: (error as Error).message } });
  }
  return settingsPage(request, app, { tested: { ok: true, text: `The mail server accepted the test message for ${to}. Check that it arrives, also in the spam folder.` } });
}

export const adminRoutes: Route[] = [
  { method: "GET", path: "/admin/messages", access: "messages.send", csrf: "none", description: "Messages waiting and sent", handler: list },
  { method: "GET", path: "/admin/messages/settings", access: "messages.setup", csrf: "none", description: "Choose messages and channels", handler: (request, app) => settingsPage(request, app) },
  { method: "POST", path: "/admin/messages/settings", access: "messages.setup", csrf: "session", description: "Save the message choices", maxBody: 64 * 1024, handler: save },
  { method: "POST", path: "/admin/messages/settings/test", access: "messages.setup", csrf: "session", description: "Send a test email", handler: test },
  { method: "POST", path: "/admin/messages/:id/done", access: "messages.send", csrf: "session", description: "Mark a hand-sent message as sent", handler: mark("sent") },
  { method: "POST", path: "/admin/messages/:id/skip", access: "messages.send", csrf: "session", description: "Do not send a waiting message", handler: mark("skipped") },
  { method: "POST", path: "/admin/messages/:id/retry", access: "messages.send", csrf: "session", description: "Try a failed message again", handler: retry },
];
