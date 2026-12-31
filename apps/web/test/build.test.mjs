import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { attr, elements, hidden, parseHtmlDocuments, verifyHeadingsAndIds } from "./markup.mjs";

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

function linksByMode(html) {
  return Array.from(parseHtmlDocuments(html), ({ document }) => [...elements(document)]
    .filter(node => node.tagName === "a" || node.tagName === "area")
    .map(node => attr(node, "href")).filter(href => href !== undefined));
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
  assert.deepEqual(files.toSorted(), [
    "404.html",
    "about/index.html",
    "index.html",
    "projects/index.html",
    "resume/index.html",
  ]);
  assert.ok(!readdirSync(dist, { recursive: true }).some(path => /\.mdx?$/.test(path)));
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

test("only the three local planet destinations receive Signature and no gallery controls", () => {
  const arrivals = files.filter(path => read(path).includes("planet-signature"));
  assert.deepEqual(arrivals.sort(), ["about/index.html", "projects/index.html", "resume/index.html"]);
  for (const path of [...arrivals, "index.html"]) {
    assert.doesNotMatch(read(path), /id="gallery"|Arrivals\.html|[?&]flight=|studio\.mjs/);
  }
});

test("only Home receives Reprise and all three local destinations link home", () => {
  assert.deepEqual(files.filter(path => read(path).includes("planet-reprise")), ["index.html"]);
  for (const path of ["about/index.html", "projects/index.html", "resume/index.html"]) {
    assert.match(read(path), /<a [^>]*href="\/"/);
  }
  assert.doesNotMatch(read("index.html"), /Homeward\.html|return=daybreak|studio\.mjs/);
});

test("only live links and assets need local files", () => {
  const example = '<a href="/stale/">Example</a>';
  const html = `<!--${example}--><template>${example}</template><script>const sample = '${example}';</script>
    <base href="/"><a href="/about/">About</a><img src="/image.webp">`;
  assert.deepEqual([...references(html)], ["/about/", "/image.webp"]);
});

test("SVG links prefer href in either attribute order and scripting mode", () => {
  for (const [attrs, target] of [
    ['xlink:href="/unused/" href="/about/"', "/about/"],
    ['href="/about/" xlink:href="/unused/"', "/about/"],
    ['xlink:href="/unused/" href=""', ""],
    ['xlink:href="/about/"', "/about/"],
    ['href="/about/"', "/about/"],
  ]) {
    const svg = `<svg><a ${attrs}><text>Read</text></a></svg>`;
    const fallback = `<noscript>${svg}</noscript>`;
    assert.deepEqual(linksByMode(svg + fallback), [[target], [target, target]], attrs);
    assert.deepEqual([...references(svg)], [target], attrs);
    assert.deepEqual([...references(fallback)], [target], attrs);
  }
});

test("local SVG references check only the active destination", () => {
  assertLocalReferences('<svg><image xlink:href="/missing.svg" href="/favicon.svg"/></svg>', "index.html");
  assert.throws(() => assertLocalReferences(
    '<noscript><svg><a xlink:href="/about/" href="/missing/">Missing</a></svg></noscript>', "index.html"),
    /missing \/missing\//);
});

test("fallback links and assets must resolve when scripting is disabled", () => {
  const check = html => assertLocalReferences(`<main><noscript>${html}</noscript></main>`, "index.html");
  check('<a href="/projects/">Projects</a><template><a href="/missing/">Example</a></template>');
  assert.throws(() => check('<a href="/stale/">Old</a>'), /missing \/stale\//);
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

test("About and Projects use the shared fonts", () => {
  for (const path of ["about/index.html", "projects/index.html"]) {
    const nodes = [...renderedElements(read(path))];
    assert.ok(nodes.some(node => node.tagName === "link" && attr(node, "rel") === "stylesheet"
      && attr(node, "href") === "/fonts/fonts.css"), path);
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


function headingText(node, scriptingEnabled) {
  if (node.nodeName === "#text") return hidden(node.parentNode) ? "" : node.value;
  if (!node.tagName || ["script", "style", "template"].includes(node.tagName)) return "";
  if (scriptingEnabled && node.tagName === "noscript") return "";
  return node.childNodes.map(child => headingText(child, scriptingEnabled)).join("");
}

test("each page names the Journal in navigation and uses the correct footer", () => {
  for (const path of files) {
    const nodes = [...renderedElements(read(path))];
    const nav = nodes.find(node => node.tagName === "nav");
    assert.ok(nav, path);
    const link = [...elements(nav)].find(node => attr(node, "href") === journalHome);
    assert.ok(link, path);
    assert.equal(headingText(link).trim(), "Journal", path);

    const footer = nodes.find(node => node.tagName === "footer" && hasClass(node, "site-footer"));
    assert.ok(footer, path);
    const profile = [...elements(footer)].find(node => node.tagName === "a" && headingText(node).trim() === "GitHub");
    assert.ok(profile, path);
    assert.equal(attr(profile, "href"), "https://github.com/patrykopilka", path);
  }
});

test("navigation uses direct directory URLs and never the old Journal addresses", () => {
  for (const path of files) {
    for (const href of linksByMode(read(path)).flat()) {
      const url = new URL(href, "https://patrykopilka.me/" + path.replace(/index\.html$/, ""));
      if (url.origin !== "https://patrykopilka.me") continue;
      assert.doesNotMatch(decodeURIComponent(url.pathname), /^\/blog(?:\/|$)/, `${path}: ${href}`);
      if (/^\/(?:about|projects|resume)(?:\/|$)/.test(url.pathname)) {
        assert.match(url.pathname, /\/$/, `${path}: noncanonical link ${href}`);
      }
    }
  }
  for (const section of ["projects", "resume"]) {
    assert.match(read(`${section}/index.html`), new RegExp(`href="/${section}/" aria-current="page"`));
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

test("the homepage ends with the Orbital footer and omits project and article cards", () => {
  const home = read("index.html");
  assert.match(home, /<body(?: [^>]*)? class="home-landing"/);
  assert.doesNotMatch(home, /data-home-landing-tail|data-systems-notes|Beyond the orbit|Projects in progress|Latest field note/);
  for (const links of linksByMode(home)) {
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
    ...["astro", "computer-architecture", "debugging", "pcie", "zos"].map(t => "topics/" + t)];
  for (const slug of withdrawn) {
    for (const suffix of ["", "/", "/index.html"]) check("/blog/" + slug + suffix, journalHome);
  }
  // Close names must not match the rules above.
  check("/blog/endianness-notes/", journalHome + "endianness-notes/");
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
  const expected = files.filter(path => !/<meta\b[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(read(path)))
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

test("Home and About describe the same person", () => {
  for (const path of files) {
    const html = read(path);
    const { head, meta } = headMetadata(html);
    const declarations = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    const profile = path === "index.html" || path === "about/index.html";
    assert.equal(declarations.length, profile ? 1 : 0, path);
    assert.equal(meta["og:type"], path === "404.html" ? undefined : "website", path);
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
