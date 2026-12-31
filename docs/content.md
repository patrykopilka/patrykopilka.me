# Editing content

## Pages and images

- **Home:** `apps/web/src/components/HomeContent.astro`.
- **About:** `apps/web/src/components/AboutContent.astro`; its page metadata is in `src/pages/about.astro`.
- **Projects** lives in `apps/web/src/pages/projects.astro`.
- **Résumé:** `apps/web/src/pages/resume.astro`, with experience data in `apps/web/src/data/experience.ts`. Keep the current approved public summary intact unless a replacement is approved; do not infer employment details.
- **Navigation, shared metadata, footer:** `apps/web/src/layouts/BaseLayout.astro`.
- **Shared styles:** `apps/web/src/styles/global.scss`; components also contain scoped styles.

Paths beginning `src/` above are relative to `apps/web/`.

Use `apps/web/public/` for files that need stable URLs, such as `/images/example.svg`. Use `apps/web/src/assets/` for imported images processed by Astro. The homepage planet textures are in `apps/web/public/images/solar-planets/`.

The glass intro uses `CausticHero.astro` and `MatrixWaves.astro`. The planets and black hole use `LiquidOrbit.astro` and `src/scripts/liquid-orbit/`. The interactive background in `src/scripts/orbital-life.mjs` shares Conway’s rules with the header in `src/scripts/life-rules.mjs`. Preserve keyboard navigation, the independent motion controls, reduced-motion behavior, [wave attribution](matrix-waves.md) and [orbit credits](../apps/web/public/licenses/solar-orbits.txt).

## The Journal

The Journal is a separate site at [journal.patrykopilka.me](https://journal.patrykopilka.me/). Its articles and code live in a private repository. The menu, Neptune and the Journal project card link to it.

Old `/blog/` links redirect there through `apps/web/public/_redirects`. Keep these rules for good. The first matching rule wins, so put exceptions above `/blog/*`.

## Content tests

Keep the checks for absent review routes, working links and assets, canonical URLs, and approved experience wording.
