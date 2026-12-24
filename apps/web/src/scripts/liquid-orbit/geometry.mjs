const phases = [-.84, .90, 3.99, 2.29];

export function orbitBounds(width, height, nodes) {
  // Spread the planets a little farther apart on narrow screens.
  const rx = Math.min(width * .42, Math.max(width * .36, 150));
  return { rx, ry: height * .35, nodes };
}

export function orbitClearance(time, { rx, ry, nodes }) {
  const centers = nodes.map(([hw, hh], i) => {
    const angle = phases[i] + time * .155;
    return { x: rx * Math.cos(angle), y: ry * Math.sin(angle), hw, hh };
  });
  const clearance = Math.min(...centers.map(({ x, y, hw, hh }) =>
    Math.hypot(Math.max(0, Math.abs(x) - hw), Math.max(0, Math.abs(y) - hh))));
  return { centers, clearance };
}
