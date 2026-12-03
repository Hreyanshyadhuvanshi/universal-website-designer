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
      {title ? <h2>{ctx.t(title)}</h2> : null}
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

export function sectionClass(base: string, section: Section, extra = ""): string {
  const tone = section.props.tone && section.props.tone !== "default" ? ` tone-${section.props.tone}` : "";
  return `section ${base} ${base}-${section.variant}${tone}${extra ? ` ${extra}` : ""}`;
}
