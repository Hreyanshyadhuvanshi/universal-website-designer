/** Customer-facing documents placed in the delivery package. No agency-internal data here. */
import type { SiteConfig } from "@uwe/site-kit/schema";
import { pick } from "@uwe/site-kit/i18n";
import { dynamicDocuments } from "./documents-dynamic";

export interface DocContext {
  site: SiteConfig;
  version: string;
  draft: boolean;
  pageCount: number;
  components: string[];
}

const lines = (...parts: string[]) => `${parts.join("\n")}\n`;

export function packageDocuments(context: DocContext): Record<string, string> {
  const documents = staticDocuments(context);
  return context.site.server ? { ...documents, ...dynamicDocuments(context) } : documents;
}

function staticDocuments({ site, version, draft, pageCount, components }: DocContext): Record<string, string> {
  const name = site.business.name;
  const t = (v: Parameters<typeof pick>[0]) => pick(v, site.locales.default, site.locales.default);
  const pages = site.pages.map((p) => `- ${t(p.title)} (/${p.slug}${p.slug ? "/" : ""})`);
  const banner = draft ? "> **DRAFT** — this package has not received final approval and must not be treated as a delivery.\n" : "";
  const features = [
    `- ${site.pages.length} pages (${pageCount} generated documents)`,
    `- Languages: ${site.locales.list.join(", ")}`,
    "- Responsive layout for desktop, tablet and mobile",
    "- Static website: no database, no server program, no visitor tracking",
    `- Search metadata, structured data, robots.txt${site.seo.siteUrl ? " and sitemap.xml" : " (sitemap.xml is created once the website address is set)"}`,
    "- Fonts and images stored with the website (no third-party requests)",
    site.forms.endpoint ? "- Enquiry form posting to your configured form service" : "- Contact by phone, email and WhatsApp links (no enquiry form service configured)",
    ...(site.content.services.length ? [`- ${site.content.services.length} services${site.features.serviceDetailPages ? " with individual detail pages" : ""}`] : []),
    ...(site.content.products.length ? [`- Catalogue of ${site.content.products.length} items with WhatsApp enquiry (no online payment)${site.pages.some((p) => p.sections.some((s) => s.type === "catalogue")) ? ", a page for each and a list that can be narrowed" : ""}`] : []),
    ...(site.content.services.some((s) => JSON.stringify(s.documents) !== '""') && site.pages.some((p) => p.sections.some((s) => s.type === "consultation")) ? ["- Documents to keep ready, listed for each service as the business gave them"] : []),
    ...(site.content.areas.length && site.pages.some((p) => p.sections.some((s) => s.type === "serviceareas")) ? [`- ${site.content.areas.length} areas served, as the business listed them`] : []),
    ...(site.pages.some((p) => p.sections.some((s) => s.type === "servicerequest")) ? ["- Request page for a job or a pick-up, offering WhatsApp and a call"] : []),
    ...(site.content.works.length && site.pages.some((p) => p.sections.some((s) => s.type === "works")) ? [`- ${site.content.works.length} pieces of work, each with its own page`] : []),
    ...(site.pages.some((p) => p.sections.some((s) => s.type === "eventenquiry")) ? ["- Page for date or project enquiries, offering WhatsApp and a call"] : []),
    ...(site.content.menu.length ? ["- Menu / price list"] : []),
    ...(site.content.properties.length ? [`- ${site.content.properties.length} properties or projects, each with its own page, and a list that can be narrowed`] : []),
    ...(site.content.gallery.length ? [`- Gallery with ${site.content.gallery.length} images`] : []),
  ];

  return {
    "README.md": lines(
      `# ${name} — website package v${version}`,
      "",
      banner,
      "This is a complete, self-contained website. It does not depend on any software or account of the developer.",
      "",
      "| Folder / file | Contents |",
      "|---|---|",
      "| website-source/ | Source code, content, images and fonts |",
      "| assets/ | Original images as supplied |",
      "| database/ | Not used by this website |",
      "| documentation/ | Manual, hosting needs, limitations, handover checklist |",
      "| screenshots/ | Desktop and mobile previews |",
      "| INSTALLATION.md | Run it on a computer |",
      "| DEPLOYMENT.md | Put it online |",
      "| CUSTOMER_ADMIN_GUIDE.md | Change text and pictures |",
      "| QC_REPORT.md | What was tested, with actual results |",
    ),
    "INSTALLATION.md": lines(
      "# Installation",
      "",
      "Requirement: Node.js 22.12 or newer (free, https://nodejs.org). Internet access is needed once to download the open-source dependencies.",
      "",
      "```",
      "cd website-source",
      "npm ci",
      "npm run build",
      "npm run preview",
      "```",
      "",
      "`npm run build` writes the finished website to `website-source/dist`. `npm test` checks the built pages.",
    ),
    "DEPLOYMENT.md": lines(
      "# Deployment",
      "",
      "Upload the contents of `website-source/dist` to any static web host. Run `npm run build` first.",
      "",
      "| Host type | How |",
      "|---|---|",
      "| Shared hosting / cPanel | Upload everything inside `dist` into `public_html` |",
      "| Netlify | `netlify.toml` is included (base folder `website-source`) |",
      "| Vercel | `vercel.json` is included (root folder `website-source`) |",
      "| Own server (nginx) | See `website-source/deploy/nginx.conf` |",
      "| Docker | `docker build -t website website-source` |",
      "",
      "These configurations are templates: they have **not** been tested against a live provider account.",
      "",
      "Steps that need your own accounts: buying a domain, pointing DNS records to the host, and enabling HTTPS (most hosts offer a free certificate).",
      "",
      "Before launch, set `seo.siteUrl` in `website-source/content/site.json` to the real address and rebuild.",
      "",
      "Health check: open the home page, one inner page and a wrong address (the 404 page should appear).",
      "Rollback: keep the previous `dist` folder and upload it again.",
    ),
    "CUSTOMER_ADMIN_GUIDE.md": lines(
      "# Changing the website",
      "",
      "This is a static website, so there is no login or admin panel. All text lives in one file:",
      "",
      "`website-source/content/site.json`",
      "",
      "1. Make a copy of the file as a backup.",
      "2. Edit it in a plain text editor. Keep quotation marks and commas as they are.",
      "3. Run `npm run build`. If something is wrong, the build stops and says which field.",
      "4. Check with `npm run preview`, then upload `dist` again.",
      "",
      "| To change | Edit |",
      "|---|---|",
      "| Phone, email, address, hours | `business` |",
      "| Services, products, menu, questions | `content` |",
      "| Page headings | `pages` → `sections` → `props` |",
      "| Colours and fonts | `theme` |",
      "| Extra styling | `website-source/custom/custom.css` |",
      "| A picture | Replace the file in `website-source/public/assets`, or add a new file there and register it under `assets` |",
    ),
    "BACKUP_GUIDE.md": lines(
      "# Backup and recovery",
      "",
      "- Keep this delivery ZIP in two separate places.",
      "- After every change, copy `website-source/content`, `website-source/custom` and `website-source/public` (or keep the project in a Git repository).",
      "- To recover: unpack a backup, run `npm ci` and `npm run build`, and upload `dist`.",
      "- There is no database to back up.",
    ),
    "FEATURE_LIST.md": lines("# Features", "", ...features, "", "## Pages", "", ...pages, "", "## Components included", "", ...components.map((c) => `- ${c}`)),
    "CHANGELOG.md": lines("# Changelog", "", `## ${version} — ${new Date().toISOString().slice(0, 10)}`, "", `- ${draft ? "Draft package" : "Delivery package"} generated.`),
    ".env.example": lines("# This static website needs no environment variables or secrets.", "# Optional: port used by `npm run preview`", "PORT=4321"),
    "database/README.md": lines("This is a static website. It has no database, tables or migrations."),
    "tests/README.md": lines("The automated tests live in `website-source/tests`. Run them with `npm run build` followed by `npm test` inside `website-source`."),
    "documentation/FEATURE_SUMMARY.md": lines(`# ${name}`, "", t(site.business.tagline), "", ...features),
    "documentation/HOSTING_REQUIREMENTS.md": lines(
      "# Hosting requirements",
      "",
      "- Any host that serves static files. No PHP, database or Node.js is needed on the server.",
      "- HTTPS recommended.",
      "- Building the website needs Node.js 22.12+ on one computer.",
    ),
    "documentation/KNOWN_LIMITATIONS.md": lines(
      "# Known limitations",
      "",
      "- No admin panel, online booking, shopping cart or payments.",
      site.forms.endpoint ? "- Enquiry form delivery depends on the external form service and was not tested automatically." : "- No enquiry form; visitors use phone, email or WhatsApp.",
      site.locales.list.includes("hi") ? "- Built-in Hindi interface labels should be proof-read by a Hindi speaker before launch." : "- Single language.",
      "- Deployment templates were not tested with a live host.",
      "- Privacy, tax, advertising and professional rules for your business must be reviewed by a qualified person. No legal pages are certified by this package.",
    ),
    "documentation/HANDOVER_CHECKLIST.md": lines(
      "# Handover checklist",
      "",
      "- [ ] Business name, phone, email, address and hours confirmed by the customer",
      "- [ ] All text and prices approved",
      "- [ ] Image usage rights confirmed",
      "- [ ] Website address set in seo.siteUrl",
      "- [ ] Domain and hosting in the customer's own account",
      "- [ ] Legal / professional compliance reviewed",
      "- [ ] Pages checked on a real phone",
      "- [ ] Backup copy stored by the customer",
    ),
    "documentation/USER_MANUAL.md": lines("# User manual", "", "1. Installation: see ../INSTALLATION.md", "2. Changing content: see ../CUSTOMER_ADMIN_GUIDE.md", "3. Publishing: see ../DEPLOYMENT.md", "4. Backups: see ../BACKUP_GUIDE.md"),
  };
}
