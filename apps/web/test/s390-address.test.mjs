import test from 'node:test';
import assert from 'node:assert/strict';
import { splitAddress } from '../src/scripts/s390-address.ts';

const values = row => row.fields.filter(field => field.width).map(field => field.hex);

test('the example splits into three s390x and four x86-64 indices with the same offset', () => {
  const {s390, x86} = splitAddress('0x0000000080123456');
  assert.deepEqual(values(s390), ['0x0', '0x0', '0x1', '0x1', '0x23', '0x456']);
  assert.deepEqual(values(x86), ['0x0', '0x0', '0x2', '0x0', '0x123', '0x456']);
  assert.deepEqual(s390.fields.filter(f => f.skipped).map(f => f.name), ['Region 1', 'Region 2']);
  assert.deepEqual(x86.fields.filter(f => f.width).map(f => f.name), ['Sign', 'PGD', 'PUD', 'PMD', 'PTE', 'Offset']);
});

test('s390x starts at the next region exactly at each table limit', () => {
  for (const [region, bits] of [[3, 42], [2, 53], [1, 64]]) {
    const limit = 1n << BigInt(bits);
    const {s390} = splitAddress((limit - 1n).toString(16));
    assert.match(s390.note, new RegExp(`${6 - region} table lookups`));
    assert.equal(s390.fields.filter(f => f.skipped).length, region - 1);
    if (region !== 1) {
      assert.equal(splitAddress(limit.toString(16)).s390.fields.filter(f => f.skipped).length, region - 2);
    }
  }
  assert.match(splitAddress('0xfffffffffffff000').s390.note, /excludes this last page/);
  assert.doesNotMatch(splitAddress('0xffffffffffffefff').s390.note, /excludes this last page/);
});

test('x86-64 requires sign extension from bit 47 or bit 56 depending on paging mode', () => {
  const note = hex => splitAddress(hex).x86.note;
  for (const hex of ['00007fffffffffff', 'ffff800000000000']) assert.match(note(hex), /4 levels/);
  for (const hex of ['0000800000000000', 'ffff7fffffffffff', '00ffffffffffffff', 'ff00000000000000']) {
    assert.match(note(hex), /5 levels suffice/);
  }
  for (const hex of ['0100000000000000', 'feffffffffffffff']) assert.match(note(hex), /Noncanonical/);
  assert.match(note('0xfffffffffffff000'), /kernel half/);
});

test('no address bits are lost in either layout or paging mode', () => {
  for (const hex of ['0', '  0XABC  ', '0x00FF_0000_0123_4567', '0x8123456789abcdef', 'FFFFFFFFFFFFFFFF']) {
    const {s390, x86} = splitAddress(hex);
    for (const row of [s390, x86]) {
      const fields = row.fields.filter(f => f.width);
      assert.equal(fields.reduce((bits, f) => bits + f.width, 0), 64);
      const value = fields.reduce((n, f) => (n << BigInt(f.width)) | BigInt(f.hex), 0n);
      assert.equal(value, BigInt('0x' + hex.trim().replace(/^0x/i, '').replaceAll('_', '')));
    }
  }
});

test('invalid input clears the decode instead of rounding or truncating it', () => {
  for (const value of ['', '0x', '-1', 'GG', '10000000000000000', '1 2', '1__a', '_a', 'a_', '1.2', '<script>']) {
    assert.equal(splitAddress(value), null);
  }
});
