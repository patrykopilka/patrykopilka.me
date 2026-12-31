import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serializeOuter } from "parse5";
import {
  articleSections, attr, elements, hiddenFromOutline, matchesTopicLabel, parseBlogPage,
  parseHtmlDocuments, verifyArticleLinks, verifyBlogLinks, verifyHeadingsAndIds,
} from "../../../scripts/blog-markup.mjs";

const journalHome = "https://journal.patrykopilka.me/";
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const files = readdirSync(dist, { recursive: true }).filter((p) =>
  p.endsWith(".html") && p !== "handoff/index.html",
);
const read = (p) => readFileSync(resolve(dist, p), "utf8");

// The CSS minifier can reorder declarations. Require all of them in one rule.
function assertClassRule(css, name, declarations) {
  const rules = css.matchAll(new RegExp("\\." + name + "(?:\\[data-astro-cid-[^\\]]+\\])?\\{([^{}]*)\\}", "g"));
  const matches = Array.from(rules, ([, body]) => body.split(";"));
  assert.ok(matches.some(rule => declarations.every(d => rule.includes(d))),
    `Expected .${name} to contain ${declarations.join(", ")}`);
}

// Independent element checks may visit both renderings together. Heading
// order, IDs and section links must instead be checked per document.
function* renderedElements(html) {
  for (const { document } of parseHtmlDocuments(html)) yield* elements(document);
}

function* references(html) {
  for (const node of renderedElements(html)) {
    if (node.tagName === "base") continue;
    for (const name of ["href", "src"]) {
      const value = attr(node, name);
      if (value !== undefined) yield value;
    }
  }
}

const hasClass = (node, name) => attr(node, "class")?.split(/[\t\n\f\r ]+/).includes(name);

function assertHeadingsAndIds(html, path) {
  for (const { document } of parseHtmlDocuments(html)) verifyHeadingsAndIds(document, path);
}

test("only parsed headings and IDs count toward the page structure", () => {
  const page = '<h1>Title</h1><h2 id="intro">Intro</h2>';
  const example = '<h5>Example</h5><h1 id="intro">Title</h1>';
  assertHeadingsAndIds(`${page}<!--${example}--><script>const markup = '${example}';</script>
    <template>${example}</template><textarea>${example}</textarea>
    <p title='${example}'>Example</p><h3>Detail</h3>`, "example");
  assert.throws(() => assertHeadingsAndIds(page + "<H5>Detail</H5>", "example"), /heading jumps/);
  assert.throws(() => assertHeadingsAndIds(page + "<h1>Extra</h1>", "example"), /expected one h1/);
  assert.throws(() => assertHeadingsAndIds(page + "<p id='intro'>Copy</p>", "example"), /duplicate ID/);
});

test("fallback headings and IDs belong to their own rendering of the page", () => {
  const check = content => assertHeadingsAndIds(
    `<h1 id="main">Title</h1><NoScript>${content}</NoScript><h2>Next</h2>`, "example");
  check('<h2 id="alternative">Alternative</h2><template><h1 id="main">Example</h1></template>');
  assert.throws(() => check("<h1>Alternative</h1>"), /expected one h1/);
  assert.throws(() => check("<h3>Alternative</h3>"), /heading jumps/);
  assert.throws(() => check('<div id="main">Alternative</div>'), /duplicate ID/);
  assert.throws(() => assertHeadingsAndIds(
    "<h1>Title</h1><noscript><h2>Alternative</h2></noscript><h3>Detail</h3>", "example"), /heading jumps/);
});

