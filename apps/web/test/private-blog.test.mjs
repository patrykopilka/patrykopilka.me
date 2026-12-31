import test from 'node:test';
import assert from 'node:assert/strict';
import { parseManifest, validateArticle, chooseContentSource } from '../../../scripts/prepare-private-blog.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const entry = { slug: 'example', file: 'published/example.mdx' };
const manifest = (articles) => JSON.stringify({ version: 1, articles });
const article = '---\ntitle: Example\nslug: example\ndraft: false\ndate: 2026-01-01\n---\nA synthetic example.';
const scriptsRoot = fileURLToPath(new URL('../../../scripts/', import.meta.url));
const webRoot = fileURLToPath(new URL('../', import.meta.url));
const base = 'https://api.github.com/repos/owner/private-content';
const sha = 'a'.repeat(40);
const referenceURL = `${base}/git/ref/heads/main`;
const manifestURL = `${base}/contents/published.json?ref=${sha}`;
const articleURL = `${base}/contents/${entry.file}?ref=${sha}`;
const credentials = { BLOG_CONTENT_REPOSITORY: 'owner/private-content', BLOG_CONTENT_TOKEN: 'synthetic-test-token' };
const production = { CF_PAGES: '1', CF_PAGES_BRANCH: 'main', ...credentials };
const safeFailure = 'Private content preparation failed. Check the production-only configuration, repository visibility and published manifest.\n';
const encodedFile = (text) => ({ type: 'file', encoding: 'base64', size: Buffer.byteLength(text), content: Buffer.from(text).toString('base64') });
const responses = () => ({
  [referenceURL]: { object: { type: 'commit', sha } },
  [base]: { private: true },
  [manifestURL]: encodedFile(manifest([entry])),
  [articleURL]: encodedFile(article),
});

