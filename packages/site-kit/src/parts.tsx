/** Small building blocks used by several sections. */
import type { RenderContext } from "./context";
import type { UiKey } from "./i18n";
import type { Link, Section } from "./schema";

/** Clearly marked gap. The quality engine blocks delivery while any of these remain. */
export function Placeholder({ ctx, k }: { ctx: RenderContext; k: UiKey }) {
  return (
    <span className="ph" data-placeholder={k}>
      [{ctx.ui(k)}]
    </span>
  );
}

export function Button({ ctx, link, kind = "solid" }: { ctx: RenderContext; link: Link | undefined; kind?: "solid" | "ghost" }) {
  const resolved = ctx.link(link);
  if (!resolved) return null;
  const external = resolved.external ? { target: "_blank", rel: "noopener noreferrer" } : {};
  return (
    <a className={`btn btn-${kind}`} href={resolved.href} {...external}>
      {resolved.label}
    </a>
  );
}

export function Actions({ ctx, section }: { ctx: RenderContext; section: Section }) {
  const { primary, secondary } = section.props;
  if (!primary && !secondary) return null;
  return (
    <div className="actions">
      <Button ctx={ctx} link={primary} />
      <Button ctx={ctx} link={secondary} kind="ghost" />
    </div>
  );
}

export function Head({ ctx, section, center }: { ctx: RenderContext; section: Section; center?: boolean }) {
  const { eyebrow, title, text } = section.props;
  if (!title && !eyebrow && !text) return <h2 className="sr-only">{ctx.t(ctx.page?.title)}</h2>;
  return (
    <header className={center ? "head head-center" : "head"}>
      {eyebrow ? <p className="eyebrow">{ctx.t(eyebrow)}</p> : null}
      {title ? (
        <h2>
          <Accent ctx={ctx} text={ctx.t(title)} />
        </h2>
      ) : null}
      {text ? <p className="lead">{ctx.t(text)}</p> : null}
    </header>
  );
}