test("production output has expected published pages and no review interface", () => {
  const articlePages = process.env.BLOG_EXPECT_ARTICLES ? process.env.BLOG_EXPECT_ARTICLES.split(",").map(slug => `blog/${slug}/index.html`) : [];
  assert.deepEqual(files.filter(path => !path.startsWith("blog/topics/")).sort(), [
    ...articlePages,
    "404.html",
    "about/index.html",
    "blog/hello-world/index.html",
    "blog/index.html",
    "index.html",
    "projects/index.html",
    "resume/index.html",
  ].sort());
  for (const path of files) {
    const html = read(path);
    assertHeadingsAndIds(html, path);
    if (path === "404.html") continue;
    assert.doesNotMatch(
      html,
      /Private review|Choose a direction|\/explore\/|name="robots" content="noindex/,
    );
    assert.match(html, /rel="canonical" href="https:\/\/patrykopilka\.me\//);
  }
});

test("only the four planet destinations receive Signature and no gallery controls", () => {
  const arrivals = files.filter(path => read(path).includes("planet-signature"));
  assert.deepEqual(arrivals.sort(), ["about/index.html", "blog/index.html", "projects/index.html", "resume/index.html"]);
  for (const path of [...arrivals, "index.html"]) {
    assert.doesNotMatch(read(path), /id="gallery"|Arrivals\.html|[?&]flight=|studio\.mjs/);
  }
});

test("only Home receives Reprise and all four destinations link home", () => {
  assert.deepEqual(files.filter(path => read(path).includes("planet-reprise")), ["index.html"]);
  for (const path of ["about/index.html", "blog/index.html", "projects/index.html", "resume/index.html"]) {
    assert.match(read(path), /<a [^>]*href="\/"/);
  }
  assert.doesNotMatch(read("index.html"), /Homeward\.html|return=daybreak|studio\.mjs/);
});

test("only live links and assets need local files", () => {
  const example = '<a href="/blog/stale/">Example</a>';
  const html = `<!--${example}--><template>${example}</template><script>const sample = '${example}';</script>
    <base href="/"><a href="/blog/">Journal</a><img src="/image.webp">`;
  assert.deepEqual([...references(html)], ["/blog/", "/image.webp"]);
});

test("SVG links prefer href in either attribute order and scripting mode", () => {
  for (const [attrs, target] of [
    ['xlink:href="/unused/" href="/blog/"', "/blog/"],
    ['href="/blog/" xlink:href="/unused/"', "/blog/"],
    ['xlink:href="/unused/" href=""', ""],
    ['xlink:href="/blog/"', "/blog/"],
    ['href="/blog/"', "/blog/"],
  ]) {
    const svg = `<svg><a ${attrs}><text>Read</text></a></svg>`;
    const fallback = `<noscript>${svg}</noscript>`;
    assert.deepEqual(parseBlogPage(svg + fallback).linksByMode, [[target], [target, target]], attrs);
    assert.deepEqual([...references(svg)], [target], attrs);
    assert.deepEqual([...references(fallback)], [target], attrs);
  }
});

test("local SVG references check only the active destination", () => {
  assertLocalReferences('<svg><image xlink:href="/missing.svg" href="/favicon.svg"/></svg>', "index.html");
  assert.throws(() => assertLocalReferences(
    '<noscript><svg><a xlink:href="/blog/" href="/missing/">Missing</a></svg></noscript>', "index.html"),
    /missing \/missing\//);
});

test("fallback links and assets must resolve when scripting is disabled", () => {
  const check = html => assertLocalReferences(`<main><noscript>${html}</noscript></main>`, "index.html");
  check('<a href="/projects/">Projects</a><template><a href="/missing/">Example</a></template>');
  assert.throws(() => check('<a href="/blog/stale/">Old</a>'), /missing \/blog\/stale\//);
  assert.throws(() => check('<img src="/missing-fallback.webp">'), /missing \/missing-fallback.webp/);
});

function assertLocalReferences(html, path) {
  for (const reference of new Set(references(html))) {
    if (/^(?:https?:|mailto:|data:|#|\/\/)/.test(reference)) continue;
    const pathname = decodeURI(reference.split(/[?#]/)[0]);
    const target = pathname.startsWith("/")
      ? resolve(dist, pathname.slice(1))
      : resolve(dist, dirname(path), pathname);
    assert.ok(
      existsSync(target) || existsSync(resolve(target, "index.html")),
      `${path}: missing ${reference}`,
    );
    if (existsSync(target) && statSync(target).isDirectory()) {
      assert.ok(
        existsSync(resolve(target, "index.html")),
        `${path}: directory without index ${reference}`,
      );
    }
  }
}

test("every local page link and asset resolves in the production output", () => {
  for (const path of files) assertLocalReferences(read(path), path);
});

test("About, Projects and the Journal use the site's shared fonts", () => {
  for (const path of files) {
    const journal = path.startsWith("blog/");
    if (!journal && path !== "about/index.html" && path !== "projects/index.html") continue;
    const nodes = [...renderedElements(read(path))];
    assert.ok(nodes.some(node => node.tagName === "link" && attr(node, "rel") === "stylesheet"
      && attr(node, "href") === "/fonts/fonts.css"), path);
    if (journal) assert.ok(nodes.some(node => attr(node, "href") === "/fonts/LICENSES.txt"), path);
  }

  // HTML link checks don't follow the relative URLs inside the stylesheet.
  const urls = read("fonts/fonts.css").matchAll(/url\(\s*['"]?(?:\.\/)?([\w-]+\.woff2)['"]?\s*\)/g);
  const fonts = new Set(Array.from(urls, match => match[1]));
  assert.equal(fonts.size, 8);
  for (const name of fonts) assert.ok(statSync(resolve(dist, "fonts", name)).isFile(), name);
  const notices = new Set(read("fonts/LICENSES.txt").match(/[\w-]+-OFL\.txt/g));
  assert.equal(notices.size, 5);
  for (const name of notices) assert.match(read(`fonts/${name}`), /SIL OPEN FONT LICENSE/i);
});

test("article links resolve to published blog pages in both scripting modes", () => {
  const routes = new Set(files.filter(path => path.startsWith("blog/")).map(path => "/" + path.replace(/index\.html$/, "")));
  for (const route of routes) {
    if (!/^\/blog\/[^/]+\/$/.test(route)) continue;
    const html = read(route.slice(1) + "index.html");
    verifyArticleLinks(parseBlogPage(html, route).linksByMode, route, routes);
  }
});

test("article aliases and fragment links keep their intended destinations", () => {
  const route = "/blog/notes/";
  const routes = new Set([route, "/blog/hello-world/"]);
  const check = contents => {
    const page = parseBlogPage(`<main><h1 id="main">Notes</h1><a href="#main">Top</a>${contents}</main>`, route);
    verifyArticleLinks(page.linksByMode, route, routes);
  };
  check('<base href="./"><a href="../hello-world">Sibling</a>');
  check('<noscript><base href="/blog/notes/"><a href="../%68ello-world/index.html?q=1#main">Sibling</a></noscript>');
  check('<a href="https://patrykopilka.me/%62log/hello-world">Sibling</a>');
  check('<a href="https://patrykopilka.me/%62logger%2Fother/">Elsewhere</a>');
  check('<a href="../hello-world/?from=%2Fblog%2Fnotes#main">Sibling</a>');
  check('<a href="https://example.org/blog%2Felsewhere/">External</a>');
  assert.throws(() => check('<a href="https://patrykopilka.me/blog%2Fhello-world/">Bad separator</a>'),
    /Missing article link/);
  assert.throws(() => check('<noscript><base href="../hello-world/"></noscript>'), /Unexpected blog base/);
  assert.throws(() => check('<base href="/blog/stale/">'), /Unexpected blog base/);
  assert.throws(() => check('<a href="../hello-world%2F">Bad separator</a>'), /Missing article link/);
  assert.throws(() => check('<noscript><svg><a href="https://patrykopilka.me/blog/stale/">Old</a></svg></noscript>'),
    /Missing article link/);
});

const mappedImage = '<img src="/favicon.svg" usemap="#posts" alt="Posts">';
const postMap = href => `<map name="posts"><area shape="default" href="${href}" alt="More"></map>`;
const imageMap = href => mappedImage + postMap(href);

test("absolute image map links in articles resolve in both scripting modes", () => {
  const article = "/blog/notes/";
  const check = html => {
    const page = parseBlogPage(`<main id="main"><h1>Notes</h1><article>${html}</article></main>`, article);
    verifyArticleLinks(page.linksByMode, article, new Set([article]));
  };
  check(imageMap("https://patrykopilka.me/blog/notes/#main"));
  check(imageMap("https://patrykopilka.me/%62log/notes/index.html"));
  check(imageMap("https://example.org/blog/elsewhere/"));
  const encoded = imageMap("https://patrykopilka.me/%62log%2fnotes/index.html#main");
  assert.throws(() => check(`<noscript>${encoded}</noscript>`), /Missing article link/);
  const stale = imageMap("https://patrykopilka.me/blog/stale/");
  assert.throws(() => check(stale), /Missing article link/);
  assert.throws(() => check(`<noscript>${stale}</noscript>`), /Missing article link/);
});

test("image maps cannot add a second live link to an article result", () => {
  const row = (extra, outside = "") => parseBlogPage(`<main><section class="older-posts"><article data-article-slug="notes">
    <h2><a href="/blog/notes/">Notes</a></h2>${extra}</article></section>${outside}</main>`);
  const map = postMap("https://patrykopilka.me/blog/notes/");
  const duplicate = mappedImage + map;
  assert.deepEqual(row(`<template>${duplicate}</template>`).resultLinks, ["/blog/notes/"]);
  assert.deepEqual(row('<img src="/favicon.svg" alt="">', duplicate).resultLinks, ["/blog/notes/"]);
  assert.deepEqual(row(mappedImage, '<map name="posts"><area alt="No link"></map>').resultLinks, ["/blog/notes/"]);
  assert.deepEqual(row(mappedImage, `<template>${map}</template>`).resultLinks, ["/blog/notes/"]);
  assert.deepEqual(row(mappedImage.replace("<img ", "<img hidden "), map).resultLinks, ["/blog/notes/"]);
  assert.throws(() => row(duplicate), /Duplicate article link/);
  assert.throws(() => row(duplicate.replace("<map ", "<map hidden ")), /Duplicate article link/);
  assert.throws(() => row(duplicate.replace("<area ", "<area hidden ")), /Duplicate article link/);
  assert.throws(() => row(mappedImage, map), /Duplicate article link/);
  assert.throws(() => row(mappedImage, map.replace('name="posts"', 'name="#posts"')), /Duplicate article link/);
  assert.throws(() => row(mappedImage, `<noscript>${map.replace("name=", "hidden id=")}</noscript>`), /Duplicate article link/);
  assert.throws(() => row(`<noscript>${mappedImage}</noscript>`, map), /Duplicate article link/);
});

test("rendered IBM entry is limited to the approved sentence and start date", () => {
  const resume = read("resume/index.html");
  assert.match(
    resume,
    /Experience in IBM Z I\/O enablement, with a technical focus on PCIe bring-up and Linux on s390x\./,
  );
  assert.match(resume, /datetime="2026-05-18"[^>]*>May 18, 2026<\/time>/);
  for (const path of ["resume/index.html", "about/index.html", "index.html"])
    assert.doesNotMatch(read(path), /DMA|VFIO|IOMMU|\[Role title\]|\[Dates\]/);
});

test("the Journal index includes the public note", () => {
  assert.match(read("blog/index.html"), /href="\/blog\/hello-world\/"/);
});

test("Gazette exposes topics without scripting and lists earlier notes only when present", () => {
  const html = read("blog/index.html");
  const { resultLinks, seriesLinks } = parseBlogPage(html);
  for (const { document } of parseHtmlDocuments(html)) {
    const nodes = [...elements(document)];
    const topics = nodes.find(node => node.tagName === "details" && hasClass(node, "topics"));
    assert.ok(topics?.childNodes.some(node => node.tagName === "summary"));
    assert.ok(topics.childNodes.some(node => node.tagName === "nav" && hasClass(node, "journal-topics")));
    assert.equal(nodes.some(node => hasClass(node, "older-posts")), resultLinks.length > 0);

    const lead = nodes.find(node => hasClass(node, seriesLinks.length ? "featured-series" : "featured-article"));
    const label = attr(lead, "aria-labelledby");
    assert.ok(label && [...elements(lead)].some(node => node.tagName === "h2" && attr(node, "id") === label));
    const illustration = [...elements(lead)].find(node => node.tagName === "img");
    assert.equal(attr(illustration, "alt"), "");
  }
});

test("Caustic ships decorative static waves and the MIT notice", () => {
  const home = read("index.html");
  assert.match(home, /data-matrix-waves aria-hidden="true"/);
  assert.match(home, /viewBox="0 0 1200 800"/);
  assert.doesNotMatch(home, /data-rays/);
  assert.match(read("licenses/wodniack-waves.txt"), /Copyright \(c\) Antoine Wodniack/);
  assert.match(read("licenses/wodniack-waves.txt"), /Permission is hereby granted/);
});

test("Caustic links straight to the Orbital canvas with or without JavaScript", () => {
  for (const { document } of parseHtmlDocuments(read("index.html"))) {
    const nodes = [...elements(document)];
    const hero = nodes.find(n => hasClass(n, "caustic"));
    const main = nodes.find(n => n.tagName === "main");
    const content = [...elements(main)];
    const orbit = content.find(n => attr(n, "id") === "orbital");
    assert.ok(hero && orbit && hasClass(orbit, "home--orbital"));
    const starfall = nodes.filter(n => attr(n, "id") === "starfall");
    assert.equal(starfall.length, 1);
    assert.equal(starfall[0].tagName, "canvas");
    assert.equal(attr(starfall[0], "aria-hidden"), "true");
    assert.ok(!nodes.some(n => ["gallery", "preview", "browse"].includes(attr(n, "id"))));
    assert.ok(nodes.indexOf(hero) < nodes.indexOf(main));
    assert.equal(attr(orbit, "tabindex"), "-1");
    const opening = [...elements(hero)];
    assert.equal(headingText(opening.find(n => n.tagName === "h1")), "Patryk Opilka");
    const nav = opening.find(n => n.tagName === "nav" && hasClass(n, "caustic-head"));
    assert.ok(nav);
    const items = [...elements(nav)].filter(n => n.tagName === "a" || hasClass(n, "emblem"));
    assert.deepEqual(items.map(n => attr(n, "href") ?? attr(n, "src")),
      ["/projects/", "/about/", "/images/trefoil-knot.png", "/resume/", journalHome]);
    assert.equal(items[2].tagName, "img");
    assert.equal(attr(items[2], "alt"), "");
    const arrow = opening.find(n => n.tagName === "a" && attr(n, "href") === "#orbital");
    assert.ok(arrow);
    const title = "BARE-METAL ARCHITECT & KERNEL HACKER";
    const subtitle = "Computer engineer · NJIT · IBM";
    assert.equal(headingText(arrow).trim(), `${title} ${subtitle}`);
    assert.equal(attr(arrow, "aria-label"), `${title}. ${subtitle}. Scroll to Orbital`);
    assert.ok([...elements(arrow)].some(n => n.tagName === "svg"));
    assert.ok(opening.some(n => attr(n, "src") === "/images/caustic/trefoil.webp"));
    assert.ok(opening.some(n => attr(n, "data-caustic-motion") !== undefined));
    const waves = nodes.filter(n => attr(n, "data-matrix-waves") !== undefined);
    assert.equal(waves.length, 1);
    assert.ok(opening.includes(waves[0]));
    const orbital = [...elements(orbit)];
    assert.ok(orbital.some(n => attr(n, "data-liquid-orbit") !== undefined));
    assert.ok(orbital.some(n => hasClass(n, "core-fallback")));
    assert.equal(orbital.filter(n => hasClass(n, "planet-link")).length, 4);
    assert.equal(content.filter(n => n.tagName === "canvas" && attr(n, "data-orbital-life") !== undefined).length, 1);
    assert.ok(!content.some(n => n.tagName === "nav" || hasClass(n, "home-heading") || hasClass(n, "orbit-path")));
    assert.ok(!content.some(n => ["seed-life", "hole-picker"].includes(attr(n, "id"))));
    assert.doesNotMatch(headingText(orbit).replace(/\s+/g, " "), /Patryk Opilka|Computer engineering|A place for things I build|Spawn cells/i);
  }
  for (const key of ["italiana", "dm-sans"]) assert.match(read(`fonts/${key}-OFL.txt`), /SIL OPEN FONT LICENSE/i);
  assert.ok(existsSync(resolve(dist, "images/caustic/reflections.png")));
});

test("Orbital and About share a static title without adding it to the hero or résumé", () => {
  for (const [path, section] of [["index.html", "home--orbital"], ["about/index.html", "intro"]]) {
    for (const { document } of parseHtmlDocuments(read(path))) {
      const nodes = [...elements(document)];
      const titles = nodes.filter(node => attr(node, "data-visit-title") !== undefined);
      assert.equal(titles.length, 1);
      assert.equal(headingText(titles[0]), "Bare-Metal Ripperdoc & Kernel Hacker");
      assert.ok([...elements(nodes.find(node => hasClass(node, section)))].includes(titles[0]));
    }
  }
  assert.doesNotMatch(read("resume/index.html"), /data-visit-title|Ripperdoc/);
});

test("only the homepage, Horizon, Signal and Longhand use a full-width layout", () => {
  const home = read("index.html");
  assert.match(home, /<main id="main" class="container container--full-bleed"/);
  assert.match(read("about/index.html"), /<main id="main" class="container container--full-bleed"[^>]*>\s*<section class="horizon"/);
  assert.match(read("projects/index.html"), /<main id="main" class="container container--full-bleed"[^>]*>\s*<section class="project-gallery"/);
  assert.match(read("resume/index.html"), /<main id="main" class="container container--full-bleed"[^>]*>\s*<div class="longhand"/);
  const fullWidth = new Set(["index.html", "about/index.html", "projects/index.html", "resume/index.html"]);
  for (const path of files.filter((p) => !fullWidth.has(p)))
    assert.doesNotMatch(read(path), /<main[^>]*container--full-bleed/);
});

test("the first link skips navigation and focuses the only main landmark", () => {
  for (const path of files) {
    const html = read(path);
    assert.match(html, /<body\b[^>]*>\s*<a\b[^>]*href="#main"[^>]*>\s*Skip to content\s*<\/a>/, path);
    const mains = html.match(/<main\b[^>]*>/g);
    assert.equal(mains?.length, 1, path);
    assert.match(mains[0], /id="main"[^>]*tabindex="-1"/, path);
  }
});

test("Green Console appears on Projects, Résumé and the 404 page only", () => {
  for (const path of files) {
    const html = read(path);
    if (path === "index.html" || path === "about/index.html") {
      assert.doesNotMatch(html, /data-green-console|data-header-life|data-header-motion|class="console-nav"/, path);
      continue;
    }
    if (path.startsWith("blog/")) {
      assert.match(html, /<header class="site-header"/, path);
      assert.match(html, /<a href="\/blog\/" class="brand">.*?Patryk Opilka.*?TECHNICAL JOURNAL<\/span>/, path);
      assert.doesNotMatch(html, /data-green-console|trefoil-knot|data-header-life/, path);
      continue;
    }
    const header = html.match(/<header[^>]*data-green-console[^>]*>[\s\S]*?<\/header>/)?.[0];
    assert.ok(header, path);
    assert.match(header, /class="console-effects" aria-hidden="true"/);
    assert.match(header, /aria-label="Patryk Opilka, home"/);
    assert.match(header, /<canvas data-header-life/);
    assert.doesNotMatch(header, /console-context|~\/ portfolio/, path);
    assert.equal((header.match(/class="console-nav-item"/g) || []).length, 4, path);
    assert.match(header, /data-header-trefoil src="\/images\/trefoil-knot\.png"/);
    assert.doesNotMatch(header, /data-header-motion/);
    assert.match(html, /<footer[^>]*>[\s\S]*?<button[^>]*data-header-motion[^>]*>[\s\S]*?Pause header motion[\s\S]*?<\/footer>/, path);
    assert.equal((header.match(/class="console-wordmark"/g) || []).length, 1);
    const current = path.match(/^(projects|resume)\/index\.html$/)?.[1];
    for (const href of [journalHome, "/projects/", "/resume/", "/about/"]) {
      const link = [...header.matchAll(/<a [^>]*>/g)].map(([tag]) => tag).find(tag => tag.includes(`href="${href}"`));
      assert.ok(link, `${path}: ${href}`);
      assert.equal(link.includes('aria-current="page"'), href === `/${current}/`, path);
    }
  }
  const styles = [...read("projects/index.html").matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)]
    .map((m) => read(m[1])).join("\n");
  assert.match(styles, /prefers-reduced-motion:\s*no-preference[^{]*\{\s*\.console-wordmark[^{}]*\{animation:[^{}]*phosphor-wordmark/);
  assert.match(styles, /\.console-trefoil[^{}]*\{[^{}]*width:64px;[^{}]*height:auto/);
  assert.match(styles, /\.console-trefoil[^{}]*\{[^{}]*width:50px;[^{}]*height:auto/);
  assert.match(styles, /--chevron:\s*polygon/);
  assert.match(styles, /clip-path:var\(--chevron\)/);
  assert.match(styles, /--tip:\s*clamp\(26px,\s*2\.8vw,\s*38px\)/);
  assert.match(styles, /min-inline-size:clamp\(119px,\s*14\.7vw,\s*188px\)/);
  assert.match(styles, /\.console-nav[^{}]* a[^{}]*\{[^{}]*min-inline-size:0;[^{}]*font-size:13px/);
  assertClassRule(styles, "console-inner", ["padding:0 var(--pad)", "min-height:79px"]);
  assertClassRule(styles, "console-nav", ["align-self:stretch", "align-items:stretch"]);
  assert.match(styles, /\.console-nav-item[^{}]*\{[^{}]*align-items:stretch/);
  assert.match(styles, /drop-shadow\(0 0 5px/);
  assert.doesNotMatch(styles, /animation:[^};]*phosphor-(?:wordmark|trail)[^};]*infinite/);
});

test("the header trefoil has local animated and reduced-motion artwork with attribution", () => {
  const img = readFileSync(resolve(dist, "images/trefoil-knot.webp"));
  assert.equal(img.toString("ascii", 8, 16), "WEBPVP8X");
  // VP8X stores the canvas dimensions minus one in two 24-bit fields.
  assert.equal(img.readUIntLE(24, 3) + 1, 96);
  assert.equal(img.readUIntLE(27, 3) + 1, 85);
  assert.ok(img.length < 320_000);
  assert.ok(img.includes("ANIM") && img.includes("ANMF"));
  assert.equal(readFileSync(resolve(dist, "images/trefoil-knot.png")).toString("ascii", 1, 4), "PNG");
  const about = read("about/index.html");
  assert.match(about, /Raphaelaugusto/);
  assert.match(about, /creativecommons\.org\/licenses\/by-sa\/4\.0\//);
});

test("homepage uses four distinct locally hosted solar planets and the same links", () => {
  const home = read("index.html");
  const links = [["neptune", journalHome, "Journal"], ["saturn", "/resume/", "Résumé"], ["earth", "/about/", "About"], ["jupiter", "/projects/", "Projects"]];
  let assetBytes = 0;
  for (const [name, href, label] of links) {
    assert.equal((home.match(new RegExp(`data-planet="${name}"`, "g")) || []).length, 1);
    const planetLink = [...home.matchAll(/<a[^>]*class="planet-link"[^>]*>[\s\S]*?<\/a>/g)]
      .find((m) => m[0].includes(`data-planet="${name}"`))?.[0];
    assert.ok(planetLink?.includes(`href="${href}"`), name);
    assert.match(planetLink, /<strong\b/);
    assert.equal(planetLink.replace(/<[^>]*>/g, "").trim(), label);
    const asset = resolve(dist, `images/solar-planets/${name}.webp`);
    const bytes = readFileSync(asset);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assetBytes += bytes.length;
  }
  assert.ok(assetBytes < 140_000);
  assert.match(home, /class="sphere saturn"/);
  const nodes = [...renderedElements(home)];
  const root = nodes.find(n => n.tagName === "html");
  assert.equal(attr(root, "data-portfolio"), "https://patrykopilka.me");
  assert.equal(attr(root, "data-journal") + "/", journalHome);
  const stage = nodes.find(n => attr(n, "data-liquid-orbit") !== undefined);
  assert.deepEqual(JSON.parse(attr(stage, "data-destinations")), ["/about/", journalHome, "/projects/", "/resume/"]);
  assert.match(home, /id="black-hole-trigger"[^>]*Surprise me/);
  assert.doesNotMatch(home, /cube-trigger|liquid Core/);
  assert.doesNotMatch(home, /id="(?:reveal-card|preview-slot)"|data-card-ready|data-reveal=/);
  assert.doesNotMatch(home, /Liquid Core studio|Previous homepage preview|data-variant=/);
  assert.match(home, /href="\/licenses\/solar-orbits\.txt"/);
  const credits = read("licenses/solar-orbits.txt");
  for (const credit of ["Solar System Scope", "lans/pen/WQGZoZ", "SoufianeLasri/pen/bBrKoM", "Permission is hereby granted"]) {
    assert.ok(credits.includes(credit));
  }
  assert.doesNotMatch(home, /planet-pack/);
});

test("planet interactions glow on the circular artwork and Saturn rings, not the link box", () => {
  const home = read("index.html");
  const css = [...home.matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)].map((m) => read(m[1])).join("\n");
  assert.doesNotMatch(css, /\.planet-link[^{}]*\{background:#0b2218ed/);
  assert.match(css, /\.planet-link[^{}]*:focus-visible\{outline:none/);
  assert.match(css, /\.sphere[^{}]*:not\(\.saturn\)[^{}]*\{box-shadow:0 0 0 1\.5px var\(--lit-rim\)/);
  assert.match(css, /\.sphere[^{}]*\.saturn[^{}]*:before\{border-color:var\(--lit-rim\)/);
});

test("Cloudflare email obfuscation is disabled for static contact links", () => {
  for (const path of ["about/index.html", "resume/index.html"]) {
    const outside = read(path).replace(/<!--email_off-->[\s\S]*?<!--\/email_off-->/g, "");
    assert.doesNotMatch(outside, /mailto:/, path);
  }
});

test("Longhand keeps the résumé content and contact links without JavaScript", () => {
  for (const { document } of parseHtmlDocuments(read("resume/index.html"))) {
    const main = [...elements(document)].find(node => node.tagName === "main");
    const nodes = [...elements(main)];
    const heading = nodes.find(node => node.tagName === "h1");
    assert.equal(headingText(heading), "Patryk Opilka");
    const monogram = nodes.find(node => node.tagName === "svg" && hasClass(node, "monogram"));
    const signature = [...elements(heading)].find(node => node.tagName === "svg");
    assert.ok(monogram && signature);
    const useHrefs = svg => [...elements(svg)]
      .filter(node => node.tagName === "use").map(node => attr(node, "href"));
    const capitals = useHrefs(monogram);
    assert.equal(capitals.length, 2);
    assert.equal(new Set(capitals).size, 2);
    assert.deepEqual(useHrefs(signature), capitals);
    const definitions = nodes.filter(node => node.tagName === "defs").flatMap(node => [...elements(node)]);
    for (const href of capitals) {
      assert.match(href, /^#.+/);
      assert.ok(definitions.some(node => attr(node, "id") === href.slice(1)), `Missing capital ${href}`);
    }
    const [education, experience] = nodes.filter(node => node.tagName === "section");
    for (const [section, name] of [[education, "NJIT"], [experience, "IBM"]]) {
      const title = [...elements(section)].find(node => node.tagName === "h2");
      assert.equal(headingText(title), name);
      assert.ok(attr(title, "id"));
      assert.equal(attr(section, "aria-labelledby"), attr(title, "id"));
    }
    assert.match(headingText(education).trim(), /^NJIT\s*BSc and MSc Computer Engineering$/);
    assert.equal(headingText(nodes.find(node => node.tagName === "header")), "Résumé");
    assert.doesNotMatch(headingText(main), /in\s+progress/i);
    const links = nodes.filter(node => node.tagName === "a");
    assert.deepEqual(links.map(link => [headingText(link), attr(link, "href")]), [
      ["patryk@patrykopilka.me", "mailto:patryk@patrykopilka.me"],
      ["po63@njit.edu", "mailto:po63@njit.edu"],
      ["patryk.opilka@ibm.com", "mailto:patryk.opilka@ibm.com"],
      ["About me", "/about/"],
      ["GitHub", "https://github.com/patrykopilka"],
    ]);
  }
});

test("Horizon keeps the approved introduction and links in the static About page", () => {
  const about = read("about/index.html");
  const { meta } = headMetadata(about);
  const intro = "Computer engineering graduate student and POK IBMer interested in HPC and Embedded systems";
  assert.equal(meta.description, "Patryk Opilka is a computer engineering graduate student at NJIT and works at IBM. Interests include high-performance computing, embedded systems and sci-fi.");
  for (const { document } of parseHtmlDocuments(about)) {
    const main = [...elements(document)].find(node => node.tagName === "main");
    const nodes = [...elements(main)];
    assert.equal(headingText(nodes.find(node => node.tagName === "h1")), "Patryk Opilka");
    assert.equal(headingText(nodes.find(node => node.tagName === "p")), intro);
    const nav = nodes.find(node => node.tagName === "nav");
    const links = [...elements(nav)].filter(node => node.tagName === "a");
    assert.deepEqual(links.map(link => [headingText(link), attr(link, "href")]), [
      ["patryk@patrykopilka.me", "mailto:patryk@patrykopilka.me"],
      ["NJIT email", "mailto:po63@njit.edu"],
      ["Projects", "/projects/"], ["Journal", journalHome],
    ]);
    assert.ok(nodes.some(node => attr(node, "href") === "/licenses/solar-orbits.txt"));
    assert.ok(nodes.some(node => attr(node, "href") === "/fonts/LICENSES.txt"));
  }
  for (const path of files) assert.doesNotMatch(read(path), /Computer Engineering student/);
});


test("public output never includes raw article manuscripts or design controls", () => {
  const output = readdirSync(dist, { recursive: true });
  assert.equal(output.some(path => /\.(?:md|mdx)$/.test(path)), false);
  for (const path of files.filter(path => path.startsWith('blog/'))) {
    assert.doesNotMatch(read(path), /Markdown source|source\.md|Choose a typeface|Grain slider/);
    assert.match(read(path), /class="ledger-blog"/);
  }
});

test("the Journal only animates anchor jumps after the fonts settle and motion is allowed", () => {
  const note = read("blog/hello-world/index.html");
  const css = [...note.matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)]
    .map(match => read(match[1])).join("\n");
  assert.doesNotMatch(note, /<html[^>]*data-fonts-ready/);
  assert.doesNotMatch(css, /html\s*\{[^}]*scroll-behavior:\s*smooth/);
  assert.match(css, /prefers-reduced-motion:\s*no-preference[^{]*\{\s*html\[data-fonts-ready\]\s*\{[^}]*scroll-behavior:\s*smooth/);
});

function headingText(node, scriptingEnabled) {
  if (node.nodeName === "#text") return hiddenFromOutline(node.parentNode) ? "" : node.value;
  if (!node.tagName || ["script", "style", "template"].includes(node.tagName)) return "";
  if (scriptingEnabled && node.tagName === "noscript") return "";
  return node.childNodes.map(child => headingText(child, scriptingEnabled)).join("");
}

function assertNumberedHeadings(html, path) {
  for (const { document, scriptingEnabled } of parseHtmlDocuments(html)) {
    const nodes = [...elements(document)];
    const article = nodes.find(node => node.tagName === "article" && hasClass(node, "article-body"));
    if (!article) continue;
    const textOf = (...parts) => parts.map(part => headingText(part, scriptingEnabled))
      .join("").replace(/\s+/g, " ").trim();
    const contents = article.parentNode.childNodes.find(node => node.tagName === "aside" && hasClass(node, "contents"));
    const needsContents = contents || hasClass(article.parentNode, "reading-layout");
    const entries = new Map();
    if (contents) {
      const nav = contents.childNodes.find(child => child.tagName === "nav");
      assert.ok(nav, `${path}: contents navigation is missing`);
      for (const link of elements(nav)) {
        if (link.tagName !== "a") continue;
        const href = attr(link, "href");
        assert.ok(!entries.has(href), `${path}: duplicate contents link`);
        entries.set(href, link);
      }
    }
    const { headings, lab } = articleSections(article, path);
    const targets = needsContents ? headings : [...elements(article)].filter(node => node.tagName === "h2");
    const labJump = nodes.some(node => node.tagName === "a" && attr(node, "href") === "#byte-lab"
      && hasClass(node.parentNode, "article-meta"));
    if (labJump) assert.ok(lab, `${path}: Byte lab contents link has no widget`);
    // The byte-order template inserts the widget link after its second heading.
    if (lab && (entries.has("#byte-lab") || (labJump && targets.length >= 2))) targets.push(lab);
    for (const node of targets) {
      const id = attr(node, "id");
      const text = node === lab ? "Interactive byte lab" : textOf(node);
      const prefix = /^(\d+)\. (?=\S)/.exec(text);
      // A dot between digits belongs to the title, as in "4.2 limits".
      if (!prefix && /^\d+(?:[:) ]|\.(?!\d))/.test(text)) {
        assert.fail(`${path}: section number needs a period separator`);
      }
      if (!needsContents && !prefix) continue;
      assert.ok(id, `${path}: section anchor is missing`);
      if (!needsContents) {
        assert.ok(nodes.some(a => a.tagName === "a" && attr(a, "href") === `#${id}`),
          `${path}: section link is missing`);
        continue;
      }
      const link = entries.get(`#${id}`);
      assert.ok(link, `${path}: contents link is missing`);
      entries.delete(`#${id}`);
      const label = link.childNodes.find(child => child.tagName === "span");
      const expected = node === lab ? "↔" : prefix ? prefix[1].padStart(2, "0") : "";
      assert.equal(label && textOf(label), expected, `${path}: contents number must match its heading`);
      const title = textOf(...link.childNodes.filter(child => child !== label));
      assert.equal(title, prefix ? text.slice(prefix[0].length) : text, `${path}: contents title must match its heading`);
    }
    assert.equal(entries.size, 0, `${path}: stale contents link`);
  }
}

test("numbered article headings use periods without changing their anchors", () => {
  for (const path of files.filter(path => path.startsWith("blog/"))) {
    assertNumberedHeadings(read(path), path);
  }
});

test("Broadsheet keeps topics and the optional memory diagram accessible without scripts", () => {
  for (const path of files.filter(path => /^blog\/[^/]+\/index\.html$/.test(path))) {
    const html = read(path);
    const { topicLinks } = parseBlogPage(html);
    for (const { document, scriptingEnabled } of parseHtmlDocuments(html)) {
      const nodes = [...elements(document)];
      const opening = nodes.find(node => node.tagName === "header" && hasClass(node, "opening"));
      assert.ok(opening, path);
      const controls = [...elements(opening)].filter(node => node.tagName === "details");
      const checkDisclosure = (label, contentClass) => {
        const disclosure = controls.find(node => node.childNodes.some(child =>
          child.tagName === "summary" && headingText(child, scriptingEnabled) === label));
        assert.ok(disclosure && [...elements(disclosure)].some(node => hasClass(node, contentClass)), path);
      };
      if (topicLinks.length) checkDisclosure("Topics", "journal-topics");
      if ([...elements(opening)].some(node => attr(node, "href") === "#byte-lab")) {
        checkDisclosure("Memory study", "hero-art");
      }
    }
  }
});

test("contents numbers follow the linked heading even with unnumbered sections", () => {
  const html = `<aside class="contents"><nav>
    <a href="#first"><span>01</span>First</a>
    <a href="#lab"><span></span>Example</a>
    <a href="#next"><span>10</span>Next</a>
  </nav></aside><article class="article-body">
    <h2 data-article-section id="first">01. First</h2><h2 data-article-section id="lab">Example</h2>
    <h2 data-article-section id="next">10. Next</h2>
  </article>`;
  assertNumberedHeadings(html, "example");
  assert.throws(() => assertNumberedHeadings(html.replace(">01<", ">00<"), "example"), /contents number/);
  assert.throws(() => assertNumberedHeadings(html.replace(">10<", ">02<"), "example"), /contents number/);
  const example = '<a href="#lab"><span></span>Example</a>';
  const check = link => assertNumberedHeadings(html.replace(example, link), "example");
  assert.throws(() => check(example.replace("<span></span>", "<span>02</span>")), /contents number/);
  assert.throws(() => check(example.replace("<span></span>", "")), /contents number/);
  assert.throws(() => check(example.replace("Example", "Other")), /contents title/);
  assert.throws(() => check(""), /contents link/);
  assert.throws(() => check(example + example), /duplicate contents link/);
  assert.throws(() => check(`<noscript>${example}</noscript>`), /contents link/);
  assert.throws(() => check(example.replace("<span></span>", "<span><noscript>05</noscript></span>")), /contents number/);
  const missing = '<div class="reading-layout"><article class="article-body"><h2 data-article-section id="lab">Example</h2></article></div>';
  assert.throws(() => assertNumberedHeadings(missing, "example"), /contents link/);
});

test("decimal headings keep their full title and an empty contents number", () => {
  const check = (text, number = "") => assertNumberedHeadings(
    `<aside class="contents"><nav><a href="#limits"><span>${number}</span>${text}</a></nav></aside>
     <article class="article-body"><h2 data-article-section id="limits"><em>${text}</em></h2></article>`, "example");
  for (const title of ["4.2 limits", "4.2.1 details", "3.14", "0.5 GB &amp; up"]) {
    check(title);
    assert.throws(() => check(title, "04"), /contents number/);
  }
  for (const title of ["4 limits", "4) limits", "4: limits", "4.limits"]) {
    assert.throws(() => check(title), /period separator/);
  }
});

test("raw HTML and component headings can coexist with generated article sections", () => {
  const raw = '<h2 id="demo">Demo</h2><h2>1 Intro</h2><section><div><h2>Nested example</h2></div></section>';
  const check = (body, nav = "") => assertNumberedHeadings(
    `<div class="reading-layout">${nav}<article class="article-body">${body}</article></div>`, "example");
  const nav = '<aside class="contents"><nav><a href="#intro"><span></span>Intro</a></nav></aside>';
  const intro = '<h2 data-article-section="" id="intro">Intro</h2>';
  check(raw);
  check(`<aside class="contents"><nav><a href="#demo">Example</a></nav>${raw}</aside>`);
  check(raw + intro, nav);
  assert.throws(() => check(raw + intro, nav.replace("#intro", "#demo")), /contents link/);
  assert.throws(() => check(raw + `<section>${intro}</section>`), /contents link/);
  assert.throws(() => check('<section data-footnotes><h2 data-article-section id="footnote-label">Footnotes</h2></section>'), /contents link/);
});

test("every contents link needs a rendered article destination in the same scripting mode", () => {
  const check = (extra, target = "") => assertNumberedHeadings(
    `<aside class="contents"><nav><a href="#intro"><span></span>Intro</a>${extra}</nav></aside>
     <article class="article-body"><h2 data-article-section id="intro">Intro</h2>${target}</article>`, "example");
  const stale = '<a href="#omitted"><span></span>Omitted</a>';
  const heading = '<h2 data-article-section id="omitted">Omitted</h2>';
  check(stale, heading);
  check(`<noscript>${stale}</noscript>`, `<noscript>${heading}</noscript>`);
  for (const target of ["", '<p id="omitted">Omitted</p>', '<h2 id="omitted">Omitted</h2>',
    `<template>${heading}</template>`, `<noscript>${heading}</noscript>`]) {
    assert.throws(() => check(stale, target), /stale contents link/);
  }
  assert.throws(() => check(`<noscript>${stale}</noscript>`), /stale contents link/);
});

test("contents destinations must be visible through their ancestors in each scripting mode", () => {
  const link = '<a href="#example"><span></span>Example</a>';
  const heading = '<h2 data-article-section id="example">Example</h2>';
  const check = (body, entry = link) => assertNumberedHeadings(
    `<aside class="contents"><nav>${entry}</nav></aside><article class="article-body">${body}</article>`, "example");
  check(`<div aria-hidden="false">${heading}</div><div hidden><h2>Raw example</h2></div>`);
  check(`<div style="display:none; display:block">${heading}</div>`);
  check(`<div style="visibility:hidden"><div style="visibility:visible">${heading}</div></div>`);
  check(heading.replace("Example", '<span hidden>Decoration</span>Example'));
  assert.throws(() => check(heading.replace("Example", '<span hidden>Example</span>')), /contents title/);
  assert.throws(() => check(`<div style="display:none"><div style="visibility:visible">${heading}</div></div>`),
    /hidden article destination/i);
  for (const attrs of ['hidden', 'inert', 'aria-hidden="TRUE"', 'style="display: none !important"',
    'style="display:none !important;display:block"', 'style="visibility:hidden"', 'style="content-visibility: hidden"']) {
    assert.throws(() => check(heading.replace("<h2 ", `<h2 ${attrs} `)), /hidden article destination/i);
    const wrapped = `<div ${attrs}><section>${heading}</section></div>`;
    assert.throws(() => check(wrapped), /hidden article destination/i);
    assert.throws(() => check(`<noscript>${wrapped}</noscript>`, `<noscript>${link}</noscript>`), /hidden article destination/i);
  }
});

test("the Byte lab entry targets the widget and leaves its internal title alone", () => {
  const link = '<a href="#byte-lab"><span>↔</span>Interactive byte lab</a>';
  const widget = '<section id="byte-lab" data-byte-lab aria-labelledby="byte-lab-title"><h2 id="byte-lab-title">Byte lab</h2></section>';
  const check = (entry, body, titles = ["Intro", "Example"]) => assertNumberedHeadings(
    `<div class="article-meta"><a href="#byte-lab">Jump to byte lab</a></div>
     <aside class="contents"><nav>
       ${titles.map(t => `<a href="#${t}"><span></span>${t}</a>`).join("")}${entry}
     </nav></aside><article class="article-body">
       ${titles.map(t => `<h2 data-article-section id="${t}">${t}</h2>`).join("")}${body}
     </article>`, "example");
  check(link, widget);
  check("", widget, ["Intro"]);
  assert.throws(() => check(link, `<div hidden>${widget}</div>`), /hidden article destination/i);
  assert.throws(() => check("", `<div hidden>${widget}</div>`, ["Intro"]), /hidden article destination/i);
  assert.throws(() => check("", widget), /contents link/);
  assert.throws(() => check(link, ""), /contents link/);
  assert.throws(() => check(link, '<p id="byte-lab">Byte lab</p>'), /contents link/);
  assert.throws(() => check(link.replace("↔", "02"), widget), /contents number/);
  assert.throws(() => check(link.replace("#byte-lab", "#byte-lab-title"), widget), /contents link/);
  assert.throws(() => check(link, widget + '<h2 data-article-section id="another">Another section</h2>'), /contents link/);
});

test("only article sections need numbering and live anchor links", () => {
  const heading = '<article class="article-body"><h2 id="one"><span>1.</span> Intro</h2><!--<h2>2) Example</h2>--></article>';
  const link = '<a href="#one">Intro</a>';
  assertNumberedHeadings(`<h2>2026 in review</h2>${heading}${link}`, "example");
  assert.throws(() => assertNumberedHeadings(heading.replace("1.", "1)") + link, "example"), /period separator/);
  assert.throws(() => assertNumberedHeadings(`${heading}<!--${link}-->`, "example"), /section link is missing/);
});

test("section numbers and anchors must work together in each scripting mode", () => {
  const check = content => assertNumberedHeadings(`<article class="article-body">${content}</article>`, "example");
  const section = '<h2 id="one">1. Intro</h2>';
  const link = '<a href="#one">Intro</a>';
  check(`<noscript>${section}${link}</noscript>`);
  assert.throws(() => check(`${section}<noscript>${link}</noscript>`), /section link is missing/);
  assert.throws(() => check(`<noscript>${section}</noscript>`), /section link is missing/);
  check(`<noscript>${section}<svg><a xlink:href="#old" href="#one">Intro</a></svg></noscript>`);
  assert.throws(() => check(`${section}<svg><a xlink:href="#one" href="#old">Old</a></svg>`), /section link is missing/);
  assert.throws(() => check("<h2><noscript>1) </noscript>Intro</h2>"), /period separator/);
});

function inArticleBody(node) {
  for (let parent = node.parentNode; parent; parent = parent.parentNode) {
    if (parent.tagName === "article" && hasClass(parent, "article-body")) return true;
  }
  return false;
}

function assertNavigationUrls(html, path) {
  for (const node of renderedElements(html)) {
    if (node.tagName !== "a") continue;
    const href = attr(node, "href");
    if (!/^\/(?:about|projects|resume|blog)(?:\/|[?#]|$)/.test(href)) continue;
    if (/^\/blog(?:\/|[?#]|$)/.test(href) && inArticleBody(node)) continue;
    assert.match(href.split(/[?#]/)[0], /\/$/, `${path}: noncanonical link ${href}`);
  }
}

test("blog aliases are allowed in article prose but not generated navigation", () => {
  for (const href of ["/blog", "/blog#main", "/blog?view=all", "/blog/hello-world/index.html"]) {
    const link = `<a href="${href}">Read more</a>`;
    assertNavigationUrls(`<article class="article-body">${link}</article>`, "example");
    assert.throws(() => assertNavigationUrls(`<nav>${link}</nav>`, "example"), /noncanonical link/);
  }
});

test("extra listing links cannot disguise blog routes with an encoded prefix", () => {
  const check = href => {
    const html = `<a href="/blog/">Journal</a><footer><a href="${href}">More</a></footer>`;
    const [links] = parseBlogPage(html).linksByMode;
    verifyBlogLinks(links, new Set(["/blog/"]), "/blog/");
  };
  check("https://patrykopilka.me/%62logger/");
  assert.throws(() => check("https://patrykopilka.me/%62log/stale/"), /Unexpected blog link/);
  assert.throws(() => check("/bl%6Fg/"), /Unexpected blog link/);
  assert.throws(() => check("/%62log%2Fstale/"), /Unexpected blog link/);
});

test("each page names the Journal in navigation and uses the correct footer", () => {
  for (const path of files) {
    const nodes = [...renderedElements(read(path))];
    const nav = nodes.find(node => node.tagName === "nav");
    assert.ok(nav, path);
    const target = path.startsWith("blog/") ? "/blog/" : journalHome;
    const link = [...elements(nav)].find(node => attr(node, "href") === target);
    assert.ok(link, path);
    assert.equal(headingText(link).trim(), "Journal", path);

    const footer = nodes.find(node => node.tagName === "footer" && hasClass(node, "site-footer"));
    assert.ok(footer, path);
    if (path.startsWith("blog/")) {
      assert.match(headingText(footer), /INDEPENDENT TECHNICAL JOURNAL/, path);
    } else {
      const profile = [...elements(footer)].find(node => node.tagName === "a" && headingText(node).trim() === "GitHub");
      assert.ok(profile, path);
      assert.equal(attr(profile, "href"), "https://github.com/patrykopilka", path);
    }
  }
});

test("rendered portfolio and Journal navigation use direct directory URLs", () => {
  for (const path of files) {
    assertNavigationUrls(read(path), path);
    if (!path.startsWith("blog/")) {
      for (const links of parseBlogPage(read(path)).linksByMode) verifyBlogLinks(links, new Set(), "/");
    }
  }
  for (const section of ["projects", "resume", "blog"]) {
    assert.match(read(`${section}/index.html`), new RegExp(`href="/${section}/" aria-current="page"`));
  }
  const journal = read("blog/index.html");
  const { featuredLinks, latestLinks, seriesLinks, resultLinks } = parseBlogPage(journal);
  const articles = files.filter(path => /^blog\/[^/]+\/index\.html$/.test(path));
  const routes = articles.map(path => "/" + path.replace(/index\.html$/, ""));
  const series = ["/blog/s390-linux-kernel/", "/blog/running-linux-on-ibm-z/", "/blog/ibm-z-troubleshooting/"];
  const complete = series.every(route => routes.includes(route));
  assert.deepEqual(seriesLinks, complete ? series : [], "Only the complete series appears in reading order");
  assert.equal(featuredLinks.length, complete ? 0 : 1, "Exactly one series or standalone feature");
  assert.deepEqual([...featuredLinks, ...latestLinks, ...seriesLinks, ...resultLinks].sort(), routes.sort());
  if (complete) {
    const dates = new Map(routes.map(route => {
      const { meta } = headMetadata(read(route.slice(1) + "index.html"));
      return [route, Date.parse(meta["article:published_time"])];
    }));
    const lastPart = Math.max(...series.map(route => dates.get(route)));
    const latest = Math.max(...dates.values());
    assert.equal(latestLinks.length, latest > lastPart ? 1 : 0);
    if (latestLinks.length) assert.equal(dates.get(latestLinks[0]), latest);
  }
  if (files.includes("blog/endianness/index.html")) {
    assert.match(journal, /href="\/blog\/endianness\/"/);
  }
});

test("Projects introduces SimpleJim as an early Android prototype and links its source", () => {
  const html = read("projects/index.html");
  const slot = [...html.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/g)]
    .map(([card]) => card).find((card) => /<h2\b[^>]*>SimpleJim<\/h2>/.test(card));
  assert.ok(slot, "SimpleJim project card missing");
  assert.match(slot, /Early Android prototype/);
  assert.match(slot, /offline on Android without an account/);
  assert.match(slot, /href="https:\/\/github\.com\/patrykopilka\/SimpleJim"/);
  assert.match(slot, /SimpleJim source on GitHub/);
  assert.doesNotMatch(slot, /Play Store|Install now|Download APK/);
});

function topicRoutes(html) {
  return new Set(parseBlogPage(html).topicLinks.map(link => link.href).filter(href => href !== "/blog/"));
}

test("article links to other topics do not change the article's tags", () => {
  const body = `
    <article class="article-body">
      <p>Read the <a href="/blog/topics/intro/">introduction</a>.</p>
      <nav class="journal-topics"><a href="/blog/topics/other/">Further reading</a></nav>
    </article>`;
  const tags = '<nav class="journal-topics"><a href="/blog/topics/linux/">Linux</a></nav>';
  assert.deepEqual([...topicRoutes(tags + body)], ["/blog/topics/linux/"]);
  assert.deepEqual([...topicRoutes(body)], []);
});

test("topic filters match decoded destination headings and article counts", () => {
  const destination = '<main><section class="journal-intro"><h1>Input &amp; "Output"</h1></section></main>';
  const html = `<nav class="journal-topics">
    <a href="/blog/topics/input-output/" aria-label="Input &#38; &quot;Output&quot;, 2 articles">Input &amp; &#34;Output&#34; <span class="topic-count" aria-hidden="true">2</span></a>
  </nav>`;
  const matches = (markup, target = destination) =>
    matchesTopicLabel(parseBlogPage(markup).topicLinks[0], parseBlogPage(target).heading, 2);
  assert.ok(matches(html));
  assert.ok(!matches(html.replaceAll("Input", "Other")));
  assert.ok(!matches(html, destination.replace("Input", "Other")));
  assert.ok(!matches(html.replace("&#38;", "and")));
  assert.ok(!matches(html.replace(">2<", ">3<")));
  assert.ok(!matches(html.replace(" <span", "<span")));
});

test("topic filters cannot take their accessible names from other elements", () => {
  const nav = '<nav class="journal-topics"><a href="/blog/topics/intro/" aria-label="Intro, 1 article">' +
    'Intro <span id="count" class="topic-count" aria-hidden="true">1</span></a></nav>';
  const labelled = id => nav.replace("<a ", `<a aria-labelledby="${id}" `);
  assert.throws(() => parseBlogPage(labelled("count")), /topic label override/);
  assert.throws(() => parseBlogPage(labelled("count").replace("aria-labelledby", "aria-labeledby")), /topic label override/);
  assert.throws(() => parseBlogPage(labelled("other") +
    '<noscript><span hidden id="other">Other</span></noscript>'), /topic label override/);
  assert.throws(() => parseBlogPage(nav.replace("<nav ", '<nav aria-hidden="true" ')), /Hidden topic link/);
  assert.equal(parseBlogPage(nav + '<a aria-labelledby="count" href="/">Home</a>').topicLinks.length, 1);
});

test("All topics needs a visible label and a matching accessible name", () => {
  const label = (contents, attrs = "") => {
    const html = `<nav class="journal-topics"><a href="/blog/" ${attrs}>${contents}</a></nav>`;
    return parseBlogPage(html).topicLinks[0];
  };
  assert.equal(label("<span>All topics</span>").accessibleName, "All topics");
  const hidden = '<span aria-hidden="true">All topics</span>';
  assert.equal(label(hidden).text, "All topics");
  assert.equal(label(hidden).accessibleName, "");
  assert.equal(label('All <em aria-hidden=" TRUE ">topics</em>').accessibleName, "All ");
  assert.equal(label(hidden, 'aria-label="All topics"').accessibleName, "All topics");
  const nested = '<strong><span aria-label="Wrong">All topics</span></strong>';
  assert.equal(label(nested, 'aria-label="All topics"').accessibleName, "All topics");
  assert.equal(label('All topics<span aria-hidden="true" aria-label="Wrong"></span>').accessibleName, "All topics");
  assert.equal(label('All topics<img src="/favicon.svg" alt="" title="Decoration">').accessibleName, "All topics");
  const titledImage = '<span role="img" title="Wrong">All topics</span>';
  assert.equal(label('<span title="A note">All topics</span>').accessibleName, "All topics");
  assert.equal(label('All topics<img role="presentation" alt="" title="Decoration">').accessibleName, "All topics");
  assert.equal(label(titledImage, 'aria-label="All topics"').accessibleName, "All topics");
  assert.equal(label('All topics<span role="img" title="Decoration" aria-hidden="true"></span>').accessibleName, "All topics");
  assert.throws(() => label(titledImage), /topic label override/);
  assert.throws(() => label('All <b><span role="unknown ImG" title="Wrong">topics</span></b>'), /topic label override/);
  assert.throws(() => label(nested), /topic label override/);
  for (const attribute of ["aria-labelledby", "aria-labeledby"])
    assert.throws(() => label(`<span ${attribute}="other">All topics</span><span hidden id="other">Wrong</span>`),
      /topic label override/);
  for (const extra of [
    '<img src="/favicon.svg" alt="Wrong">',
    '<span role="img" title="Wrong"></span>',
    '<progress value="5" max="10"></progress>',
    '<input type="button" value="Wrong">',
    '<noscript><span aria-label="Wrong"></span></noscript>',
  ]) assert.throws(() => label("All topics" + extra), /topic label override/, extra);
});

test("topic links generate static filtered pages and preserve every matching article", () => {
  const paths = files.filter(p => /^blog\/[^/]+\/index\.html$/.test(p));
  const tags = new Map(paths.map(path => [
    '/' + path.replace(/index\.html$/, ''),
    topicRoutes(read(path)),
  ]));
  const byTopic = new Map();
  for (const [post, routes] of tags) {
    for (const route of routes) {
      if (!byTopic.has(route)) byTopic.set(route, []);
      byTopic.get(route).push(post);
    }
  }
  assert.ok(byTopic.has('/blog/topics/intro/'));
  assert.deepEqual(
    files.filter(p => p.startsWith('blog/topics/')).sort(),
    [...byTopic.keys()].map(route => route.slice(1) + 'index.html').sort()
  );
  const filters = ['/blog/', ...byTopic.keys()];
  const listings = new Map(filters.map(route => {
    const html = read(route.slice(1) + 'index.html');
    assert.match(html, /aria-label="Filter by topic"/);
    return [route, parseBlogPage(html, route)];
  }));
  for (const [route, page] of listings) {
    assert.equal(page.canonical, 'https://patrykopilka.me' + route);
    const expected = new Set([...filters, ...(route === '/blog/' ? tags.keys() : byTopic.get(route))]);
    for (const links of page.linksByMode) verifyBlogLinks(links, expected, route);
    assert.deepEqual(page.topicLinks.map(link => link.href).sort(), [...filters].sort(), route);
    for (const link of page.topicLinks) {
      assert.equal(link.current, link.href === route ? 'page' : undefined, route);
      if (link.href === '/blog/') {
        assert.equal(link.text, 'All topics');
        assert.equal(link.accessibleName, link.text);
      } else assert.ok(matchesTopicLabel(link, listings.get(link.href).heading, byTopic.get(link.href).length),
        `${route} has an incorrect label or count for ${link.href}`);
    }
    if (route !== '/blog/') {
      assert.deepEqual(page.featuredLinks, [], route);
      assert.deepEqual(page.latestLinks, [], route);
      assert.deepEqual(page.seriesLinks, [], route);
      assert.deepEqual(page.resultLinks.sort(), byTopic.get(route).sort(), route);
    }
  }
});

function assertIoRoutes(node) {
  if (node.tagName !== "figure" || !hasClass(node, "s390-figure") || attr(node, "id") !== "s390-io-routes") return;
  const details = [...elements(node)].find(child => child.tagName === "details" && hasClass(child, "dma-check"));
  assert.equal(details?.childNodes.find(child => child.tagName)?.tagName, "summary", "Missing DMA summary");
  const sources = [...elements(details)].filter(child => child.tagName === "a")
    .map(link => attr(link, "href")?.split("#")[0]);
  assert.ok(sources.includes("https://docs.kernel.org/6.12/core-api/dma-api-howto.html"), "Missing DMA guide");
  assert.ok(sources.includes("https://github.com/torvalds/linux/blob/v6.12/arch/s390/pci/pci.c"), "Missing PCI source");
}

test("only the S390 I/O figure requires its own DMA summary and source links", () => {
  const check = html => {
    for (const node of renderedElements(html)) assertIoRoutes(node);
  };
  const figure = '<figure class="s390-figure" id="s390-io-routes">';
  const details = `<details class="dma-check"><summary>DMA</summary>
    <a href="https://docs.kernel.org/6.12/core-api/dma-api-howto.html#using-streaming-dma-mappings">Guide</a>
    <a href="https://github.com/torvalds/linux/blob/v6.12/arch/s390/pci/pci.c#L305-L315">Source</a></details>`;
  check('<h2 id="s390-io-routes">S390 I/O routes</h2>');
  check('<figure id="s390-io-routes"></figure>');
  check(`<!--${figure}</figure>--><template>${figure}</figure></template>`);
  check(`${figure}${details}</figure>`);
  assert.throws(() => check(`<main><noscript>${figure}</figure></noscript></main>`), /Missing DMA summary/);
  assert.throws(() => check(`${figure}</figure>${details}`), /Missing DMA summary/);
  assert.throws(() => check(`${figure}${details.replace("dma-api-howto", "other")}</figure>${details}`), /Missing DMA guide/);
  assert.throws(() => check(`${figure}${details.replace("pci.c", "other.c")}</figure>${details}`), /Missing PCI source/);
});

test("Journal demos include decoded bytes and source links without scripting", () => {
  const articles = files.filter(p => /^blog\/[^/]+\/index\.html$/.test(p)).map(read);
  for (const html of articles) {
    for (const node of renderedElements(html)) {
      assertIoRoutes(node);
      if (node.tagName !== "section" || !node.attrs.some(attr => attr.name === "data-byte-lab")) continue;
      const lab = serializeOuter(node);
      assert.match(lab, /id="byte-lab"/);
      assert.match(lab, /id="hex-input"[^>]*readonly/);
      assert.match(lab, /id="reset-value"[^>]*hidden/);
      assert.match(lab, /id="big-bytes"[^>]*><b>12<\/b><b>34<\/b><b>56<\/b><b>78<\/b>/);
      assert.match(lab, /id="little-bytes"[^>]*><b>78<\/b><b>56<\/b><b>34<\/b><b>12<\/b>/);
      assert.match(lab, /id="decimal-value"[^>]*>305,419,896/);
      assert.match(lab, /id="lab-result"[^>]*>[^<]*0x78563412 \(2,018,915,346\)/);
    }
  }
});

test("long-form figures have accessible titles and static content", () => {
  const check = (html, markers) => {
    for (const id of markers) {
      assert.match(html, new RegExp(`<figure[^>]+aria-labelledby="${id}"`), id);
      assert.match(html, new RegExp(`id="${id}"`), id);
    }
  };
  const root = new URL("../dist/blog/", import.meta.url);
  const read = (slug) => {
    try { return readFileSync(new URL(`${slug}/index.html`, root), "utf8"); }
    catch (error) { if (error.code === "ENOENT") return ""; throw error; }
  };
  const endian = read("endianness");
  if (process.env.BLOG_EXPECT_FIGURES === "1" || endian.includes("wire-study-title")) check(endian, ["wire-study-title", "device-study-title", "fixture-study-title"]);
  const kernel = read("s390-linux-kernel");
  if (process.env.BLOG_EXPECT_FIGURES === "1" || kernel.includes("s390-lowcore-title")) {
    check(kernel, [
      "s390-lowcore-title", "s390-boot-paths-title", "s390-dat-indices-title", "s390-io-routes-title",
    ]);
    // The site can ship before the updated manuscript starts importing the new figures.
    if (process.env.BLOG_EXPECT_FIGURES === "1" || kernel.includes("s390-read-route-title")) {
      check(kernel, [
        "s390-source-share-title", "s390-read-route-title", "s390-instruction-mix-title", "s390-boot-log-title",
      ]);
    }
    assert.match(kernel, /id="dat-address"[^>]*value="0x0000000080123456"[^>]*readonly/);
    assert.match(kernel, /id="psw-steps"/);
    assert.match(kernel, /pci\.c#L305-L315/);
  }
});

test("the homepage ends with the Orbital footer and omits project and article cards", () => {
  const home = read("index.html");
  assert.match(home, /<body(?: [^>]*)? class="home-landing"/);
  assert.doesNotMatch(home, /data-home-landing-tail|data-systems-notes|Beyond the orbit|Projects in progress|Latest field note/);
  for (const links of parseBlogPage(home).linksByMode) {
    verifyBlogLinks(links, new Set(), "/");
    assert.equal(links.filter(href => href === journalHome).length, 2, "hero and planet only");
    assert.equal(links.filter(href => href === "/projects/").length, 2, "hero and planet only");
  }
  const footer = home.match(/<footer[^>]*class="site-footer site-footer--home"[^>]*>[\s\S]*?<\/footer>/)?.[0];
  assert.ok(footer);
  assert.match(footer, /Patryk Opilka/);
  assert.match(footer, /<p lang="pl"[^>]*>Działa\? Nie ruszaj\.<\/p>/);
  assert.match(footer, /href="https:\/\/github\.com\/patrykopilka"/);
  for (const path of files.filter(p => p !== "index.html")) {
    assert.doesNotMatch(read(path), /data-home-landing-tail|class="[^"]*(?:home-landing|site-footer--home)/);
    assert.match(read(path), /<footer class="site-footer"/);
  }
});

test("Pages redirects bookmarks to the Journal before the general path rule", () => {
  const rules = read("_redirects").split(/\r?\n/).map(line => line.trim())
    .filter(line => line && !line.startsWith("#")).map(line => line.split(/\s+/));
  function check(path, expected) {
    const rule = rules.find(([from]) => from.endsWith("*") ? path.startsWith(from.slice(0, -1)) : path === from);
    assert.ok(rule, path);
    const [from, to, code] = rule;
    assert.equal(code, "301", path);
    assert.equal(to.replace(":splat", path.slice(from.length - 1)), expected, path);
  }
  for (const slug of ["", "endianness", "topics/endianness", "topics/linux", "topics/s390x", "topics/systems"]) {
    const old = slug ? "/blog/" + slug : "/blog";
    const target = slug ? journalHome + slug + "/" : journalHome;
    for (const suffix of ["", "/", "/index.html"]) check(old + suffix, target);
  }
  const withdrawn = ["hello-world", "ibm-z-mvc", "s390-linux-kernel", "s390x-strlen", "running-linux-on-ibm-z",
    ...["astro", "cics", "db2", "dfsort", "ebcdic", "edge", "intro", "jcl", "qsam", "vsam", "zos"].map(t => "topics/" + t)];
  for (const slug of withdrawn) {
    for (const suffix of ["", "/", "/index.html"]) check("/blog/" + slug + suffix, journalHome);
  }
  check("/blog/another/path/", journalHome + "another/path/");
  check("/blog-assets/fonts/fonts.css", "/fonts/fonts.css");
});

test("sitemap lists only the canonical portfolio pages that do not redirect", () => {
  const body = read("sitemap.xml");
  const lines = body.trimEnd().split("\n");
  assert.equal(lines[0], '<?xml version="1.0" encoding="UTF-8"?>');
  assert.equal(lines[1], '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
  assert.equal(lines.at(-1), "</urlset>");
  const actual = lines.slice(2, -1).map(line => {
    const entry = line.match(/^  <url><loc>(https:\/\/patrykopilka\.me\/[^<]*)<\/loc><\/url>$/);
    assert.ok(entry, `unexpected sitemap entry: ${line}`);
    const url = new URL(entry[1]);
    assert.equal(url.origin, "https://patrykopilka.me");
    assert.ok(url.pathname.endsWith("/"), url.href);
    assert.equal(url.search + url.hash, "");
    assert.notEqual(url.pathname, "/404/");
    assert.doesNotMatch(url.pathname, /\.mdx?(?:\/|$)|\/_astro\/|\/licenses\/|\/private\//i);
    return url.href;
  });
  assert.equal(actual.length, new Set(actual).size);
  const expected = files.filter(path => !path.startsWith("blog/") && !/<meta\b[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(read(path)))
    .map(path => {
      const match = read(path).match(/rel="canonical" href="(https:\/\/patrykopilka\.me\/[^"]*)"/);
      assert.ok(match, `missing canonical: ${path}`);
      const fromOutput = 'https://patrykopilka.me/' + path.replace(/index\.html$/, "");
      assert.equal(match[1], fromOutput, `canonical does not match output: ${path}`);
      return match[1];
    });
  assert.deepEqual(actual.slice().sort(), expected.sort());
});

test("robots.txt is plain text and names the exact HTTPS sitemap", () => {
  const robots = read("robots.txt");
  assert.equal(robots, "User-agent: *\nAllow: /\n\nSitemap: https://patrykopilka.me/sitemap.xml\n");
  assert.doesNotMatch(robots, /<!doctype|<html/i);
});

test("the top-level 404 has useful links, no canonical, and cannot enter the sitemap", () => {
  const html = read("404.html");
  assert.match(html, /<title>Page not found — Patryk Opilka<\/title>/);
  assert.match(html, /<h1[^>]*>Page not found\.<\/h1>/);
  assert.match(html, /<meta name="robots" content="noindex"/);
  assert.doesNotMatch(html, /rel="canonical"|http-equiv="refresh"/);
  const main = html.match(/<main[^>]+>[\s\S]*?<\/main>/)?.[0];
  assert.ok(main);
  assert.match(main, /<span lang="pl"[^>]*>U mnie działa\.<\/span>/);
  for (const href of ["/", journalHome]) assert.ok(main.includes(`href="${href}"`), href);
  assert.doesNotMatch(read("sitemap.xml"), /\/404(?:\.html|\/)<\/loc>/);
});

test("Signal pairs the Projects carousel with a readable no-script project list", () => {
  const page = read("projects/index.html");
  const gallery = page.match(/<section[^>]*data-project-carousel[^>]*>[\s\S]*?<\/section>/)?.[0];
  assert.ok(gallery);
  assert.match(gallery, /data-initial-index="1"/);
  assert.match(gallery, /<h1[^>]*id="projects-title"[^>]*>Projects/);
  const cards = [...gallery.matchAll(/<button[^>]*data-carousel-card[^>]*>[\s\S]*?<\/button>/g)].map(([html]) => html);
  assert.equal(cards.length, 3);
  assert.match(cards[0], /aria-controls="project-journal" aria-pressed="false"/);
  assert.match(cards[0], /<strong\b[^>]*>Journal<\/strong>/);
  assert.match(cards[1], /aria-controls="project-simplejim" aria-pressed="true"/);
  assert.match(cards[2], /aria-controls="project-tools" aria-pressed="false"/);
  for (const [index, label] of ["LIVE SITE", "PROTOTYPE", "LIVE SITE"].entries())
    assert.ok(cards[index].includes(label));
  assert.doesNotMatch(gallery, /RESERVED|Being prepared|IN PROGRESS|s390x Kernel Lab|on the way/);
  assert.ok(cards.every(card => card.includes('viewBox="0 0 300 400"')));
  const articles = [...gallery.matchAll(/<article[^>]*data-carousel-panel[^>]*>[\s\S]*?<\/article>/g)].map(([html]) => html);
  assert.equal(articles.length, 3);
  for (const [index, item] of articles.entries()) {
    assert.doesNotMatch(item.match(/^<article[^>]*>/)?.[0], /\shidden(?:\s|=|>)/);
    const label = ["Hardware / Software · LIVE SITE", "Android / Offline · PROTOTYPE", "Web / Reference · LIVE SITE"][index];
    assert.ok(item.includes(label), `Missing project label without JavaScript: ${label}`);
  }
  assert.match(articles[0], /id="project-journal"/);
  assert.match(articles[0], /<h2\b[^>]*>Journal<\/h2>/);
  assert.match(articles[0], /Compare byte orders side by side\.[\s\S]*C examples[\s\S]*Browse articles by topic\./);
  const journal = [...renderedElements(articles[0])].find(n => n.tagName === "a" && headingText(n) === "Open the Journal");
  assert.equal(attr(journal, "href"), journalHome);
  assert.match(articles[1], /Record sets, reps and weight in pounds\.[\s\S]*local draft\.[\s\S]*each exercise\./);
  assert.match(articles[2], /WADAFUK!\?/);
  assert.match(articles[2], /Independent research prototype/);
  assert.match(articles[2], /Compare editions of the WADA Prohibited List/);
  assert.match(gallery, /role="status" data-carousel-selection/);
  assert.match(gallery, /href="https:\/\/github\.com\/patrykopilka\/patrykopilka\.me"/);
  assert.match(articles[2], /href="https:\/\/wadafuk\.org\/"/);
  for (const item of articles) {
    assert.equal((item.match(/<li\b[^>]*>/g) ?? []).length, 3);
    assert.match(item, /class="brief-source/);
  }
  assert.doesNotMatch(gallery, /codepen\.io|<iframe|project-case|polishedcrumb|<script[^>]*src="https?:/i);
  for (const path of files.filter((p) => p !== "projects/index.html"))
    assert.doesNotMatch(read(path), /data-project-carousel/);
  const styles = [...page.matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)]
    .map((m) => read(m[1])).join("\n");
  assert.match(styles, /aspect-ratio:3\/4/);
  assert.match(styles, /touch-action:pan-y pinch-zoom/);
  assert.match(styles, /\.gallery-card(?:\[data-astro-cid-[^\]]+\])?\{[^{}]*touch-action:pan-y pinch-zoom/);
  assert.match(styles, /\.project-gallery(?:\[data-astro-cid-[^\]]+\])?\[data-ready\][^{]*\.gallery-stage/);
});

test("Projects alone has a click-through matrix canvas and a manual motion toggle", () => {
  const page = read("projects/index.html");
  assert.match(page, /<div[^>]+class="project-atmosphere"[^>]+aria-hidden="true"[^>]*><canvas[^>]+data-projects-matrix/);
  assert.match(page, /<button[^>]+data-matrix-toggle[^>]+hidden[^>]*>Pause background<\/button>/);
  for (const path of files.filter((p) => p !== "projects/index.html"))
    assert.doesNotMatch(read(path), /data-projects-matrix|data-matrix-toggle/);
  const styles = [...page.matchAll(/<link rel="stylesheet" href="\/([^"]+)"/g)]
    .map((m) => read(m[1])).join("\n");
  assertClassRule(styles, "project-atmosphere", ["position:fixed", "inset:0", "pointer-events:none"]);
});

function decodeHtmlText(value) {
  return value.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_, decimal, hex, name) =>
    decimal ? String.fromCodePoint(Number(decimal)) : hex ? String.fromCodePoint(Number.parseInt(hex, 16)) :
      ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[name.toLowerCase()]);
}

function headMetadata(html) {
  const head = html.match(/<head>([\s\S]*?)<\/head>/)?.[1];
  assert.ok(head);
  const entries = [...head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g)];
  assert.equal(new Set(entries.map(([, name]) => name)).size, entries.length);
  return { head, meta: Object.fromEntries(entries.map(([, name, value]) => [name, value])) };
}

test("public pages have distinct search descriptions and matching link metadata", () => {
  const descriptions = new Set();
  for (const path of files) {
    const { head, meta } = headMetadata(read(path));
    if (path === "404.html") {
      assert.equal(meta.robots, "noindex");
      assert.doesNotMatch(head, /<link rel="canonical"|property="og:|name="twitter:|application\/ld\+json/);
      continue;
    }
    const title = decodeHtmlText(head.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "");
    assert.ok(meta.description && !descriptions.has(meta.description), path);
    descriptions.add(meta.description);
    assert.ok(title, path);
    assert.equal(decodeHtmlText(meta["og:title"]), title, path);
    assert.equal(decodeHtmlText(meta["twitter:title"]), title, path);
    assert.equal(meta["og:description"], meta.description, path);
    assert.equal(meta["twitter:description"], meta.description, path);
    assert.equal(meta["og:url"], head.match(/rel="canonical" href="([^"]+)"/)?.[1], path);
    assert.equal(meta["og:site_name"], "Patryk Opilka", path);
    if (path.startsWith("blog/")) {
      assert.equal(meta["twitter:card"], "summary", path);
      assert.ok(!meta["og:image"] && !meta["twitter:image"], path);
      continue;
    }
    assert.equal(meta["twitter:card"], "summary_large_image", path);
    assert.equal(meta["og:image"], "https://patrykopilka.me/images/patryk-opilka.png", path);
    assert.equal(meta["twitter:image"], meta["og:image"], path);
    assert.equal(meta["og:image:type"], "image/png", path);
    assert.equal(meta["og:image:width"], "1200", path);
    assert.equal(meta["og:image:height"], "630", path);
    assert.match(meta["og:image:alt"], /Patryk Opilka.*computer engineer.*NJIT.*IBM/i, path);
    assert.equal(meta["twitter:image:alt"], meta["og:image:alt"], path);
  }
});

test("the portfolio share image is a 1200 × 630 PNG", () => {
  const image = readFileSync(resolve(dist, "images/patryk-opilka.png"));
  assert.equal(image.toString("hex", 0, 8), "89504e470d0a1a0a");
  assert.equal(image.toString("ascii", 12, 16), "IHDR");
  assert.equal(image.readUInt32BE(16), 1200);
  assert.equal(image.readUInt32BE(20), 630);
});

test("Home and About describe the same person and articles keep their BlogPosting data", () => {
  for (const path of files) {
    const html = read(path);
    const { head, meta } = headMetadata(html);
    const declarations = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    const article = /^blog\/[^/]+\/index\.html$/.test(path);
    const profile = path === "index.html" || path === "about/index.html";
    assert.equal(declarations.length, article || profile ? 1 : 0, path);
    assert.equal(meta["og:type"], path === "404.html" ? undefined : article ? "article" : "website", path);
    if (profile) {
      assert.deepEqual(JSON.parse(declarations[0][1]), {
        "@context": "https://schema.org",
        "@type": "Person",
        "@id": "https://patrykopilka.me/#person",
        name: "Patryk Opilka",
        url: "https://patrykopilka.me/",
        sameAs: ["https://github.com/patrykopilka"],
        worksFor: { "@type": "Organization", name: "IBM" },
        affiliation: { "@type": "CollegeOrUniversity", name: "NJIT" },
      }, path);
    }
    if (!article) continue;
    const schema = JSON.parse(declarations[0][1]);
    const visibleHeadline = html.match(/<h1(?:\s[^>]*)?>([\s\S]*?)<\/h1>/)?.[1];
    assert.ok(visibleHeadline, path);
    assert.equal(schema["@context"], "https://schema.org");
    assert.equal(schema["@type"], "BlogPosting");
    assert.equal(schema.headline, decodeHtmlText(visibleHeadline.replace(/<[^>]+>/g, "")), path);
    assert.equal(schema.description, decodeHtmlText(meta.description), path);
    const author = [...renderedElements(html)].find(node =>
      hasClass(node, "author") && hasClass(node.parentNode, "article-meta"));
    assert.ok(author, path);
    assert.equal(headingText(author), "By " + schema.author.name, path);
    assert.deepEqual(schema.author, { "@type": "Person", name: "Patryk Opilka", url: "https://patrykopilka.me/about/" });
    assert.equal(schema.datePublished, html.match(/<time datetime="([^"]+)"/)?.[1], path);
    assert.equal(meta["article:published_time"], schema.datePublished, path);
    assert.equal(schema.mainEntityOfPage["@id"], meta["og:url"], path);
    assert.equal(schema.dateModified, undefined);
    assert.equal(schema.image, undefined);
  }
});

test("only the Journal landing page marks the Journal index link as current", () => {
  const journalPages = files.filter((path) => path.startsWith("blog/"));
  assert.ok(journalPages.includes("blog/index.html"));
  assert.ok(journalPages.includes("blog/hello-world/index.html"));
  for (const path of journalPages) {
    const nav = read(path).match(/<nav aria-label="Main navigation">([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav, path);
    const link = nav.match(/<a\b[^>]*\bhref="\/blog\/"[^>]*>/)?.[0];
    assert.ok(link, path);
    assert.match(link, /\bdata-journal-section="true"/, path);
    const currentPageLinks = [...nav.matchAll(/<a\b[^>]*\baria-current="page"[^>]*>/g)].map((match) => match[0]);
    assert.deepEqual(currentPageLinks, path === "blog/index.html" ? [link] : [], path);
  }
});

test("the hidden receiver contains only the handoff and stays out of search", () => {
  const html = read("handoff/index.html");
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /<main|<a |<h1|rel="canonical"/);
  assert.doesNotMatch(read("sitemap.xml"), /\/handoff\//);
  const script = /<script type="module" src="\/([^"]+)"/.exec(html);
  assert.ok(script);
  const entry = read(script[1]);
  // Astro can split the transport into a shared chunk with the departing page.
  const chunks = [...entry.matchAll(/from\s*["']\.\/([^"']+\.js)["']/g)].map(([, name]) => read("_astro/" + name));
  assert.ok([entry, ...chunks].some(source => source.includes("orbit/1")));
});