// Run a copy of the real CLI in an isolated tree. The script derives its output
// directory from import.meta.url, so these tests cannot alter a concurrent build.
function runPreparation(t, { env = production, responseBodies = responses(), error } = {}) {
  // Keep the copy under the workspace so its imports resolve the installed parsers.
  const directory = mkdtempSync(join(webRoot, '.private-blog-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const copiedScript = join(directory, 'scripts', 'prepare-private-blog.mjs');
  const destination = join(directory, 'apps/web/src/content/blog/private');
  mkdirSync(dirname(copiedScript), { recursive: true });
  mkdirSync(destination, { recursive: true });
  const selection = join(directory, 'apps/web/.astro/published-slugs.json');
  mkdirSync(dirname(selection), { recursive: true });
  writeFileSync(selection, '["stale"]');
  for (const name of ['prepare-private-blog.mjs', 'blog-markup.mjs'])
    copyFileSync(join(scriptsRoot, name), join(directory, 'scripts', name));
  writeFileSync(join(destination, 'stale.mdx'), 'Synthetic stale manuscript.');
  writeFileSync(join(directory, 'responses.json'), JSON.stringify({ responseBodies, error }));
  const preload = join(directory, 'mock-fetch.mjs');
  writeFileSync(preload, `
    import { appendFileSync, readFileSync } from 'node:fs';
    const { responseBodies, error } = JSON.parse(readFileSync(new URL('./responses.json', import.meta.url), 'utf8'));
    globalThis.fetch = async (url, options) => {
      appendFileSync(new URL('./requests.jsonl', import.meta.url), JSON.stringify({ url, redirect: options.redirect }) + '\\n');
      // Exercise real header validation without ever making a network request.
      new Request(url, options);
      if (error) throw new Error(error);
      if (!Object.hasOwn(responseBodies, url)) throw new Error('Unexpected mocked content request.');
      const body = responseBodies[url];
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 });
    };
  `);
  const result = spawnSync(process.execPath, ['--import', preload, copiedScript], {
    cwd: directory,
    env: { ...env },
    encoding: 'utf8',
    timeout: 10000,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  const log = join(directory, 'requests.jsonl');
  const requests = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
  return { ...result, destination, requests, selection, directory, copiedScript };
}

test('only explicit safe published paths are accepted', () => {
  assert.deepEqual(parseManifest(manifest([entry])), [entry]);
  assert.deepEqual(parseManifest(manifest([])), []);
  for (const file of ['drafts/secret.mdx', '../secret.mdx', 'published/../../secret.mdx', 'published/a.js', 'https://example.org/a.mdx'])
    assert.throws(() => parseManifest(manifest([{ ...entry, file }])));
  assert.throws(() => parseManifest(manifest([entry, entry])));
  for (const slug of [undefined, null, 123, ['example']])
    assert.throws(() => parseManifest(manifest([{ ...entry, slug }])));
  assert.throws(() => parseManifest(manifest([{ ...entry, slug: 'hello-world' }])));
});

test('the manuscript must explicitly be publishable and match its route', () => {
  assert.equal(validateArticle(article, 'example'), article);
  for (const body of [article.replace('draft: false', 'draft: true'), article.replace('draft: false\n', ''), article.replace('slug: example', 'slug: other'), article.replace('draft: false', 'draft: false\ndraft: true')])
    assert.throws(() => validateArticle(body, 'example'));
});

test('only Cloudflare main can fetch private content', () => {
  assert.equal(chooseContentSource({ CF_PAGES: '1', CF_PAGES_BRANCH: 'main', ...credentials }).kind, 'github');
  assert.equal(chooseContentSource({ CF_PAGES: '1', CF_PAGES_BRANCH: 'feature', ...credentials }).kind, 'none');
  assert.equal(chooseContentSource({ CF_PAGES: '1', ...credentials }).kind, 'none');
  assert.throws(() => chooseContentSource({ CF_PAGES: '1', CF_PAGES_BRANCH: 'main' }));
  assert.equal(chooseContentSource({ CI: 'true', BLOG_CONTENT_DIR: '/synthetic/private' }).kind, 'none');
  assert.equal(chooseContentSource({}).kind, 'none');
  assert.equal(chooseContentSource({ BLOG_CONTENT_DIR: '/synthetic/private' }).kind, 'local');
});

test('private generated manuscripts and compiled output cannot be accidentally added', () => {
  const ignored = execFileSync('git', ['check-ignore', 'src/content/blog/private/example.mdx', 'dist/blog/example/index.html'], { encoding: 'utf8', cwd: webRoot });
  assert.match(ignored, /src\/content\/blog\/private\/example\.mdx/);
  assert.match(ignored, /dist\/blog\/example\/index\.html/);
  const tracked = execFileSync('git', ['ls-files', 'src/content/blog/private', 'dist'], { encoding: 'utf8', cwd: webRoot });
  assert.equal(tracked.trim(), '');
});

test('GitHub preparation reads only a ref, metadata and commit-pinned allowlisted files', (t) => {
  const second = { slug: 'second-note', file: 'published/second-note.md' };
  const secondArticle = article.replace('slug: example', 'slug: second-note');
  const secondURL = `${base}/contents/${second.file}?ref=${sha}`;
  const responseBodies = responses();
  responseBodies[manifestURL] = encodedFile(manifest([entry, second]));
  responseBodies[secondURL] = encodedFile(secondArticle);
  const result = runPreparation(t, { responseBodies });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.deepEqual(result.requests, [referenceURL, base, manifestURL, articleURL, secondURL].map(url => ({ url, redirect: 'error' })));
  assert.equal(result.requests.some(({ url }) => /\/commits(?:\/|\?)|\/drafts\//.test(url)), false);
  assert.deepEqual(readdirSync(result.destination).sort(), ['example.mdx', 'second-note.md']);
  assert.equal(readFileSync(join(result.destination, 'example.mdx'), 'utf8'), article);
  assert.equal(readFileSync(join(result.destination, 'second-note.md'), 'utf8'), secondArticle);
  assert.doesNotMatch(result.stdout + result.stderr, /synthetic-test-token|A synthetic example/);
});

test('preview and CI runs never fetch and remove stale generated manuscripts', (t) => {
  for (const env of [
    { ...production, CF_PAGES_BRANCH: 'feature', BLOG_CONTENT_DIR: '/must-not-be-read' },
    { CF_PAGES: '1', ...credentials, BLOG_CONTENT_DIR: '/must-not-be-read' },
    { CI: 'true', ...credentials, BLOG_CONTENT_DIR: '/must-not-be-read' },
  ]) {
    const result = runPreparation(t, { env, error: 'Fetch must never run.' });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.requests, []);
    assert.equal(existsSync(result.destination), false);
    assert.equal(existsSync(result.selection), false);
  }
});

test('production requires both credentials and clears stale content before failing', (t) => {
  for (const key of ['BLOG_CONTENT_REPOSITORY', 'BLOG_CONTENT_TOKEN']) {
    const env = { ...production };
    delete env[key];
    const result = runPreparation(t, { env });
    assert.equal(result.status, 1);
    assert.equal(result.stderr, safeFailure);
    assert.deepEqual(result.requests, []);
    assert.equal(existsSync(result.destination), false);
  }
});

test('public source repositories and draft paths fail before any manuscript fetch', (t) => {
  const publicRepository = responses();
  publicRepository[base] = { private: false };
  const invalidManifest = responses();
  invalidManifest[manifestURL] = encodedFile(manifest([{ ...entry, file: 'drafts/secret.mdx' }]));
  for (const [responseBodies, expectedURLs] of [
    [publicRepository, [referenceURL, base]],
    [invalidManifest, [referenceURL, base, manifestURL]],
  ]) {
    const result = runPreparation(t, { responseBodies });
    assert.equal(result.status, 1);
    assert.equal(result.stderr, safeFailure);
    assert.deepEqual(result.requests.map(({ url }) => url), expectedURLs);
    assert.equal(existsSync(result.destination), false);
  }
});

test('CLI failures never echo arbitrary errors, malformed credentials or manuscript text', (t) => {
  const secret = 'synthetic-credential-sentinel';
  const manuscript = 'synthetic-private-manuscript-sentinel';
  const malformedResponse = responses();
  malformedResponse[referenceURL] = manuscript;
  const malformedManifest = responses();
  malformedManifest[manifestURL] = encodedFile(manuscript);
  for (const scenario of [
    { error: `Authorization: Bearer ${secret}; ${manuscript}` },
    { env: { ...production, BLOG_CONTENT_TOKEN: `${secret}\nmalformed` } },
    { responseBodies: malformedResponse },
    { responseBodies: malformedManifest },
  ]) {
    const result = runPreparation(t, scenario);
    assert.equal(result.status, 1);
    assert.equal(result.stderr, safeFailure);
    assert.equal((result.stdout + result.stderr).includes(secret), false);
    assert.equal((result.stdout + result.stderr).includes(manuscript), false);
    assert.equal(existsSync(result.destination), false);
  }
});

test('production rejects an empty selection, missing file or truncated body before staging', (t) => {
  const empty = responses(), missing = responses(), truncated = responses();
  empty[manifestURL] = encodedFile(manifest([]));
  delete missing[articleURL];
  truncated[articleURL].size++;
  for (const responseBodies of [empty, missing, truncated]) {
    const result = runPreparation(t, { responseBodies });
    assert.equal(result.status, 1);
    assert.equal(result.stderr, safeFailure);
    assert.equal(existsSync(result.destination), false);
    assert.equal(existsSync(result.selection), false);
  }
});

const site = 'https://patrykopilka.me';
const sitemapEntry = url => `<url><loc>${url}</loc></url>`;
const linkTo = route => `<a href="${route}">Link</a>`;
const allTopics = '<a href="/blog/">All topics</a>';
const overrideLabel = link => link.replace('<a ', '<a aria-labelledby="wrong" ') + '<span hidden id="wrong">Wrong</span>';
const filter = (route, label, count) => `<a href="${route}" aria-label="${label}, ${count} ${count === 1 ? 'article' : 'articles'}">${label} <span class="topic-count" aria-hidden="true">${count}</span></a>`;
const featured = '<a class="featured-article featured-text-only" href="/blog/hello-world/"><div class="featured-copy"><h2>Latest</h2></div></a>';
const row = (route, href = route) => `<article data-article-slug="${route.split('/')[2]}"><h2>${linkTo(href)}</h2></article>`;
const results = routes => routes.length ? `<section class="older-posts">${routes.map(route => row(route)).join('')}</section>` : '';

function syntheticBuild(t, env = production, slugs = [entry.slug]) {
  const responseBodies = responses();
  const entries = slugs.map(slug => ({ slug, file: `published/${slug}.mdx` }));
  responseBodies[manifestURL] = encodedFile(manifest(entries));
  for (const { slug, file } of entries)
    responseBodies[`${base}/contents/${file}?ref=${sha}`] = encodedFile(article.replace('slug: example', `slug: ${slug}`));
  const { status, directory, copiedScript, selection } = runPreparation(t, { env, responseBodies });
  assert.equal(status, 0);
  const dist = join(directory, 'apps/web/dist');
  const articles = ['/blog/hello-world/'];
  if (existsSync(selection)) {
    assert.deepEqual(JSON.parse(readFileSync(selection, 'utf8')), slugs);
    articles.push(...slugs.map(slug => `/blog/${slug}/`));
  }
  const intro = '/blog/topics/intro/';
  const routes = ['/blog/', intro, ...articles];
  const filters = `<nav class="journal-topics journal-topics-bar">${allTopics}${filter(intro, 'Intro', articles.length)}</nav>`;
  const index = join(dist, 'blog/index.html');
  const topic = join(dist, intro, 'index.html');
  const page = join(dist, 'blog/example/index.html');
  const sitemap = join(dist, 'sitemap.xml');
  const log = join(directory, 'requests.jsonl');
  const preload = join(directory, 'mock-fetch.mjs');
  const requests = () => existsSync(log) ? readFileSync(log, 'utf8') : '';
  const beforeVerification = requests();
  for (const route of routes) {
    const type = articles.includes(route) ? 'article' : 'website';
    const main = type === 'article'
      ? `<h1>Article</h1><nav class="journal-topics">${linkTo(intro)}</nav><article></article>`
      : `<section class="journal-intro"><h1>${route === '/blog/' ? 'Journal' : 'Intro'}</h1></section>` +
        filters + (route === '/blog/' ? featured + results(articles.slice(1)) : results(articles));
    mkdirSync(join(dist, route), { recursive: true });
    writeFileSync(join(dist, route, 'index.html'),
      `<head><link rel="canonical" href="${site}${route}"><meta property="og:type" content="${type}"></head>` +
      `<header>${linkTo('#main')}${linkTo('/blog/')}</header><main id="main">${main}</main><footer>${linkTo('/')}</footer>`);
  }
  writeFileSync(sitemap, [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...['/', '/about/', '/projects/', '/resume/'].map(route => sitemapEntry(site + route)),
    '</urlset>',
  ].join('\n'));

  function verify(expectedStatus) {
    const result = spawnSync(process.execPath, ['--import', preload, copiedScript, '--verify'], { env, encoding: 'utf8' });
    assert.equal(result.status, expectedStatus, result.stderr);
    assert.equal(requests(), beforeVerification);
    if (expectedStatus === 1) assert.match(result.stderr, /^Article verification failed\./);
    assert.doesNotMatch(result.stdout + result.stderr, /synthetic-test-token|sentinel/i);
  }

  async function expectRejections(changes) {
    for (const [name, file, from, to] of changes) {
      await t.test(name, () => {
        const original = readFileSync(file, 'utf8');
        assert.ok(original.includes(from));
        writeFileSync(file, original.replace(from, to));
        try { verify(1); } finally { writeFileSync(file, original); }
      });
    }
  }
  return { verify, expectRejections, dist, index, topic, page, sitemap, selection };
}

test('the Journal can feature a complete series once while topics keep ordinary rows', async (t) => {
  const slugs = ['one', 'two', 'three'];
  const { verify, expectRejections, index, topic } = syntheticBuild(t, production, slugs);
  const routes = slugs.map(slug => `/blog/${slug}/`);
  const earlier = results(['/blog/hello-world/']);
  const parts = slugs.map((slug, i) => `<li data-article-slug="${slug}">
    <a class="part" href="${routes[i]}" aria-labelledby="part-${i} name-${i}">
      <span class="serial" id="part-${i}"><span>Part </span>0${i + 1}</span>
      <div class="piece"><h3 id="name-${i}">Title ${slug}</h3></div>
    </a></li>`);
  const series = `<section class="featured-series" aria-labelledby="series-name">
    <div class="series-spread"><header class="series-mast"><h2 id="series-name">Series</h2></header>
    <ol class="series-list">${parts.join('')}</ol></div></section>`;
  writeFileSync(index, readFileSync(index, 'utf8').replace(featured + results(routes), series + earlier));
  verify(0);
  await expectRejections([
    ['simultaneous series and standalone feature', index, earlier, featured],
    ['series on topic page', topic, results(['/blog/hello-world/', ...routes]), series + earlier],
    ['incomplete series with final link elsewhere', index, parts[2], linkTo(routes[2])],
    ['mismatched part slug', index, 'data-article-slug="two"', 'data-article-slug="one"'],
    ['mislabelled part', index, 'aria-labelledby="part-1 name-1"', 'aria-labelledby="part-1 name-0"'],
    ['repeated part number', index, '</span>02</span>', '</span>01</span>'],
    ['hidden series title', index, 'Title two', '<span hidden>$&</span>'],
    ['extra fallback link', index, '</ol>', `$&<noscript>${linkTo(routes[0])}</noscript>`],
    ['part repeated in earlier notes', index, earlier, results(['/blog/hello-world/', routes[0]])],
  ]);

  const latest = `<section class="newest" aria-label="Latest article">
    <a class="lead" data-article-slug="hello-world" href="/blog/hello-world/" aria-labelledby="new-title">
      <div><time datetime="2026-12-25">December 25, 2026</time><h2 id="new-title">Latest</h2></div>
    </a></section>`;
  writeFileSync(index, readFileSync(index, 'utf8').replace(series + earlier, latest + series));
  verify(0);
  await expectRejections([
    ['latest article after the series', index, latest + series, series + latest],
    ['latest article without a series', index, series, results(routes)],
    ['latest article repeated in earlier notes', index, series, series + earlier],
    ['incorrect latest slug', index, 'data-article-slug="hello-world"', 'data-article-slug="other"'],
    ['mislabelled latest article', index, 'aria-labelledby="new-title"', 'aria-labelledby="series-name"'],
    ['hidden latest title', index, '<h2 id="new-title">', '<h2 hidden id="new-title">'],
    ['second latest link in fallback', index, latest, latest.replace('</section>', `<noscript>${linkTo(routes[0])}</noscript></section>`)],
  ]);
});

test('postbuild rejects hidden article destinations without rejecting unrelated raw HTML', async (t) => {
  const { page, verify, expectRejections } = syntheticBuild(t);
  const heading = '<h2 data-article-section id="example">Example</h2>';
  const body = `<aside class="contents"><nav>${linkTo('#example')}</nav></aside>
    <article class="article-body"><div hidden><h2>Raw example</h2></div>${heading}</article>`;
  writeFileSync(page, readFileSync(page, 'utf8').replace('<article></article>', body));
  verify(0);
  await expectRejections([
    ['hidden section ancestor', page, heading, '<div hidden>$&</div>'],
    ['inert heading', page, heading, heading.replace('<h2 ', '<h2 inert ')],
    ['hidden fallback section', page, '</article>', '<noscript><div hidden><h2 data-article-section id="more">More</h2></div></noscript>$&'],
    ['hidden widget', page, '</article>', '<section hidden id="byte-lab" data-byte-lab></section>$&'],
  ]);
});

test('the pinned selection must render as articles linked by the legacy Journal', (t) => {
  const { verify, page, index, sitemap, selection } = syntheticBuild(t);
  verify(0);
  for (const [file, from, to] of [
    [page, 'content="article"', 'content="website"'],
    [page, '</head>', '<link rel="canonical" href="https://foreign.invalid/blog/example/"></head>'],
    [page, 'rel="canonical"', 'rel="canonical" href="https://foreign.invalid/blog/example/"'],
    [page, '/blog/example/', '/blog/other/'],
    [page, '/blog/example/', '/blog/example/?query'],
    [index, 'href="/blog/example/"', 'href="/"'],
    [sitemap, '</urlset>', sitemapEntry(site + '/blog/example/') + '</urlset>'],
    [selection, '["example"]', 'Synthetic manuscript sentinel'],
  ]) {
    const original = readFileSync(file, 'utf8');
    writeFileSync(file, original.replace(from, to));
    verify(1);
    writeFileSync(file, original);
  }
  rmSync(page);
  verify(1);
});

test('verification requires live links, unambiguous head metadata and real sitemap entries', async (t) => {
  const { expectRejections, page, index, topic, sitemap } = syntheticBuild(t);
  const link = linkTo('/blog/example/');
  const canonical = `<link rel="canonical" href="${site}/blog/example/">`;
  const type = '<meta property="og:type" content="article">';
  const entry = sitemapEntry(site + '/about/');
  await expectRejections([
    ['foreign Journal base', index, '</head>', '<base href="https://foreign.invalid/">$&'],
    ['different scheme on the same host', index, '</head>', '<base href="http://patrykopilka.me/">$&'],
    ['scheme-relative base in topic body', topic, '</main>', '<BASE HREF="//foreign.invalid/">$&'],
    ['foreign article base after a target-only base', page, '</head>', '<base target="_self"><base href="https://foreign.invalid/">$&'],
    ['commented Journal link', index, link, '<!--$&-->'],
    ['Journal link in script text', index, link, `<script>const link = '$&';</script>`],
    ['Journal link in template', index, link, '<template>$&</template>'],
    ['commented topic link', page, '<a href="/blog/topics/intro/">Link</a>', '<!--$&-->'],
    ['commented canonical', page, canonical, '<!--$&-->'],
    ['partial canonical token', page, 'rel="canonical"', "rel='canonical-broken'"],
    ['duplicate canonical href', page, canonical, `<link rel="canonical" href="${site}/blog/example/" href="/">`],
    ['og:type in script text', page, type, `<script>const type = '$&';</script>`],
    ['og:type in template', page, type, '<template>$&</template>'],
    ['og:type outside the head', page, type + '</head>', '</head><body>' + type],
    ['duplicate og:type', page, type, type + type],
    ['conflicting og:type', page, type, type + '<meta content="website" property="og:type">'],
    ['duplicate og:type content', page, type, '<meta property="og:type" content="article" content="website">'],
    ['commented sitemap entry', sitemap, entry, '<!--$&-->'],
    ['missing live loc', sitemap, entry, `<url><!--<loc>${site}/about/</loc>--></url>`],
    ['misplaced loc', sitemap, entry, `<loc>${site}/about/</loc>`],
    ['duplicate sitemap entry', sitemap, entry, entry + entry],
    ['wrong sitemap namespace', sitemap, 'www.sitemaps.org', 'foreign.invalid'],
    ['malformed XML comment', sitemap, '</urlset>', '<!--sentinel -- invalid--></urlset>'],
    ['unclosed sitemap root', sitemap, '</urlset>', ''],
  ]);
});

test('article prose may use relative links while generated routes stay canonical', async (t) => {
  const { verify, expectRejections, page, index, topic, sitemap } = syntheticBuild(t);
  const article = readFileSync(page, 'utf8');
  for (const href of ['../hello-world', '../hello-world/index.html', '../%68ello-world/', '../hello-world?view=full#main', '/blog#main']) {
    await t.test(href, () => {
      writeFileSync(page, article.replace('</article>', linkTo(href) + '</article>'));
      verify(0);
    });
  }
  writeFileSync(page, article);
  await expectRejections([
    ['missing sibling', page, '</article>', linkTo('../unpublished') + '$&'],
    ['missing fallback sibling', page, '</article>', `<noscript>${linkTo('../stale/index.html#main')}</noscript>$&`],
    ['encoded slash before a published slug', page, '</article>', linkTo(site + '/blog%2Fhello-world/') + '$&'],
    ['encoded prefix and slash in a fallback link', page, '</article>',
      `<noscript>${linkTo(site + '/%62log%2fstale/')}</noscript>$&`],
    ['noncanonical Journal result', index, linkTo('/blog/example/'), linkTo('/blog/example/index.html')],
    ['encoded stale Journal link', index, '</main>', linkTo(site + '/%62log/stale/') + '$&'],
    ['encoded published topic listing link', topic, '</main>', linkTo('/bl%6Fg/example/') + '$&'],
    ['encoded extra sitemap entry', sitemap, '</urlset>', sitemapEntry(site + '/%62log/stale/') + '$&'],
    ['noncanonical sitemap entry', sitemap, sitemapEntry(site + '/about/'), sitemapEntry(site + '/about')],
  ]);
  writeFileSync(page, article.replace('</article>',
    `<noscript>${linkTo('../hello-world/index.html#main')}</noscript>${linkTo('https://other.example/blog/reference/')}</article>`));
  verify(0);
});

test('SVG anchors use href before xlink:href in articles and listings', async (t) => {
  const { verify, expectRejections, page, index, topic } = syntheticBuild(t);
  const svg = attrs => `<svg xmlns:xlink="http://www.w3.org/1999/xlink"><a ${attrs}><text>Read</text></a></svg>`;
  const published = site + '/blog/hello-world/';
  const stale = site + '/blog/stale/';
  const broken = svg(`xlink:href="${published}" href="${stale}"`);
  const encoded = svg(`xlink:href="${published}" href="${site}/blog%2Fhello-world/"`);
  await expectRejections([
    ['stale href after xlink:href', page, '</article>', broken + '$&'],
    ['stale href before xlink:href', page, '</article>', svg(`href="${stale}" xlink:href="${published}"`) + '$&'],
    ['encoded slash in fallback href', page, '</article>', `<noscript>${encoded}</noscript>$&`],
    ['stale Journal fallback href', index, '</main>', `<noscript>${broken}</noscript>$&`],
    ['stale xlink:href without href', topic, '</main>', svg(`xlink:href="${stale}"`) + '$&'],
  ]);
  const valid = svg(`xlink:href="${stale}" href="${published}"`) +
    svg(`href="${published}" xlink:href="${stale}"`) + svg(`xlink:href="${published}"`);
  writeFileSync(page, readFileSync(page, 'utf8').replace('</article>', `${valid}<noscript>${valid}</noscript>$&`));
  verify(0);
});

test('image maps follow the same article, listing and result link rules as anchors', async (t) => {
  const { verify, expectRejections, page, index, topic } = syntheticBuild(t);
  const image = '<img src="/favicon.svg" alt="Notes" usemap="#notes">';
  const map = href => `<map name="notes"><area shape="default" href="${href}" alt="Read"></map>`;
  const imageMap = href => image + map(href);
  const stale = imageMap(site + '/blog/stale/');
  const published = site + '/blog/hello-world/';
  await expectRejections([
    ['stale article area', page, '</article>', stale + '$&'],
    ['stale fallback area', page, '</article>', `<noscript>${stale}</noscript>$&`],
    ['encoded slash in an article area', page, '</article>', imageMap(site + '/%62log%2Fhello-world/') + '$&'],
    ['stale Journal area outside results', index, '</main>', stale + '$&'],
    ['second link in a topic result', topic, '</h2></article>', '</h2>' + imageMap(published) + '</article>'],
    ['hidden map in a topic result', topic, '</article>', imageMap(published).replace('<map ', '<map hidden ') + '$&'],
    ['hidden area in a Journal result', index, '</article>', imageMap(published).replace('<area ', '<area hidden ') + '$&'],
    ['fallback image uses a map outside its row', topic, '</article>', `<noscript>${image}</noscript>$&${map(published)}`],
    ['featured image uses a separate map', index, featured, map(published) + featured.replace('</a>', image + '</a>')],
  ]);
  const original = readFileSync(page, 'utf8');
  for (const href of [published, 'https://other.example/blog/reference/']) {
    writeFileSync(page, original.replace('</article>', imageMap(href) + '$&'));
    verify(0);
  }
});

test('a same-origin base must keep fragment links on their own page in each scripting mode', async (t) => {
  const { verify, expectRejections, index, topic, page } = syntheticBuild(t);
  for (const [name, file] of [['Journal', index], ['topic', topic], ['article', page]]) {
    await expectRejections([
      [`${name} base redirects skip link to a published page`, file, '</head>', '<base href="/blog/hello-world/">$&'],
      [`${name} fallback base redirects skip link to a missing page`, file, '</main>', '<noscript><base href="/blog/stale/"></noscript>$&'],
    ]);
  }
  writeFileSync(page, readFileSync(page, 'utf8').replace('</head>', '<noscript><base href="./"></noscript>$&'));
  verify(0);
});

test('filter names and counts must agree with their destination pages', async (t) => {
  const { expectRejections, index, topic } = syntheticBuild(t);
  const route = '/blog/topics/intro/';
  const current = filter(route, 'Intro', 2);
  await expectRejections([
    ['both names wrong on Journal', index, current, filter(route, 'Other', 2)],
    ['both names wrong on topic', topic, current, filter(route, 'Other', 2)],
    ['unrelated heading', topic, '<h1>Intro</h1>', '<h1>Other</h1>'],
    ['commented heading', topic, '<h1>Intro</h1>', '<!--$&-->'],
    ['wrong accessible name', index, 'Intro, 2 articles', 'Other, 2 articles'],
    ['aria-labelledby overrides the Journal filter', index, current, overrideLabel(current)],
    ['aria-labelledby overrides All topics', topic, allTopics, overrideLabel(allTopics)],
    ['missing All topics filter', topic, allTopics, ''],
    ['hidden All topics label', index, allTopics, '<a href="/blog/"><span aria-hidden="true">All topics</span></a>'],
    ['partly hidden All topics label', topic, allTopics, '<a href="/blog/">All <span aria-hidden="true">topics</span></a>'],
    ['nested aria-label changes All topics', index, allTopics,
      '<a href="/blog/"><span aria-label="Wrong">All topics</span></a>'],
    ['nested aria-labelledby changes All topics', topic, allTopics,
      '<a href="/blog/">All <span><span aria-labelledby="wrong">topics</span></span></a><span hidden id="wrong">Wrong</span>'],
    ['image role title overrides All topics', index, allTopics,
      '<a href="/blog/"><span role="img" title="Wrong">All topics</span></a>'],
    ['progress value changes All topics', topic, allTopics,
      '<a href="/blog/">All topics<progress value="5" max="10"></progress></a>'],
    ['wrong name for All topics', index, allTopics, '<a href="/blog/" aria-label="Other">All topics</a>'],
    ['filter hidden from assistive technology', topic, current, current.replace('<a ', '<a aria-hidden="true" ')],
    ['filter bar hidden from assistive technology', index, '<nav ', '<nav aria-hidden="true" '],
    ['incorrect count and label', topic, current, filter(route, 'Intro', 1)],
  ]);
});

test('blog verification checks pages with scripting enabled and disabled', async (t) => {
  const { expectRejections, index, topic, page } = syntheticBuild(t);
  const base = '<noscript><base href="https://foreign.invalid/"></noscript>';
  const encodedBase = '<NoScript><BaSe HrEf="&#47;&#47;foreign.invalid/"></NoScript>';
  const example = '/blog/example/';
  const stale = `<noscript>${linkTo('/blog/stale/')}</noscript>`;
  const foreign = `<NoScript>${linkTo('https://foreign.invalid/blog/example/')}</NoScript>`;
  await expectRejections([
    ['noscript base in Journal head', index, '</head>', base + '$&'],
    ['encoded noscript base in topic body', topic, '</main>', encodedBase + '$&'],
    ['encoded noscript base in article head', page, '</head>', encodedBase + '$&'],
    ['noscript base in article body', page, '</article>', base + '$&'],
    ['stale Journal fallback outside results', index, '</main>', stale + '$&'],
    ['foreign Journal fallback outside results', index, '</main>', foreign + '$&'],
    ['stale topic fallback outside results', topic, '</main>', stale + '$&'],
    ['foreign topic fallback outside results', topic, '</main>', foreign + '$&'],
    ['stale article fallback link', page, '</article>', stale + '$&'],
    ['second article h1 in fallback', page, '</article>', '<noscript><h1>Other title</h1></noscript>$&'],
    ['skipped article heading level in fallback', page, '</article>', '<noscript><h3>Skipped</h3></noscript>$&'],
    ['fallback duplicates main ID', page, '</article>', '<noscript><p id="main">Other</p></noscript>$&'],
    ['fallback heading cannot fill a gap with scripting on', page, '</article>', '<noscript><h2>Example</h2></noscript><h3>Skipped</h3>$&'],
    ['fallback changes topic heading', topic, '<h1>', '<h1><noscript>Other </noscript>'],
    ['fallback changes filter label', index, '>Intro <span', '><noscript>Other </noscript>Intro <span'],
    ['featured title only in noscript', index, 'Latest', '<noscript>$&</noscript>'],
    ['result title only in noscript', topic, linkTo(example), `<a href="${example}"><noscript>Link</noscript></a>`],
    ['second Journal title link in noscript', index, linkTo(example), '$&<noscript>$&</noscript>'],
    ['second topic title link in noscript', topic, linkTo(example), '$&<noscript><span>$&</span></noscript>'],
  ]);
});

test('only the Journal feature and individual result headings can list articles', async (t) => {
  const { expectRejections, index, topic } = syntheticBuild(t);
  const example = '/blog/example/';
  const first = '/blog/hello-world/';
  const older = results([example]);
  const both = results([first, example]);
  await expectRejections([
    ['Journal feature moved to header', index, featured, '<header>$&</header>'],
    ['Journal feature missing its title', index, '<h2>Latest</h2>', ''],
    ['Journal feature with empty title', index, '<h2>Latest</h2>', '<h2> </h2>'],
    ['Journal feature replaced by another older row', index, featured + older, both],
    ['Journal older rows moved to sidebar', index, older, '<aside>$&</aside>'],
    ['Journal older rows outside main', index, older + '</main><footer>', '</main><footer>' + older],
    ['duplicate Journal feature', index, featured, '$&$&'],
    ['duplicate Journal older row', index, row(example), '$&$&'],
    ['missing topic row', topic, row(example), ''],
    ['duplicate topic row', topic, row(example), '$&$&'],
    ['topic row replaced by feature', topic, both, featured + older],
    ['topic link moved to footer', topic, both + '</main><footer>', results([first]) + '</main><footer>' + linkTo(example)],
    ['topic links swapped between rows', topic, row(first) + row(example), row(first, example) + row(example, first)],
    ['title link wrapped instead of directly in the heading', topic, linkTo(example), '<span>$&</span>'],
    ['second Journal link to the same article', index, linkTo(example), `$&<span><a href="${example}"></a></span>`],
    ['second topic link to another listed article', topic, linkTo(example), `<span><em>${linkTo(first)}</em></span>$&`],
    ['unlinked title beside an empty anchor', topic, linkTo(example), `Link<a href="${example}"></a>`],
    ['only the decorative arrow is linked', topic, linkTo(example), `<a href="${example}"><span aria-hidden="true">↗</span></a>`],
    ['inert result link', topic, linkTo(example), `<a inert href="${example}">Link</a>`],
    ['topic links combined in one heading', topic, '</h2></article><article data-article-slug="example"><h2>', ''],
    ['topic headings combined in one row', topic, '</article><article data-article-slug="example">', ''],
    ['topic link in row description', topic, row(example), `<article data-article-slug="example"><p>${linkTo(example)}</p></article>`],
  ]);
});

test('valid markup tolerates attribute order, HTML casing and inert decoys', (t) => {
  const { verify, page, index, topic, sitemap } = syntheticBuild(t);
  const stale = '<a href="/blog/stale/">Stale</a>';
  const foreignBase = '<base href="https://foreign.invalid/">';
  writeFileSync(index, readFileSync(index, 'utf8')
    .replace(allTopics, '<a href="/blog/" aria-label="All topics"><span aria-hidden="true">All topics</span></a>')
    .replace('<head>', `<head><base href="${site}/blog/">`)
    .replace('</main>', `<noscript>${linkTo('/')}${linkTo('/blog/example/')}<template>${stale}</template></noscript>$&`)
    .replace('<a href="/blog/example/">', `<A title="1 > 0" HREF='${site}/blog/example/'>`)
    + `<!--${stale}--><script>const link = '${stale}';</script><template>${stale}</template>`);
  writeFileSync(topic, readFileSync(topic, 'utf8')
    .replace(linkTo('/blog/example/'), `
      <a href="/blog/example/"><span><em>Link</em></span><span aria-hidden="true">↗</span></a>
      <span inert>$&</span><span hidden>$&</span><template>${stale}</template>`));
  writeFileSync(page, `
    <head>
      <!--${foreignBase}--><script>const base = '${foreignBase}';</script><template>${foreignBase}</template>
      <!--<link rel="canonical" href="/blog/stale/">-->
      <script>const text = '</head><meta property="og:type" content="website">';</script>
      <LINK HREF='${site}/blog/example/' REL='alternate CANONICAL'>
      <META CONTENT='article' PROPERTY='og:type'>
    </head>
    <main id="main"><h1>Article</h1><nav aria-label="Article topics" class="journal-topics"><a href="/blog/topics/intro/">Intro</a></nav>
      <noscript>
        <h2 id="alternative">Alternative</h2>
        <a href="/blog/hello-world/#more">Read more</a>
        <a href="https://example.org/blog/reference/">External reference</a>
        <!--${foreignBase}--><template>${foreignBase}</template>
        <code>&lt;base href="https://foreign.invalid/"&gt;</code>
      </noscript>
    </main>`);
  writeFileSync(sitemap, readFileSync(sitemap, 'utf8')
    .replace('</urlset>', `<!--${sitemapEntry(site + '/blog/stale/')}--></urlset>`));
  verify(0);
});

test('the portfolio sitemap contains only the four canonical portfolio URLs', async (t) => {
  const { verify, expectRejections, sitemap, page } = syntheticBuild(t);
  verify(0);
  await expectRejections([
    ...['/', '/about/', '/projects/', '/resume/'].map(path =>
      [`missing ${path}`, sitemap, sitemapEntry(site + path), '']),
    ...['/blog', '/blog/', '/blog/topics/intro/', '/blog/hello-world/', '/%62log/example/',
      '/blog%2Fexample/', '/handoff/', '/404/', '/stale/'].map(path =>
      [`extra ${path}`, sitemap, '</urlset>', sitemapEntry(site + path) + '$&']),
    ...['/about/', site + '/%61bout/', site + '/about/?q=1', site + '/about/#main',
      'https://foreign.invalid/about/', 'https://journal.patrykopilka.me/'].map(url =>
      [`substitute ${url}`, sitemap, sitemapEntry(site + '/about/'), sitemapEntry(url)]),
    ['foreign article canonical', page, site + '/blog/example/', 'https://foreign.invalid/blog/example/'],
  ]);
});

test('extra files and stale or foreign links fail even when all selected articles are present', (t) => {
  const { verify, dist, index, topic, page, sitemap } = syntheticBuild(t);
  for (const path of ['blog/stale/index.html', 'blog/stale.html', 'blog/topics/stale/index.html']) {
    const file = join(dist, path);
    mkdirSync(dirname(file), { recursive: true });
    copyFileSync(page, file);
    verify(1);
    rmSync(file);
  }
  for (const url of [`${site}/blog/stale/`, 'https://foreign.invalid/blog/example/']) {
    for (const [file, extra] of [
      [index, `<a href="${url.replace(site, '')}">Extra</a>`],
      [topic, `<a href="${url.replace(site, '')}">Extra</a>`],
      [sitemap, sitemapEntry(url)],
    ]) {
      const original = readFileSync(file, 'utf8');
      writeFileSync(file, file === sitemap ? original.replace('</urlset>', extra + '</urlset>') : original + extra);
      verify(1);
      writeFileSync(file, original);
    }
  }
});

test('a sibling topic needs a valid filter and a tag outside the article body', async (t) => {
  const { verify, expectRejections, dist, index, topic, page, sitemap } = syntheticBuild(t);
  const route = '/blog/topics/other/';
  const extra = `<a href="${route}">Other</a>`;
  const sibling = filter(route, 'Other', 1);
  for (const file of [page, index, topic]) {
    const link = file === page ? extra : sibling;
    writeFileSync(file, readFileSync(file, 'utf8').replace('</nav>', link + '</nav>'));
  }
  mkdirSync(join(dist, route), { recursive: true });
  writeFileSync(join(dist, route, 'index.html'), readFileSync(topic, 'utf8')
    .replace(site + '/blog/topics/intro/', site + route).replace('<h1>Intro</h1>', '<h1>Other</h1>')
    .replace(row('/blog/hello-world/'), ''));
  verify(0);
  await expectRejections([
    ['valid topic is still a redirect', sitemap, '</urlset>', sitemapEntry(site + route) + '$&'],
    ['aria-labelledby overrides a sibling filter', topic, sibling, overrideLabel(sibling)],
  ]);
  writeFileSync(page, readFileSync(page, 'utf8').replace(extra, '').replace('</article>', extra + '</article>'));
  verify(1);
});

test('preview, CI and public local builds verify only public routes without fetching', (t) => {
  for (const env of [{ ...production, CF_PAGES_BRANCH: 'feature' }, { CI: 'true', ...credentials }, {}]) {
    const { verify, page, selection } = syntheticBuild(t, env);
    verify(0);
    writeFileSync(selection, '["example"]');
    verify(0);
    mkdirSync(dirname(page), { recursive: true });
    writeFileSync(page, 'Synthetic manuscript sentinel');
    verify(1);
  }
});

test('the Pages web workspace installs all build-time parsers directly', () => {
  // Pages runs npm install in apps/web, which skips root-only dependencies.
  const { dependencies, devDependencies } = JSON.parse(readFileSync(join(webRoot, 'package.json'), 'utf8'));
  for (const parser of ['inline-style-parser', 'parse5', 'saxes']) {
    assert.ok(dependencies?.[parser] || devDependencies?.[parser], `Missing web dependency: ${parser}`);
  }
});

test('direct workspace builds and development always run private-content preparation', () => {
  const { scripts } = JSON.parse(readFileSync(join(webRoot, 'package.json'), 'utf8'));
  assert.equal(scripts.prebuild, 'node ../../scripts/prepare-private-blog.mjs');
  assert.equal(scripts.postbuild, 'node ../../scripts/prepare-private-blog.mjs --verify');
  assert.equal(scripts.predev, 'node ../../scripts/prepare-private-blog.mjs');
});
