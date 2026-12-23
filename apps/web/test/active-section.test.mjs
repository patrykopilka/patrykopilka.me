import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/scripts/ledger-blog.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});

function outline(initialY = 0) {
  const window = { scrollY: initialY, innerHeight: 1440, addEventListener(name, handler) { this[name] = handler; } };
  const positions = { first: 200, 'byte-lab': 400, 'byte-lab-title': 490, second: 1200, café: 1370 };
  const links = ['first', 'byte-lab', 'second', 'café'].map(id => {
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
  const document = {
    documentElement: { scrollHeight: 3600 },
    getElementById: id => ({
      getBoundingClientRect: () => ({ top: positions[id] - window.scrollY }),
      matches: selector => selector === ':target' && window.fragment === id,
    }),
    querySelector: () => null,
    querySelectorAll: selector => selector.startsWith('.contents nav a') ? links : [],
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
  return { window, document, positions, jump, expectCurrent };
}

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
