export const duration = 2120;
export const handoff = 0.39;
export const hold = 0.61;

const { PI, cos, sin, max, min, hypot, log, exp } = Math;
const TAU = 2 * PI;
const mix = (a, b, t) => a + (b - a) * t;
const sat = (x) => max(0, min(1, x));
const ease = (a, b, x) => {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
let seed = 837109;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const dust = Array.from({ length: 1350 }, () => [rand(), rand(), rand(), rand(), rand()]);
function stops(g, values) {
  for (const [x, c] of values) g.addColorStop(x, c);
  return g;
}
const gradient = (c, x, y, X, Y, list) => stops(c.createLinearGradient(x, y, X, Y), list);
function bloom(c, x, y, w, h, color, a) {
  if (w < 0.2 || h < 0.2 || a < 0.001) return;
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  c.globalAlpha *= sat(a);
  c.fillStyle = stops(c.createRadialGradient(0, 0, 0, 0, 0, 1), [
    [0, color],
    [0.1, color + "db"],
    [0.28, color + "67"],
    [0.58, color + "19"],
    [1, color + "00"],
  ]);
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function circle(c, x, y, r) {
  c.moveTo(x + r, y);
  c.arc(x, y, r, 0, TAU);
}
function halo(c, x, y, r, line, col, amount) {
  if (r <= 0 || amount <= 0) return;
  const width = min(0.8, line / r);
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.globalAlpha *= sat(amount);
  c.fillStyle = stops(c.createRadialGradient(0, 0, 1 - width, 0, 0, 1 + width), [
    [0, col + "00"],
    [0.37, col + "31"],
    [0.48, col + "96"],
    [0.5, "#ffffff"],
    [0.52, col + "bb"],
    [0.67, col + "37"],
    [1, col + "00"],
  ]);
  c.fillRect(-2, -2, 4, 4);
  c.restore();
}
function segment(c, x, y, X, Y) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(X, Y);
  c.stroke();
}
// The projected tunnel curves around a moving vanishing point. A lattice of
// ribs passes the camera in depth order, with the nearer rings moving fastest.
export function createTunnel(canvas, core, screen) {
  const w = document.documentElement.clientWidth,
    h = innerHeight;
  const dpr = min(devicePixelRatio || 1, 1.65, 2560 / max(w, h));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const c = canvas.getContext("2d");
  if (!c) return null;
  c.scale(dpr, dpr);
  // Once the tunnel fills the screen it no longer depends on the old
  // document's geometry. Both pages project the same seeded dust field.
  core ??= { x: w / 2, y: h / 2, r: 0 };
  if (screen) {
    const b = screen.getBoundingClientRect();
    screen.style.transformOrigin = core.x - b.x + "px " + (core.y - b.y) + "px";
  }
  return function paint(p) {
    c.clearRect(0, 0, w, h);
    const u = min(w, h),
      far = hypot(w, h),
      inward = ease(0.035, 0.38, p),
      exit = ease(0.65, 0.975, p);
    const energy = ease(0, 0.14, p) * (1 - ease(0.87, 0.986, p));
    const flight = ease(0.11, 0.48, p) * (1 - ease(0.56, 0.92, p));
    const x = mix(core.x, w * 0.5, inward) + u * 0.084 * flight * sin(10 * p - 3.25);
    const y = mix(core.y, h * 0.5, inward) - u * 0.083 * flight * cos(10 * p - 3.25);
    const reach = hypot(max(x, w - x), max(y, h - y));
    const outer = core.r * (1 + 0.4 * inward) + far * 0.82 * inward ** 2;
    const aperture = (0.029 * u + reach * exit ** 1.7) * ease(0.61, 0.7, p);
    if (screen) {
      screen.style.transform = "scale(" + (1 + 0.82 * inward) + ") rotate(" + -7 * inward + "deg)";
      screen.style.opacity = 1 - ease(0.1, 0.375, p);
    } else if (p < 0.7) {
      // Fade the destination up behind the expanding opening.
      c.save();
      c.fillStyle = "#020805";
      c.globalAlpha = 1 - ease(0.63, 0.7, p);
      c.fillRect(0, 0, w, h);
      c.restore();
    }
    if (energy <= 0) return;
    c.save();
    c.beginPath();
    circle(c, x, y, outer);
    if (aperture > 0) circle(c, x, y, aperture);
    c.clip("evenodd");
    c.globalAlpha = energy;
    c.fillStyle = stops(c.createRadialGradient(x, y, 0, x, y, far * 0.62), [
      [0, "#5affbc"],
      [0.047, "#08764c"],
      [0.15, "#07432f"],
      [0.36, "#04231c"],
      [0.7, "#01100d"],
      [1, "#000604"],
    ]);
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = "lighter";
    const spin = 6.2 * p + 3.7 * p * p;
    // Every cross section is projected into the same ellipse. Measured
    // relative to its radius, the bend stays small enough to keep it open.
    function section(r) {
      const a = spin + 1.1 * log(r / u);
      const m = 0.38 * flight * r;
      return [x + cos(a) * m, y + sin(a) * m, 0.12 * flight * sin(a - 0.5)];
    }
    function point(q, r, t) {
      const [X, Y, k] = q;
      return [X + r * (cos(t) + k * sin(t)), Y + 0.93 * r * sin(t)];
    }
    const radius = u * 0.033;
    const off = p * 3 + p * p * 31;
    const beam = (spin - 1.4) * 0.85;
    bloom(
      c,
      x + cos(beam) * u * 0.42,
      y + sin(beam) * u * 0.42,
      u * 0.67,
      u * 0.65,
      "#00c379",
      energy * 0.69,
    );
    bloom(
      c,
      x - cos(beam) * u * 0.33,
      y - sin(beam) * u * 0.33,
      u * 0.54,
      u * 0.57,
      "#87c72c",
      energy * 0.44,
    );
    const wash = gradient(
      c,
      x + cos(beam) * u * 0.38,
      y + sin(beam) * u * 0.38,
      x - cos(beam) * u * 0.42,
      y - sin(beam) * u * 0.42,
      [
        [0, "#29f0b9"],
        [0.25, "#4cfeb0"],
        [0.62, "#76ff90"],
        [0.87, "#9bfa57"],
        [1, "#ecfe92"],
      ],
    );
    c.strokeStyle = wash;
    const sides = 76;
    const length = log((far * 1.7) / radius);
    const spine = Array.from({ length: 45 }, (_, i) => {
      const r = radius * exp((length * i) / 44);
      return [section(r), r, spin * 0.18 + 1.38 * (i / 44) ** 1.2];
    });
    // Fine threads spiral down the length of the tube.
    for (let i = 0; i < sides; i++) {
      const t = (i * TAU) / sides;
      c.beginPath();
      for (const [q, r, a] of spine) {
        const [X, Y] = point(q, r, t + a);
        c.lineTo(X, Y);
      }
      c.globalAlpha = energy * (i % 4 === 0 ? 0.3 : 0.108);
      c.lineWidth = i % 4 === 0 ? 1 : 0.65;
      c.stroke();
    }
    for (let i = 0; i < 46; i++) {
      const z = (i + 46 - (off % 46)) % 46;
      const r = (radius * 46) / (z + 0.38);
      if (r > min(far, outer) * 2.1 || r < aperture * 0.6) continue;
      const q = section(r),
        a = energy * ease(46, 34, z);
      c.save();
      c.translate(q[0], q[1]);
      c.transform(1, 0, q[2], 0.93, 0, 0);
      c.beginPath();
      circle(c, 0, 0, r);
      c.globalAlpha = a * (i % 4 ? 0.25 : 0.59);
      c.lineWidth = i % 4 ? 0.72 : 1.3;
      c.stroke();
      const t = spin + i * 2.37;
      c.beginPath();
      c.arc(0, 0, r, t, t + 0.3 + (i % 3) * 0.17);
      c.globalAlpha = a * 0.39;
      c.lineWidth = max(1, r * 0.011);
      c.stroke();
      c.restore();
    }
    // Short depth samples along the same projection give each escaping
    // mote a correctly curved streak that grows as it passes the lens.
    c.lineCap = "round";
    const palette = ["#37ffad", "#42e884", "#d6ff70", "#49ffc8", "#d2ffdf", "#61e152"];
    for (let i = 0; i < 1350; i++) {
      const [a, b, d, m, v] = dust[i],
        t = TAU * a + spin * 0.19;
      const z = (b + 4 - (p * p * 1.83 + p * 0.3) * (0.65 + 0.7 * d)) % 1;
      const r = radius * exp(length * (1 - z));
      if (r > min(far, outer) * 2 || r < aperture * 0.6) continue;
      const head = section(r),
        tail = r * (1 - (0.02 + 0.28 * flight) * m * m);
      const A = t + 1.38 * (1 - z) ** 1.2;
      const [X, Y] = point(head, r, A);
      const [U, V] = point(section(tail), tail, A - 0.064 * m * m * flight);
      c.strokeStyle = palette[i % 6];
      c.lineWidth = 0.42 + v ** 5 * 1.5;
      c.globalAlpha = energy * (0.1 + 0.64 * m) * ease(1, 0.85, z) * ease(0, 0.21, z);
      segment(c, X, Y, U, V);
    }
    c.restore();
    c.save();
    c.globalCompositeOperation = "lighter";
    if (outer < reach + 18 + u * 0.07) halo(c, x, y, outer, 18 + u * 0.07, "#51ffb8", energy);
    const edge = max(aperture, radius);
    halo(c, x, y, edge, 8 + u * 0.09, "#79ffaf", energy * 0.93);
    const flare = energy * (0.23 + ease(0.32, 0.69, p) * (1 - ease(0.69, 0.81, p)));
    bloom(c, x, y, u * 0.24, u * 0.24, "#c8ffde", flare);
    bloom(c, x, y, w * 0.62, u * 0.012, "#e2ffec", flare * 0.83);
    bloom(c, x, y, u * 0.085, u * 0.089, "#ffffff", flare);
    c.restore();
  };
}
