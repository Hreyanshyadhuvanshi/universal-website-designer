# Decision log

| Date | Decision | Reason |
|---|---|---|
| 2026-12-03 | Node.js 26.14.0 LTS installed with winget (owner's choice) | no Node on PATH |
| 2026-12-03 | npm packages downloaded into the project (owner approved) | |
| 2026-12-03 | React server rendering + own small build instead of Next.js/Astro for static sites | zero visitor JavaScript, tiny dependency set, easy to understand in exports; React sections reusable by a future editor and dynamic mode |
| 2026-12-03 | Zod 4 as single schema | validation shared by engine, dashboard and exports |
| 2026-12-03 | Files per client, no agency database | simple isolation and backup |
| 2026-12-03 | playwright-core with installed Chrome/Edge | no browser download |
| 2026-12-03 | Fonts from @fontsource (OFL), copied into each site | no CDN, offline, licensed |
| 2026-12-03 | Planned modules and modes are refused, not faked | honesty rule |
