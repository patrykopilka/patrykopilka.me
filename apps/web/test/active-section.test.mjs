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
  const positions = { first: 200, 'byte-lab': 400, 'byte-lab-title': 490, second: 1200, café: 1370 };
  const links = nav.map(id => {
    const classes = new Set();
    const attributes = new Map([['href', '#' + id]]);
    return {
      id, classes,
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
    documentElement: { scrollHeight: 3600 },
    querySelector: selector => selector === '.article-body' ? article : null,
    querySelectorAll: selector => selector.includes('.contents') ? links : [],
  };
  vm.runInNewContext(outputText, { document, window, exports: {}, require: () => ({}) });

  function expectCurrent(...ids) {
    assert.deepEqual(links.filter(a => a.classes.has('current')).map(a => a.id), ids);
    assert.deepEqual(links.filter(a => a.getAttribute('aria-current') === 'location').map(a => a.id), ids);
  }
  function jump(id, gap = 63) {
    window.scrollY = positions[id] - gap;
    window.scroll();
  }
  return { window, document, positions, targets, jump, expectCurrent };
}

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
