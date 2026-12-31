# patrykopilka.me

Astro builds [Patryk Opilka’s portfolio](https://patrykopilka.me/) as a static site. Cloudflare Pages hosts it and redirects old article links to [the Journal](https://journal.patrykopilka.me/).

## Run locally

Use the [pinned Node.js version](apps/web/.node-version) and npm 11. Run these commands from the repository root.

```sh
npm ci
npm run dev:web
```

Open the URL Astro prints. Local builds and PR previews use public content by default. Keep drafts, private article sources and credentials out of this repository.

## Check a change

```sh
npm --workspace web test
npm --workspace web run check:orbit
npm run build:web
npm --workspace web run test:build
```

Preview the build with `npm --workspace web run preview`. With Chrome installed and the preview running, run `npm --workspace web run test:browser` in a second terminal.

See the [maintainer guides](docs/README.md) for editing, [article publishing](docs/private-articles.md), [validation](docs/validation.md) and [deployment and rollback](docs/publication.md).
