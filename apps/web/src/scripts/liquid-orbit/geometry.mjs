const phases = [-.84, .90, 3.99, 2.29];

export function orbitBounds(width, height, nodes, slot) {
  // Reserve the preview footprint even while closed. Opening it cannot move
  // the hovered link out from under the pointer and repeatedly retrigger it.
  const safeX = slot[0] + Math.max(...nodes.map(([hw]) => hw)) + 6;
  const safeY = slot[1] + Math.max(...nodes.map(([, hh]) => hh)) + 6;
  const rx = Math.max(width * .36, safeX + 4);
  const ry = Math.max(height * .35, safeY + 4);
  // The ellipse only needs rounding out where it would clip a card corner.
  // Pick the smallest superellipse exponent that encloses that corner.
  let power = 2;
  while ((safeX / rx) ** power + (safeY / ry) ** power > 1) power++;
  return { rx, ry, power, nodes };
}

export function orbitClearance(time, { rx, ry, power, nodes }) {
  const centers = nodes.map(([hw, hh], i) => {
    const angle = phases[i] + time * .155;
    const x = Math.cos(angle), y = Math.sin(angle);
    const norm = (Math.abs(x) ** power + Math.abs(y) ** power) ** (1 / power);
    return { x: rx * x / norm, y: ry * y / norm, hw, hh };
  });
  const clearance = Math.min(...centers.map(({ x, y, hw, hh }) =>
    Math.hypot(Math.max(0, Math.abs(x) - hw), Math.max(0, Math.abs(y) - hh))));
  return { centers, clearance };
}
