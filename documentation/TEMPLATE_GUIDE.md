# Templates and industries

A template is one JSON file in `templates/`; an industry file in `industries/` holds a list. New files are picked up without code changes.

Template keys: id, name, version, description, style, supportedIndustries (`*` = any), supportedModes, optionalModules, theme, header, footer, features, pages. A page may set `requires` (for example `"gallery"`) to be dropped when that content is empty.

Rules:
- Template text must be neutral: no claims, numbers, awards or promises about the business.
- Give every text in English and Hindi.
- After a change run `npx tsx scripts/template-check.ts <id>` and look at `templates/previews/<id>.jpg`; automated checks do not judge appearance.

Import / export: copy the JSON file. Creating a template from a customer project is not built yet.

Adding a section component: create `packages/site-kit/src/sections/<type>.tsx` exporting `section` (see any existing file), add it to `sections/index.ts`. It may import only from site-kit, react and zod.
