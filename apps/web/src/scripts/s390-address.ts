// Bits are numbered from the least significant end, as in Linux shift expressions.
export function splitAddress(input: string) {
  const hex = input.trim().replace(/^0x/i, '');
  if (!/^[0-9a-f](?:_?[0-9a-f]){0,15}$/i.test(hex)) return null;
  const address = BigInt('0x' + hex.replaceAll('_', ''));

  function field(name: string, shift: number, width: number, skipped = false) {
    const value = (address >> BigInt(shift)) & ((1n << BigInt(width)) - 1n);
    return { name, width, skipped, hex: '0x' + value.toString(16) };
  }

  const offset = field('Offset', 0, 12);
  // Compare the shallowest layouts that fit, not the actual page tables of a task.
  const region = address >> 53n ? 1 : address >> 42n ? 2 : 3;
  const s390 = {
    fields: [
      field('Region 1', 53, 11, region > 1),
      field('Region 2', 42, 11, region > 2),
      field('Region 3', 31, 11),
      field('Segment', 20, 11),
      field('Page', 12, 8),
      offset,
    ],
    note: `Starting at region ${region} takes ${6 - region} table lookups.` +
      (address >= 0xffff_ffff_ffff_f000n ? ' Linux excludes this last page from user space.' : ''),
  };

  const canonical = (bits: number) => BigInt.asIntN(bits, address) === BigInt.asIntN(64, address);
  const bits = canonical(48) ? 48 : 57;
  const levels = bits === 48 ? 4 : 5;
  const x86 = {
    fields: [
      field('Sign', bits, 64 - bits, true),
      field('PGD', bits - 9, 9),
      // In four-level mode Linux folds the P4D and the PGD uses bits 47–39.
      field('P4D', 39, levels === 5 ? 9 : 0),
      field('PUD', 30, 9),
      field('PMD', 21, 9),
      field('PTE', 12, 9),
      offset,
    ],
    note: canonical(bits)
      ? `${levels} levels suffice. Bits 63–${bits} repeat bit ${bits - 1}.` +
        (address >> 63n ? ' This is in the kernel half of the address space.' : '')
      : 'Noncanonical even with 5 levels. Bits 63–57 must all match bit 56. The fields show the raw bits only.',
  };
  return { s390, x86 };
}
