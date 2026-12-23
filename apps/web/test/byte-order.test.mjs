import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source = readFileSync(new URL('../src/scripts/byte-order.ts', import.meta.url), 'utf8');
const context = { exports: {} };
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, context);
const { decodeHex } = context.exports;
test('byte lab accepts the complete unsigned 32-bit range', () => {
  for (const [input, hex, value] of [['0', '00000000', 0], ['12345678', '12345678', 305419896], ['0xFFFFFFFF', 'FFFFFFFF', 4294967295], ['  aBcD ', '0000ABCD', 43981]]) {
    const result = decodeHex(input);
    assert.equal(result.hex, hex); assert.equal(result.value, value);
    assert.equal(result.bytes.join(''), hex);
    assert.equal(result.bytes.slice().reverse().join(''), hex.match(/../g).reverse().join(''));
  }
});
test('byte lab rejects malformed and out-of-range values', () => {
  for (const value of ['', '0x', '-1', 'GG', '100000000', '12 34', '1.2', '<script>']) assert.equal(decodeHex(value), null);
});

test('the static and interactive lab compare actual bytes with a wrong decode', () => {
  for (const [input, little, wrong] of [
    ['12345678', '78 56 34 12', '0x78563412 (2,018,915,346)'],
    ['1', '01 00 00 00', '0x01000000 (16,777,216)'],
    ['0x80', '80 00 00 00', '0x80000000 (2,147,483,648)'],
  ]) {
    const result = decodeHex(input);
    assert.equal(result.reversed.join(' '), little);
    assert.ok(result.comparison.includes(wrong), result.comparison);
  }
  assert.match(decodeHex('ABCDCDAB').comparison, /same in both directions/);
});

test('a plain “Byte lab” heading leaves code copying available', async () => {
  const heading = { id: 'byte-lab', tagName: 'H2', querySelector: () => null, querySelectorAll: () => [] };
  const pre = { querySelector: selector => selector === 'code' ? { textContent: 'Hello' } : null, before() {} };
  const button = { setAttribute() {}, addEventListener(name, handler) { this[name] = handler; } };
  const document = {
    documentElement: { dataset: {} },
    fonts: { ready: Promise.resolve() },
    querySelector: selector => selector === '#byte-lab' ? heading : null,
    querySelectorAll: selector => selector === '.article-body pre' ? [pre] : [],
    createElement: tag => tag === 'button' ? button : { append() {} },
  };
  let copied;
  const script = readFileSync(new URL('../src/scripts/ledger-blog.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(script, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  vm.runInNewContext(outputText, {
    exports: {}, require: () => context.exports, document, window: { addEventListener() {} },
    navigator: { clipboard: { writeText(text) { copied = text; } } },
  });
  assert.equal(button.className, 'copy-code');
  await button.click();
  assert.equal(copied, 'Hello');
});
