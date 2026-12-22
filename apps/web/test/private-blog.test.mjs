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

function syntheticBuild(t, env = production) {
  const { status, directory, copiedScript, selection } = runPreparation(t, { env });
  assert.equal(status, 0);
  const dist = join(directory, 'apps/web/dist');
  const routes = ['/blog/', '/blog/hello-world/', '/blog/topics/intro/'];
  if (existsSync(selection)) {
    assert.equal(readFileSync(selection, 'utf8'), '["example"]');
    routes.push('/blog/example/');
  }
  const link = route => `<a href="${route}">Link</a>`;
  const index = join(dist, 'blog/index.html');
  const page = join(dist, 'blog/example/index.html');
  const sitemap = join(dist, 'sitemap.xml');
  const log = join(directory, 'requests.jsonl');
  const preload = join(directory, 'mock-fetch.mjs');
  const requests = () => existsSync(log) ? readFileSync(log, 'utf8') : '';
  const beforeVerification = requests();
  for (const route of routes) {
    const type = route === '/blog/' || route.startsWith('/blog/topics/') ? 'website' : 'article';
    const body = type === 'website'
      ? ['#main', '/', ...routes].map(link).join('')
      : `<nav class="journal-topics">${link('/blog/topics/intro/')}</nav>`;
    mkdirSync(join(dist, route), { recursive: true });
    writeFileSync(join(dist, route, 'index.html'),
      `<head><link rel="canonical" href="${site}${route}"><meta property="og:type" content="${type}"></head>${body}`);
  }
  writeFileSync(sitemap, [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...['/', ...routes].map(route => sitemapEntry(site + route)),
    '</urlset>',
  ].join('\n'));

  function verify(expectedStatus) {
    const result = spawnSync(process.execPath, ['--import', preload, copiedScript, '--verify'], { env, encoding: 'utf8' });
    assert.equal(result.status, expectedStatus, result.stderr);
    assert.equal(requests(), beforeVerification);
    if (expectedStatus === 1) assert.match(result.stderr, /^Article verification failed\./);
    assert.doesNotMatch(result.stdout + result.stderr, /synthetic-test-token|sentinel/i);
  }
  return { verify, dist, index, page, sitemap, selection };
}

test('the pinned selection must render as articles linked by the Journal and sitemap', (t) => {
  const { verify, page, index, sitemap, selection } = syntheticBuild(t);
  verify(0);
  for (const [file, from, to] of [
    [page, 'content="article"', 'content="website"'],
    [page, '</head>', '<link rel="canonical" href="https://foreign.invalid/blog/example/"></head>'],
    [page, 'rel="canonical"', 'rel="canonical" href="https://foreign.invalid/blog/example/"'],
    [page, '/blog/example/', '/blog/other/'],
    [page, '/blog/example/', '/blog/example/?query'],
    [index, 'href="/blog/example/"', 'href="/"'],
    [sitemap, sitemapEntry(site + '/blog/example/'), ''],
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
  const { verify, page, index, sitemap } = syntheticBuild(t);
  const link = '<a href="/blog/example/">Link</a>';
  const canonical = `<link rel="canonical" href="${site}/blog/example/">`;
  const type = '<meta property="og:type" content="article">';
  const entry = sitemapEntry(site + '/blog/example/');
  for (const [name, file, from, to] of [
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
    ['missing live loc', sitemap, entry, `<url><!--<loc>${site}/blog/example/</loc>--></url>`],
    ['misplaced loc', sitemap, entry, `<loc>${site}/blog/example/</loc>`],
    ['duplicate sitemap entry', sitemap, entry, entry + entry],
    ['wrong sitemap namespace', sitemap, 'www.sitemaps.org', 'foreign.invalid'],
    ['malformed XML comment', sitemap, '</urlset>', '<!--sentinel -- invalid--></urlset>'],
    ['unclosed sitemap root', sitemap, '</urlset>', ''],
  ]) {
    await t.test(name, () => {
      const original = readFileSync(file, 'utf8');
      assert.ok(original.includes(from));
      writeFileSync(file, original.replace(from, to));
      try { verify(1); } finally { writeFileSync(file, original); }
    });
  }
});

test('valid markup tolerates attribute order, HTML casing and inert decoys', (t) => {
  const { verify, page, index, sitemap } = syntheticBuild(t);
  const stale = '<a href="/blog/stale/">Stale</a>';
  writeFileSync(index, readFileSync(index, 'utf8')
    .replace('<a href="/blog/example/">', `<A title="1 > 0" HREF='/blog/example/'>`)
    + `<!--${stale}--><script>const link = '${stale}';</script><template>${stale}</template>`);
  writeFileSync(page, `
    <head>
      <!--<link rel="canonical" href="/blog/stale/">-->
      <script>const text = '</head><meta property="og:type" content="website">';</script>
      <LINK HREF='${site}/blog/example/' REL='alternate CANONICAL'>
      <META CONTENT='article' PROPERTY='og:type'>
    </head>
    <nav aria-label="Article topics" class="journal-topics"><a href="/blog/topics/intro/">Intro</a></nav>`);
  writeFileSync(sitemap, readFileSync(sitemap, 'utf8')
    .replace('</urlset>', `<!--${sitemapEntry(site + '/blog/stale/')}--></urlset>`));
  verify(0);
});

test('matching article canonical and sitemap URLs on another HTTPS domain fail verification', (t) => {
  const { verify, page, sitemap } = syntheticBuild(t);
  for (const file of [page, sitemap]) {
    writeFileSync(file, readFileSync(file, 'utf8').replace(`${site}/blog/example/`, 'https://foreign.invalid/blog/example/'));
  }
  verify(1);
});

test('extra files and stale or foreign links fail even when all selected articles are present', (t) => {
  const { verify, dist, index, page, sitemap } = syntheticBuild(t);
  const topic = join(dist, 'blog/topics/intro/index.html');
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

test('an article body link cannot authorize a new topic route', (t) => {
  const { verify, dist, index, page, sitemap } = syntheticBuild(t);
  const route = '/blog/topics/other/';
  const extra = `<a href="${route}">Other</a>`;
  for (const file of [page, index, join(dist, 'blog/topics/intro/index.html')])
    writeFileSync(file, readFileSync(file, 'utf8') + extra);
  mkdirSync(join(dist, route), { recursive: true });
  writeFileSync(join(dist, route, 'index.html'), readFileSync(index, 'utf8').replace(site + '/blog/', site + route));
  writeFileSync(sitemap, readFileSync(sitemap, 'utf8').replace('</urlset>', sitemapEntry(site + route) + '</urlset>'));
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

test('direct workspace builds and development always run private-content preparation', () => {
  const { scripts } = JSON.parse(readFileSync(join(webRoot, 'package.json'), 'utf8'));
  assert.equal(scripts.prebuild, 'node ../../scripts/prepare-private-blog.mjs');
  assert.equal(scripts.postbuild, 'node ../../scripts/prepare-private-blog.mjs --verify');
  assert.equal(scripts.predev, 'node ../../scripts/prepare-private-blog.mjs');
});
