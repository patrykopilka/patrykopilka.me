export function decodeHex(value: string) {
  const digits = value.trim().replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]{1,8}$/.test(digits)) return null;

  const hex = digits.toUpperCase().padStart(8, '0');
  const bytes = hex.match(/../g)!;
  const reversed = [...bytes].reverse();
  const wrongHex = reversed.join('');
  const decimal = parseInt(hex, 16);
  const wrong = parseInt(wrongHex, 16);
  const comparison = decimal === wrong
    ? 'The bytes read the same in both directions. Try 0x00000001 to expose a byte-order mistake.'
    : `Reading the big-endian bytes as little-endian gives 0x${wrongHex} (${wrong.toLocaleString('en-US')}).`;

  return { hex, bytes, reversed, value: decimal, comparison };
}
