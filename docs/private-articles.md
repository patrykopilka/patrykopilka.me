# The previous Journal build

The portfolio/theme repository stays public. Article manuscripts and drafts belong in a separate **private** GitHub repository. Pages redirects `/blog/` and its subpaths to [the Journal](https://journal.patrykopilka.me/). Keep the previous build available for rollback. Public HTML and the code examples it contains remain readable and copyable.

## Content boundary

- `scripts/prepare-private-blog.mjs` fetches `published.json`, then only the files it names under `published/`.
- Every listed manuscript must have an explicit `draft: false` and matching `slug`. Unlisted drafts and companion source files are not fetched.
- The fetched set is pinned to one commit. The build verifies that its source repository is private.
- Production rejects an empty manifest, a missing file or a response with an incorrect byte count. The manifest remains the sole publication list.
- Preparation saves just the selected slugs to ignored `apps/web/.astro/published-slugs.json`. The workspace `postbuild` uses the same selection without fetching again. CI, previews and public-only local builds always expect zero private articles, even if a stale selection exists.
- Every build checks that `dist/blog/` contains only the Journal, Hello World, the selected articles and the topic pages listed in their tag navigation. Each page must declare its exact canonical URL under `https://patrykopilka.me` and the correct Open Graph type. The portfolio sitemap must list only Home, About, Projects and Résumé. The Journal has its own sitemap. Each topic page must link to exactly the articles tagged with that topic. Missing pages, extra files, stale links and foreign Journal URLs fail the build.
- Verification reads HTML elements and the generated XML sitemap. Each page needs one canonical link and one Open Graph type in its head. Only the topic navigation outside the article body defines tags. Links in prose, comments, scripts or templates cannot add tags. The sitemap requires one `loc` per `url` in the sitemap namespace.
- A live `<base href>` must resolve to the same document, including inside `<noscript>`. Pointing it at another page on the same site can redirect skip links and the table of contents.
- For inline SVG, the verifier uses `href` whenever it is present, even if empty. It checks `xlink:href` only when `href` is absent. Attribute order has no effect.
- The Journal features the complete three-part Linux on IBM Z series or a single illustrated article. A newer standalone article can appear once above the complete series. Its link is labelled by the title. Each series part has one link labelled by its number and title. Each ordinary result links only its title. These links must match their respective `data-article-slug` values.
- Listing links must stay within the expected Journal routes even outside result rows. Image maps follow the same rules as anchors. An image in a result or feature can activate an extra link even if the map or area is hidden or the map is defined elsewhere on the page.
- Article prose may link to other sites or sections. Local Journal links must resolve to published pages. For example, `../hello-world`, `../hello-world/` and `../hello-world/index.html#main` all refer to the same published note. Use literal directory separators. An encoded slash such as `/blog%2Fhello-world/` fails even when the article exists. Generated listings, canonicals and the sitemap also require the exact directory URL, including the literal `/blog/` prefix.
- Pages containing `<noscript>` are checked with scripting enabled and disabled. Each rendering needs one `h1`, ordered heading levels and unique IDs. The output tests also check local assets and numbered section anchors in both modes.
- Every topic filter’s visible and accessible labels must match the destination page’s heading and article count. Equivalent HTML character references are accepted. Generated topic links use direct labels, so the checks reject `aria-labelledby` overrides and links hidden from assistive technology. When “All topics” derives its name from its contents, use plain text or simple inline formatting. The verifier ignores `aria-hidden` decoration and rejects nested labels, image roles and controls that can change what a screen reader announces.
- Generated manuscripts live in ignored `apps/web/src/content/blog/private/`. Rendered output stays in ignored `apps/web/dist/`. Do not force-add either directory.
- No Markdown-source download endpoint is published. Readers can still inspect the rendered HTML and client-side presentation code.
- The existing Hello World note remains public in this repository.

## Local development

Keep the private checkout outside this repository. Run:

```sh
BLOG_CONTENT_DIR=/absolute/path/to/private-content npm run build:web
BLOG_EXPECT_ARTICLES=example-slug npm --workspace web run test:build
```

Without `BLOG_CONTENT_DIR`, local builds use only the public posts. CI and Cloudflare preview builds never fetch private articles, even if content variables were mistakenly present. Production `main` builds fail rather than silently remove articles if required configuration is missing. The previous generated set is cleared before both root and workspace build/dev commands.

The content manifest format is:

```json
{"version":1,"articles":[{"slug":"example-slug","file":"published/example-slug.mdx"}]}
```

The manuscript must include `slug: example-slug`, `draft: false`, title, and date in its frontmatter. Paths are restricted to one-level `.md` or `.mdx` files under `published/`. This is trusted author content, not an upload or public editor interface.

## Production setup (approval required)

In the existing Cloudflare Pages project, after verifying its production branch is `main`:

1. Configure `BLOG_CONTENT_REPOSITORY` as the private `owner/repository` name in the **production** environment only.
2. Configure encrypted `BLOG_CONTENT_TOKEN` in **production** only. Use a narrowly scoped read-only GitHub credential restricted to that repository's contents and metadata, with an appropriate expiry. Creating or installing this credential requires the owner's action-time approval. Never put it in Git, a public workflow, a preview environment, an article, or a log.
3. Keep the Pages root directory at `apps/web`, the build command at `npm run build` and the output directory at `dist`.
4. Verify the private repository, production-only variable scope, source commit, build checks, and live output before release. Do not merge a production change before the content integration is configured.

A change to the content repository does not automatically trigger this existing Pages project. After reviewing the content change, retry a production build in Cloudflare. Automatic content-triggered deployment can be added separately with explicit approval for its credentials and workflow.

## Unpublishing is not access control

Remove an article from the private `published.json`, then rebuild production. Its current static route disappears. To retire the final article, also review the empty-manifest guard before release. This does not recall existing copies, search caches, browser caches, or old Cloudflare deployment URLs. Never publish a draft that must remain secret. True reader access control is a separate feature and is not configured here.

## Checks

Run the existing checks from `validation.md`. `test/private-blog.test.mjs` uses synthetic fixtures to check published-file allowlisting, draft rejection, CI/preview isolation, production configuration, Git ignore rules and postbuild verification.

If verification fails, compare the generated Journal pages and links against the selection, check the four portfolio sitemap entries and check the canonical origin in `apps/web/astro.config.mjs`. Fix the build and rerun it without editing the generated selection.

For an integration build, set `BLOG_EXPECT_ARTICLES` to the comma-separated slugs selected by the private manifest. Do not put real article text into public test fixtures or uploaded public CI artifacts.
