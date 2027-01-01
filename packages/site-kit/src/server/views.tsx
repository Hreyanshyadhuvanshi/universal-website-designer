/** Page shells for the admin area and for pages the server answers to visitors. No scripts. */
import { renderToStaticMarkup } from "react-dom/server";
import { createContext, type RenderContext } from "../context";
import { Footer, Header } from "../layout";
import type { AppContext } from "./app";
import { peopleOf, roleMay } from "./contract";
import type { AppRequest, AppResponse } from "./http";
import { STAFF_LANGUAGE_NAMES, STAFF_LANGUAGES, staffLocale, translateStaff } from "./staff";

const htmlResponse = (status: number, markup: string, headers?: AppResponse["headers"]): AppResponse => ({
  status,
  headers: { "Content-Type": "text/html; charset=utf-8", ...headers },
  body: `<!doctype html>\n${markup}\n`,
});

export function Csrf({ token }: { token: string }) {
  return <input type="hidden" name="_csrf" value={token} />;
}

export function Notice({ kind, children }: { kind: "ok" | "error" | "warn"; children: React.ReactNode }) {
  return (
    <p className={`notice notice-${kind}`} role={kind === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}

export function adminPage(app: AppContext, request: AppRequest, options: { title: string; main: React.ReactNode; status?: number; headers?: AppResponse["headers"] }): AppResponse {
  const { session } = request;
  const business = app.website.current().business.name;
  const links = session ? app.modules.flatMap((m) => m.adminLinks ?? []).filter((l) => roleMay(app.modules, session.user.role, l.permission)) : [];
  const locale = staffLocale(app, request);
  const markup = renderToStaticMarkup(
    <html lang={locale}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, nofollow" />
        <title>{`${options.title} — ${business} admin`}</title>
        <link rel="stylesheet" href="/admin/admin.css" />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="top">
          <strong>{business}</strong>
          {session ? (
            <>
              <nav aria-label="Admin">
                <ul>
                  {peopleOf(app.modules, session.user.role).length ? (
                    <li>
                      <a href="/admin/find" aria-current={request.path === "/admin/find" ? "page" : undefined}>
                        Find a customer
                      </a>
                    </li>
                  ) : null}
                  {links.map((l) => (
                    <li key={l.path}>
                      <a href={l.path} aria-current={request.path === l.path || request.path.startsWith(`${l.path}/`) ? "page" : undefined}>
                        {l.label}
                      </a>
                    </li>
                  ))}
                  <li>
                    <a href="/admin/password" aria-current={request.path === "/admin/password" ? "page" : undefined}>
                      Password
                    </a>
                  </li>
                  <li>
                    <a href="/admin/two-step" aria-current={request.path === "/admin/two-step" ? "page" : undefined}>
                      Two-step sign-in
                    </a>
                  </li>
                  <li>
                    <a href="/">View website</a>
                  </li>
                </ul>
              </nav>
              <form method="post" action="/admin/language" className="lang">
                <Csrf token={session.csrf} />
                <input type="hidden" name="back" value={request.path} />
                {STAFF_LANGUAGES.filter((code) => code !== locale).map((code) => (
                  <button key={code} type="submit" name="lang" value={code} lang={code} className="quiet">
                    {/* "words": each language keeps its own name, so that nobody is lost in one they cannot read. */}
                    <span className="words">{STAFF_LANGUAGE_NAMES[code]}</span>
                  </button>
                ))}
              </form>
              <form method="post" action="/admin/logout" className="who">
                <Csrf token={session.csrf} />
                <span>
                  {session.user.name} ({session.user.role})
                </span>
                <button type="submit" className="quiet">
                  Sign out
                </button>
              </form>
            </>
          ) : null}
        </header>
        <main id="main">
          <h1>{options.title}</h1>
          {session && app.website.problem ? <Notice kind="warn">{app.website.problem}</Notice> : null}
          {options.main}
        </main>
      </body>
    </html>,
  );
  return htmlResponse(options.status ?? 200, translateStaff(markup, locale), options.headers);
}

/** A visitor-facing page produced by the server, using the website's own header, footer and styles. */
export function visitorPage(app: AppContext, locale: string, title: string, build: (ctx: RenderContext) => React.ReactNode, status = 200, headers?: AppResponse["headers"]): AppResponse {
  const site = app.website.current();
  const language = site.locales.list.includes(locale) ? locale : site.locales.default;
  const ctx = createContext(site, language, null, "", "/");
  const markup = renderToStaticMarkup(
    <html lang={language}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>{`${title} | ${site.business.name}`}</title>
        <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml" />
        <link rel="stylesheet" href="/fonts/fonts.css" />
        <link rel="stylesheet" href="/assets/site.css" />
      </head>
      <body className={`backdrop-${site.theme.backdrop}`}>
        <a className="skip" href="#main">
          {ctx.ui("skip")}
        </a>
        <Header ctx={ctx} />
        <main id="main">{build(ctx)}</main>
        <Footer ctx={ctx} year={new Date(app.now()).getFullYear()} />
      </body>
    </html>,
  );
  return htmlResponse(status, markup, headers);
}

/** A short page in the website's design that says why something did not happen, with the way back. */
const stopPage = (app: AppContext, locale: string, say: (ctx: RenderContext) => [title: string, text: string], status: number, headers?: AppResponse["headers"]): AppResponse =>
  visitorPage(
    app,
    locale,
    app.website.current().business.name,
    (ctx) => {
      const [title, text] = say(ctx);
      return (
        <section className="section">
          <div className="wrap">
            <h1>{title}</h1>
            <p className="lead">{text}</p>
            <a className="btn btn-solid" href={ctx.pageUrl("home")}>
              {ctx.ui("backHome")}
            </a>
          </div>
        </section>
      );
    },
    status,
    headers,
  );

/** Shown to a visitor who sends a public form too often. */
export const busyPage = (app: AppContext, locale: string, retryAfter: number): AppResponse =>
  stopPage(app, locale, (ctx) => [ctx.ui("tooManyTitle"), ctx.ui("tooManyText")], 429, { "Retry-After": String(retryAfter) });

/** Shown when a request is refused or fails: staff read the reason, visitors what they can do now. */
export function refusedPage(app: AppContext, request: AppRequest, status: number, message: string): AppResponse {
  if (request.path.startsWith("/admin"))
    return adminPage(
      app,
      { ...request, path: "/admin" },
      {
        title: "This could not be done",
        status,
        main: (
          <>
            <Notice kind="error">{message}</Notice>
            <p>
              <a href="/admin">Back to the admin area</a>
            </p>
          </>
        ),
      },
    );
  const locale = request.query.get("lang") ?? request.form.get("lang") ?? request.form.get("locale") ?? "";
  if (status === 429) return busyPage(app, locale, 60);
  return stopPage(app, locale, (ctx) => (status === 404 ? [ctx.ui("notFoundTitle"), ctx.ui("refusedMissing")] : [ctx.ui("refusedTitle"), ctx.ui("refusedText")]), status);
}