export function Picture({ ctx, image, className, sizes, eager }: { ctx: RenderContext; image: string | undefined; className?: string; sizes?: string; eager?: boolean }) {
  const a = ctx.asset(image);
  if (!a) return null;
  return (
    <img
      className={className}
      src={a.src}
      srcSet={a.srcSet}
      sizes={a.srcSet ? (sizes ?? "(min-width: 900px) 50vw, 100vw") : undefined}
      width={a.width}
      height={a.height}
      alt={a.alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );
}

/** Decorative theme-coloured artwork used when no photograph was supplied. */
export function Art({ ctx }: { ctx: RenderContext }) {
  const initial = Array.from(ctx.site.business.name.trim())[0] ?? "";
  return (
    <div className="art" aria-hidden="true">
      <span className="art-ring" />
      <span className="art-block" />
      <span className="art-initial">{initial.toUpperCase()}</span>
    </div>
  );
}

/** A heading with one word set in a tilted box. `word` counts from the start, or from the end when negative. */
export function Boxed({ text, word }: { text: string; word: number }) {
  const words = text.trim().split(/\s+/);
  const at = word < 0 ? words.length + word : word;
  if (words.length < 2 || at < 0 || at >= words.length) return text;
  const before = words.slice(0, at).join(" ");
  const after = words.slice(at + 1).join(" ");
  return (
    <>
      {before} <span className="word-box">{words[at]}</span> {after}
    </>
  );
}

/** Sets the closing word or two of a heading in the theme's italic accent font, when the theme has one. */
export function Accent({ ctx, text }: { ctx: RenderContext; text: string }) {
  const words = text.trim().split(/\s+/);
  if (!ctx.site.theme.fonts.accent || words.length < 2) return text;
  const take = words.length >= 6 ? 2 : 1;
  return (
    <>
      {words.slice(0, -take).join(" ")} <em className="accent">{words.slice(-take).join(" ")}</em>
    </>
  );
}

export function sectionClass(base: string, section: Section, extra = ""): string {
  const tone = section.props.tone && section.props.tone !== "default" ? ` tone-${section.props.tone}` : "";
  return `section ${base} ${base}-${section.variant}${tone}${extra ? ` ${extra}` : ""}`;
}

/** Layout of the sections that ask the business for something: notes beside a form. */
export const requestCss = (scope: string) =>
  `
& .cols{display:grid;gap:2.5rem}
& .notes{display:grid;gap:1rem;align-content:start}
& .notes p{margin:0}
& .warning{border-left:4px solid var(--accent);padding-left:1rem}
& .box{background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.5);padding:clamp(1.25rem,4vw,2.25rem);box-shadow:var(--shadow)}
& .box .actions{margin-top:0}
& form{display:grid;gap:.95rem}
& label{display:grid;gap:.35rem;font-weight:600;font-size:.95rem;align-content:start}
& label.consent{display:flex;gap:.65rem;align-items:flex-start;font-weight:400}
& label.consent input{width:1.25rem;height:1.25rem;flex:none;margin-top:.15rem;padding:0}
& input,& select,& textarea{font:inherit;color:var(--text);background:var(--bg);border:1px solid var(--muted);border-radius:var(--radius);padding:.75rem .9rem;width:100%;min-width:0}
& textarea{resize:vertical}
& .two{display:grid;gap:.95rem;align-items:start}
& .narrow{max-width:40rem}
& [aria-invalid]{border:2px solid var(--link)}
& .field-error{font-weight:700;color:var(--text)}
& .field-error::before{content:"⚠ "}
@media(min-width:560px){& .two{grid-template-columns:1fr 1fr}}
@media(min-width:900px){& .cols{grid-template-columns:2fr 3fr;gap:4rem}}
`.replaceAll("&", scope);

/** What the business says is included, one point per line. */
export function Included({ text }: { text: string }) {
  const points = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return points.length ? (
    <ul className="included">
      {points.map((point) => (
        <li key={point}>{point}</li>
      ))}
    </ul>
  ) : null;
}

/** For websites that cannot receive a request themselves: WhatsApp with the text prepared, and a call. */
export function DirectContact({ ctx, message }: { ctx: RenderContext; message: string }) {
  const wa = ctx.whatsappUrl(message);
  const tel = ctx.telUrl();
  if (!wa && !tel) return <Placeholder ctx={ctx} k="addPhone" />;
  return (
    <div className="actions">
      {wa ? (
        <a className="btn btn-solid" href={wa} target="_blank" rel="noopener noreferrer">
          {ctx.ui("apptWaButton")}
        </a>
      ) : null}
      {tel ? (
        <a className="btn btn-ghost" href={tel}>
          {ctx.ui("call")} {ctx.site.business.phone}
        </a>
      ) : null}
    </div>
  );
}

export interface FinderGroup {
  id: string;
  label: UiKey;
  options: { key: string; text: string }[];
}

/** Choices that narrow a list without any script. Each choice hides the items that lack its mark. */
export function Finder({ ctx, groups }: { ctx: RenderContext; groups: FinderGroup[] }) {
  return groups.length ? (
    <form className="finder" aria-label={ctx.ui("propFilter")}>
      {groups.map((group) => (
        <fieldset key={group.id}>
          <legend>{ctx.ui(group.label)}</legend>
          <div className="chips">
            <label>
              <input type="radio" name={group.id} defaultChecked />
              <span>{ctx.ui("propAll")}</span>
            </label>
            {group.options.map((option) => (
              <label key={option.key}>
                <input type="radio" name={group.id} className={`f-${option.key}`} />
                <span>{option.text}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <button type="reset" className="clear">
        {ctx.ui("propClear")}
      </button>
    </form>
  ) : null;
}

/** The list under a finder. Its items carry `entry` and one `is-<key>` class for every choice they match. */
export function Shelf({ ctx, counted, children }: { ctx: RenderContext; counted: boolean; children: React.ReactNode }) {
  return (
    <div className="shelf">
      <ul className="grid listings">{children}</ul>
      {/* The number is counted by the style sheet, so it follows the choices above. */}
      {counted ? <p className="shown">{ctx.ui("propShown")}</p> : null}
    </div>
  );
}

/** The narrowing choices themselves (chips and the clear button); hiding is done by the list that uses them. */
export const finderCss = (scope: string) =>
  `
& .finder{display:none;gap:1rem;margin-bottom:2rem}
& .finder fieldset{border:0;margin:0;padding:0;min-width:0}
& .finder legend{padding:0;margin-bottom:.45rem;font-weight:700;font-size:.95rem}
& .chips{display:flex;flex-wrap:wrap;gap:.5rem}
& .chips label{position:relative}
& .chips input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
& .chips span{display:flex;align-items:center;min-height:2.75rem;padding:.35rem 1.1rem;border:1px solid var(--muted);border-radius:var(--radius-button);font-size:.95rem;font-weight:600}
& .chips input:checked+span{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
& .chips input:focus-visible+span{outline:3px solid var(--link);outline-offset:3px}
& .clear{justify-self:start;min-height:2.75rem;padding:0;border:0;background:none;color:var(--link);font:inherit;font-weight:600;text-decoration:underline;cursor:pointer}
@supports selector(:has(*)){& .finder{display:grid}}
`.replaceAll("&", scope);

/** `keys` are all choices there can ever be, so that the style sheet never depends on the entries. */
export const listingCss = (scope: string, keys: string[]) => {
  const base = `
& .listings{list-style:none;margin:0;padding:0}
& .entry{display:flex;counter-increment:shown}
& .entry .card{display:flex;flex-direction:column;gap:.55rem;width:100%}
& .card p:empty{display:none}
& .price{font-family:var(--font-heading);font-size:1.25rem;font-weight:700}
& .more{margin-top:auto;padding-top:.5rem;font-weight:600}
& .tags{display:flex;flex-wrap:wrap;gap:.4rem;margin:0}
& .tags span{font-size:.8rem;font-weight:700;padding:.15rem .65rem;border:1px solid var(--border);border-radius:99px;background:var(--surface);color:var(--text)}
& .tags.gone span{background:var(--text);border-color:var(--text);color:var(--bg)}
& .shelf{display:flex;flex-direction:column;counter-reset:shown}
& .shown{order:-1;font-weight:600;margin:0 0 1rem}
& .shown::after{content:" " counter(shown)}
`.replaceAll("&", scope);
  return base + finderCss(scope) + keys.map((key) => `${scope}:has(.f-${key}:checked) .entry:not(.is-${key}){display:none}`).join("\n");
};

/** The page of one entry: pictures and words beside the facts. */
export const detailCss = (scope: string) =>
  `
& h1{font-size:clamp(2rem,4.5vw,3.25rem);margin:.6rem 0 1.5rem}
& .tags{margin-top:1rem}
& .about{display:grid;gap:2rem;align-items:start}
& .sub{font-size:1.35rem;margin:1.5rem 0 .75rem}
& .facts{background:var(--surface);border:1px solid var(--border);border-radius:calc(var(--radius) * 1.4);padding:clamp(1.25rem,3vw,1.75rem)}
& .facts .price{font-size:1.75rem}
& dl{display:grid;gap:.9rem;margin:0 0 1.25rem}
& dt{font-size:.8rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
& dd{margin:0;font-weight:600;overflow-wrap:anywhere}
& .small{font-size:.92rem;margin:0}
& .ask{margin-top:3rem;max-width:40rem}
@media(min-width:900px){& .about{grid-template-columns:3fr 2fr;gap:3rem}& .about.solo{grid-template-columns:minmax(0,28rem)}}
`.replaceAll("&", scope);

export function Facts({ ctx, rows }: { ctx: RenderContext; rows: [UiKey, string][] }) {
  return (
    <dl>
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label}>
            <dt>{ctx.ui(label)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  );
}

/** Address of a page made for one entry, in the language being built. */
export const entryUrl = (ctx: RenderContext, slug: string) => ctx.pathUrl(`${ctx.locale === ctx.site.locales.default ? "" : `${ctx.locale}/`}${slug}/`);
