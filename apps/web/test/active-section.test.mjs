import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/scripts/ledger-blog.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});

function outline(initialY = 0, { nav = ['first', 'byte-lab', 'second', 'café'], hidden = [] } = {}) {
  const window = { scrollY: initialY, innerHeight: 1440, addEventListener(name, handler) { this[name] = handler; } };
  let finishFonts;
  const fonts = { ready: new Promise(resolve => { finishFonts = resolve; }) };
  const panel = {
    scrollTop: 0, clientHeight: 80, scrollHeight: nav.length * 40,
    querySelectorAll: () => links,
    addEventListener(name, handler) { this[name] = handler; },
    getBoundingClientRect() { return { top: 100, bottom: 100 + this.clientHeight }; },
    contains(element) { return links.includes(element); },
  };
  const positions = { first: 200, 'byte-lab': 400, 'byte-lab-title': 490, second: 1200, café: 1370 };
  const links = nav.map((id, index) => {
    const classes = new Set();
    const attributes = new Map([['href', '#' + id]]);
    return {
      id, classes,
      getBoundingClientRect() {
        const top = 100 + 40 * index - panel.scrollTop;
        return { top, bottom: top + 40 };
      },
      classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
      getAttribute: name => attributes.get(name),
      setAttribute: (name, value) => attributes.set(name, value),
      removeAttribute: name => attributes.delete(name),
    };
  });
  const targets = Object.keys(positions).map(id => ({
    id,
    closest: () => hidden.includes(id) ? {} : null,
    checkVisibility: () => !hidden.includes(id),
    getBoundingClientRect: () => ({ top: hidden.includes(id) ? 0 : positions[id] - window.scrollY }),
    matches: selector => selector === ':target' && window.fragment === id,
  }));
  const article = { querySelectorAll: () => targets };
  const document = {
    fonts, documentElement: { scrollHeight: 3600, dataset: {} },
    querySelector: selector => selector === '.article-body' ? article : selector.includes('.contents') ? panel : null,
    querySelectorAll: () => [],
  };
  vm.runInNewContext(outputText, {
    document, window, requestAnimationFrame: callback => callback(), exports: {}, require: () => ({}),
  });

  function expectCurrent(...ids) {
    assert.deepEqual(links.filter(a => a.classes.has('current')).map(a => a.id), ids);
    assert.deepEqual(links.filter(a => a.getAttribute('aria-current') === 'location').map(a => a.id), ids);
  }
  function jump(id, gap = 63) {
    window.scrollY = positions[id] - gap;
    window.scroll();
  }
  return {
    window, document, positions, targets, links, panel, jump, expectCurrent,
    async fontsReady() { finishFonts(); await fonts.ready; },
  };
}

test('wait for final font metrics before enabling smooth scroll and revealing the current link', async () => {
  const { document, window, positions, panel, expectCurrent, fontsReady } = outline(1370 - 63);
  const root = document.documentElement;
  expectCurrent('café');
  assert.equal(root.dataset.fontsReady, undefined);
  assert.equal(panel.scrollTop, 0);
  // A font swap can move a section across the reading line without a scroll event.
  positions.café += 100;
  await fontsReady();
  expectCurrent('second');
  assert.equal(root.dataset.fontsReady, '');
  assert.equal(panel.scrollTop, 40);
  assert.equal(window.scrollY, 1370 - 63);
});

test('only move the contents panel as far as needed on section changes and resize', async () => {
  const { window, panel, jump, fontsReady } = outline();
  await fontsReady();
  jump('café');
  assert.equal(panel.scrollTop, 80);
  jump('second');
  assert.equal(panel.scrollTop, 80);
  jump('byte-lab');
  assert.equal(panel.scrollTop, 40);
  // Reading other entries in the panel should not fight page scrolling.
  panel.scrollTop = 80;
  window.scroll();
  assert.equal(panel.scrollTop, 80);
  panel.scrollTop = 0;
  panel.clientHeight = 50;
  window.resize();
  assert.equal(panel.scrollTop, 30);
  assert.equal(window.scrollY, 400 - 63);
});

