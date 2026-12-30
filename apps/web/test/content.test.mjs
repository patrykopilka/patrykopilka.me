import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { existsSync, readFileSync } from "node:fs";
import ts from "typescript";
import { articleOutline, markArticleSections } from "../src/scripts/article-outline.mjs";
import { journalSections } from "../src/scripts/journal.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const data = read("../src/data/experience.ts");
const output = ts.transpileModule(data, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
  },
}).outputText;
const context = { exports: {} };
vm.runInNewContext(output, context);
const entry = context.exports.ibmExperience;

const postOn = (id, day) => ({ id, data: { date: new Date(Date.UTC(2026, 0, day)) } });
const first = postOn("s390-linux-kernel", 2);
const second = postOn("running-linux-on-ibm-z", 4);
const third = postOn("ibm-z-troubleshooting", 4);
const oldest = postOn("hello-world", 1);

test("the Journal leads with the newest standalone post exactly once above the complete series", () => {
  const newest = postOn("other", 6);
  const recent = postOn("also-recent", 5);
  const posts = [newest, recent, third, second, first, oldest];
  const { featured, series, older } = journalSections(posts);
  assert.equal(featured, newest);
  assert.deepEqual(series.map(part => part.post), [first, second, third]);
  assert.deepEqual(older, [recent, oldest]);
});

test("the series stays first unless a standalone post is newer than every part", () => {
  const tied = postOn("same-day", 4);
  const earlierThird = postOn(third.id, 3);
  for (const posts of [
    [tied, second, earlierThird, first, oldest],
    [third, second, first, oldest],
    [third, second, first],
  ]) {
    const { featured, older } = journalSections(posts);
    assert.equal(featured, undefined);
    assert.deepEqual(older, posts.filter(post => post === tied || post === oldest));
  }
});

test("the Journal retains the regular latest article layout for incomplete selections", () => {
  const newest = postOn("other", 5);
  const posts = [newest, third, second, first, oldest];
  for (const omitted of [first, second, third]) {
    const partial = posts.filter(post => post !== omitted);
    assert.deepEqual(journalSections(partial), { featured: newest, series: [], older: partial.slice(1) });
  }
  assert.deepEqual(journalSections([oldest]), { featured: oldest, series: [], older: [] });
  assert.deepEqual(journalSections([]), { featured: undefined, series: [], older: [] });
});

test("only headings collected by Astro receive the article section marker", () => {
  const heading = { type: "element", tagName: "h2", properties: { id: "intro" } };
  const nodes = [
    { type: "raw", value: '<h2 id="raw">Example</h2>' },
    { type: "mdxJsxFlowElement", name: "h2" },
    { type: "element", tagName: "h3", properties: {} },
  ];
  const unchanged = structuredClone(nodes);
  markArticleSections()({ type: "root", children: [...nodes, { type: "element", tagName: "section", children: [heading] }] });
  assert.deepEqual(nodes, unchanged);
  assert.deepEqual(heading.properties, { id: "intro", "data-article-section": "" });
});

test("article contents preserve authored chapter numbers, titles and anchors", () => {
  const headings = [
    ["01. First", "01-first"],
    ["2 Second", "2-second"],
    ["Worked example", "example"],
    ["10. Later", "10-later"],
    ["32-bit words", "32-bit-words"],
    ["4.2 limits", "limits"],
  ].map(([text, slug]) => ({ depth: 2, text, slug }));
  headings.push({ depth: 3, text: "11. Nested", slug: "nested" });
  assert.deepEqual(articleOutline(headings), [
    { slug: "01-first", number: "01", title: "First" },
    { slug: "2-second", number: "02", title: "Second" },
    { slug: "example", number: "", title: "Worked example" },
    { slug: "10-later", number: "10", title: "Later" },
    { slug: "32-bit-words", number: "", title: "32-bit words" },
    { slug: "limits", number: "", title: "4.2 limits" },
  ]);
});

test("IBM entry contains exactly the approved summary and start date", () => {
  assert.equal(entry.company, "IBM");
  assert.equal(
    entry.summary,
    "Experience in IBM Z I/O enablement, with a technical focus on PCIe bring-up and Linux on s390x.",
  );
  assert.equal(entry.startDate, "2026-05-18");
  assert.equal(entry.startDateLabel, "May 18, 2026");
  assert.deepEqual(Object.keys(entry).sort(), [
    "company",
    "startDate",
    "startDateLabel",
    "summary",
  ]);
  assert.doesNotMatch(
    read("../src/pages/resume.astro") + data,
    /DMA|VFIO|IOMMU|\[Role title\]|\[Dates\]/,
  );
});

test("About uses Horizon without a design switcher", () => {
  assert.match(read("../src/pages/about.astro"), /<AboutContent \/>/);
  assert.match(
    read("../src/components/AboutContent.astro"),
    /<canvas data-horizon aria-hidden="true"/,
  );
  assert.doesNotMatch(
    read("../src/components/AboutContent.astro"),
    /<nav[^>]+direction-nav/,
  );
});

test("production source excludes the private review hub and alternate designs", () => {
  assert.equal(
    existsSync(new URL("../src/pages/explore", import.meta.url)),
    false,
  );
  assert.doesNotMatch(
    read("../src/components/AboutContent.astro"),
    /about-page--systems|editorial-sheet|field-sheet|variant/,
  );
  assert.doesNotMatch(
    read("../src/components/HomeContent.astro"),
    /home--observatory|home--terminal|variant/,
  );
});

test("required check blocks this verification PR", () => {
  assert.fail("Intentional failure to verify branch rules. Close without merging.");
});