test('tracking a distant section does not scroll a focused contents link away', async () => {
  const { document, panel, links, jump, expectCurrent, fontsReady } = outline();
  await fontsReady();
  document.activeElement = links[0];
  jump('café');
  expectCurrent('café');
  assert.equal(panel.scrollTop, 0);
  assert.equal(document.activeElement, links[0]);
  document.activeElement = links[1];
  panel.focusout();
  assert.equal(panel.scrollTop, 0);
  document.activeElement = null;
  panel.focusout();
  assert.equal(panel.scrollTop, 80);
});

test('the active entry follows the article when the widget moves relative to its contents link', () => {
  for (const nav of [['first', 'second', 'byte-lab', 'café'], ['byte-lab', 'first', 'second', 'café']]) {
    const { jump, expectCurrent } = outline(0, { nav });
    for (const id of ['first', 'byte-lab', 'second', 'café', 'second', 'byte-lab', 'first']) {
      jump(id);
      expectCurrent(id);
    }
  }
});

test('hidden destinations cannot take the indicator at the top, between sections or at the bottom', () => {
  const hidden = ['first', 'second', 'café'];
  const { window, document, jump, expectCurrent } = outline(0, { hidden });
  expectCurrent();
  jump('byte-lab');
  expectCurrent('byte-lab');
  window.fragment = 'café';
  window.scrollY = document.documentElement.scrollHeight - window.innerHeight;
  window.scroll();
  expectCurrent('byte-lab');
  hidden.push('byte-lab');
  window.resize();
  expectCurrent();
});

test('a destination hidden by CSS is skipped even when visibility checks need the layout fallback', () => {
  const { targets, jump, expectCurrent } = outline();
  const lab = targets.find(target => target.id === 'byte-lab');
  lab.checkVisibility = () => false;
  lab.getBoundingClientRect = () => ({ top: 0 });
  jump('first');
  expectCurrent('first');
  jump('second');
  expectCurrent('second');
  delete lab.checkVisibility;
  lab.getClientRects = () => [];
  jump('first');
  expectCurrent('first');
});

test('Byte lab stays current as its nested title passes the reading line in either direction', () => {
  const { jump, expectCurrent } = outline();
  jump('first');
  expectCurrent('first');
  jump('byte-lab');
  expectCurrent('byte-lab');
  jump('byte-lab-title');
  expectCurrent('byte-lab');
  jump('second', 53);
  expectCurrent('second');
  jump('byte-lab-title');
  expectCurrent('byte-lab');
  jump('first');
  expectCurrent('first');
});

test('initial scroll, resize and jumps distinguish adjacent headings on tall screens', () => {
  const { window, positions, jump, expectCurrent } = outline(1200 - 63);
  expectCurrent('second');
  positions.second += 150;
  window.resize();
  expectCurrent('byte-lab');
  jump('café');
  expectCurrent('café');
  window.scrollY = 0;
  window.scroll();
  expectCurrent();
});

test('the final links can share a scroll position at the bottom of the article', () => {
  const { document, window, expectCurrent } = outline();
  document.documentElement.scrollHeight = window.innerHeight + 1000;
  window.scrollY = 1000;
  window.fragment = 'second';
  window.scroll();
  expectCurrent('second');
  window.fragment = 'café';
  window.hashchange();
  expectCurrent('café');
  window.fragment = 'second';
  window.hashchange();
  expectCurrent('second');
});

test('a requested section in a short article can become current without a scroll range', () => {
  const { document, window, expectCurrent } = outline();
  document.documentElement.scrollHeight = window.innerHeight;
  window.resize();
  expectCurrent();
  window.fragment = 'byte-lab';
  window.hashchange();
  expectCurrent('byte-lab');
});
