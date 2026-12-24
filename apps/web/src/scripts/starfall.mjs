import { orbitFrame } from "./liquid-orbit/stardust.mjs";

const { sin, cos, PI, round, floor, min, max, sqrt, hypot, atan2 } = Math;
const tau = PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
function ease(a, b, p) {
  const u = min(1, max(0, (p - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

function random(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const jade = ["#036443", "#0baf65", "#21ed95", "#8dffc9", "#f3fff7"];
const spectra = [
  ["#046880", "#0fabb1", "#18dbe9", "#7df5ff", "#e8feff"],
  ["#747820", "#94b035", "#dff342", "#f0ff79", "#ffffe7"],
  ["#038056", "#0bb474", "#12f391", "#7bffaa", "#e3fff2"],
  ["#107758", "#27af73", "#53f3a3", "#a9ffbf", "#fffeaa"],
];
const darkSpectra = ["#006579", "#79850b", "#00754d", "#168347"];

// A deterministic point cloud made from the highlights of the existing glass.
// Keep all positions relative to the knot so resizing never reseeds a flight.
function sample(image) {
  const n = 186,
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const c = canvas.getContext("2d");
  if (!c) return null;
  c.drawImage(image, 0, 0, n, n);
  const pixels = c.getImageData(0, 0, n, n).data;
  const rand = random(107),
    result = Array.from({ length: 4 }, () => jade.map(() => []));
  for (let i = 0; i < n * n; i++) {
    const a = pixels[4 * i + 3] / 255;
    const energy = (0.32 * pixels[4 * i] + 0.55 * pixels[4 * i + 1] + 0.13 * pixels[4 * i + 2]) / 255;
    if (rand() > a * (0.4 + energy * 1.24)) continue;
    const x = ((i % n) + rand()) / n - 0.5,
      y = (floor(i / n) + rand()) / n - 0.5;
    const arm = (y > 0 ? 1 : 0) + (x < 0 ? 2 : 0);
    const shade = min(4, floor(energy * 4.6 + rand() * 0.65));
    result[arm][shade].push({
      x,
      y,
      phase: rand() * tau,
      ring: sqrt(rand()),
      size: 0.38 + rand() * 0.45 + energy * 0.41,
      delay: 0.11 + 0.13 * (x - y + 0.7) + 0.145 * rand(),
      duration: 0.46 + 0.15 * rand(),
      lane: rand() + rand() + rand() - 1.5,
      speed: 0.75 + rand() * 0.6,
    });
  }
  return result;
}

function halo(c, x, y, r, color, strength) {
  if (r <= 0 || strength <= 0) return;
  const glow = c.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, color);
  glow.addColorStop(1, color + "00");
  c.fillStyle = glow;
  c.globalAlpha = strength;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function draw(c, points, p, core, knot, planets, light) {
  const size = knot.size;
  const d = min(3.65, max(1.48, size / 160));
  const alive = ease(0.04, 0.23, p) * (1 - ease(0.77, 0.975, p));
  if (!alive) return;
  const cyan = ease(0.27, 0.65, p);
  const shade = light ? ease(0.67, 0.82, p) : 0;
  for (let i = 0; i < points.length; i++) {
    const { x, y, r } = planets[i];
    const a = atan2(y - core.y, x - core.x);
    const dist = hypot(x - core.x, y - core.y);
    const start = max(1.26 * core.r, size * 0.17);
    halo(c, x, y, r * 2.45, spectra[i][2], 0.19 * sin(PI * ease(0.31, 0.89, p)));
    for (let level = 0; level < jade.length; level++) {
      const tint = spectra[i][level];
      const color = [1, 3, 5].map((k) => {
        const ch = (hex) => parseInt(hex.slice(k, k + 2), 16);
        return round(mix(mix(ch(jade[level]), ch(tint), cyan), ch(darkSpectra[i]), shade));
      });
      c.fillStyle = "rgb(" + color.join(",") + ")";
      c.globalAlpha = alive * (0.55 + 0.106 * level);
      for (const grain of points[i][level]) {
        const t = min(1, max(0, (p - grain.delay) / grain.duration));
        const unbind = ease(0, 0.39, t);
        const travel = ease(0.18, 1, t);
        const orbit = a - (1 - travel) * 2.12 + grain.lane * 0.27 * sin(t * PI);
        const radius = mix(start, dist, travel) + grain.lane * size * 0.044 * sin(t * PI);
        const spin = grain.phase + grain.speed * t * 6;
        const altitude = grain.ring * r * ease(0.63, 1, t);
        const breadth = 1 - unbind + 0.08 * sin(t * PI);
        const px =
          mix(knot.x, core.x + cos(orbit) * radius, unbind) + size * grain.x * breadth + cos(spin) * altitude;
        const py =
          mix(knot.y, core.y + sin(orbit) * radius, unbind) + size * grain.y * breadth + sin(spin) * altitude;
        const side = d * grain.size * (1 - 0.46 * unbind) * (1 - ease(0.78, 1, t));
        if (side > 0.16) c.fillRect(px - side * 0.5, py - side * 0.5, side, side);
      }
    }
  }
  // Occlude grains crossing behind the forming horizon.
  const cover = ease(0.35, 0.49, p) * (1 - ease(0.62, 0.74, p));
  if (cover > 0 && core.r > 1) {
    c.globalAlpha = cover;
    c.globalCompositeOperation = "destination-out";
    c.beginPath();
    c.arc(core.x, core.y, core.r * 0.955, 0, tau);
    c.fill();
  }
}

const one = (selector) => document.querySelector(selector);
const canvas = one("#starfall");
const image = one(".glass-knot img");
const sky = one(".orbital-screen");
const stage = one("#stage");
const links = [...stage.querySelectorAll(".planet-link")];
const daylight = matchMedia("(prefers-color-scheme: light)");
const fades = [
  [one("#caustic-title"), 0.035, 0.32, true],
  [one(".caustic-head"), 0.018, 0.24, true],
  [one(".caustic-scroll"), 0.008, 0.14, true],
  [one("[data-caustic-motion]"), 0.008, 0.14, true],
  [one(".glass-knot"), 0.1, 0.33, true],
  [sky, 0.2, 0.57],
  [one(".chamber"), 0.24, 0.51],
  [one("#paths"), 0.64, 0.91],
  [one("[data-orbital-life]"), 0.52, 0.82, false, 0.78],
  [one(".orbital-up"), 0.88, 0.99],
  [one(".site-footer--home"), 0.78, 0.985],
  ...links.map((link) => [link, 0.325, 0.74]),
  ...links.map((link) => [link.querySelector("strong"), 0.78, 0.985]),
];
let cloud;

export function startStarfall() {
  if (!stage.hasAttribute("data-stardust") || !image.naturalWidth) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // A blocked canvas read or failed image must never block navigation.
  try {
    cloud ??= sample(image);
  } catch {
    return null;
  }
  if (!cloud) return null;
  document.documentElement.setAttribute("data-starfall", "");
  let w, h, knot, core, sizes;
  function measure() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const ratio = min(1.65, devicePixelRatio || 1);
    canvas.width = round(w * ratio);
    canvas.height = round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const art = image.getBoundingClientRect(),
      box = stage.getBoundingClientRect();
    knot = { x: art.left + art.width / 2, y: art.top + art.height / 2, size: art.width };
    core = { x: box.left + box.width / 2, y: box.top + box.height / 2, r: min(box.width * 0.117, 66.3) };
    sizes = links.map((link) => {
      const orb = link.querySelector(".sphere");
      return { r: orb.offsetWidth / 2, dy: orb.offsetTop + orb.offsetHeight / 2 - link.offsetHeight / 2 };
    });
  }
  measure();
  return {
    measure,
    paint(p) {
      for (const [el, a, b, reverse, strength = 1] of fades) {
        el.style.opacity = String(strength * (reverse ? 1 - ease(a, b, p) : ease(a, b, p)));
      }
      // The first frame may precede Orbital's intersection observer.
      if (orbitFrame) core.r = orbitFrame.radius;
      const planets = sizes.map(({ r, dy }, i) => {
        const { x, y } = orbitFrame?.centers[i] ?? { x: 0, y: 0 };
        return { x: core.x + x, y: core.y + y + dy, r };
      });
      if (daylight.matches) {
        const radius = core.r * 0.72 + ease(0.575, 0.965, p) * hypot(w, h) * 0.62;
        const edge = max(20, core.r * 0.75);
        sky.style.maskImage = `radial-gradient(circle at ${core.x}px ${core.y}px, black ${radius - edge * 0.6}px, transparent ${radius + edge}px)`;
      } else sky.style.maskImage = "";
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      draw(ctx, cloud, p, core, knot, planets, daylight.matches);
      ctx.restore();
    },
    finish() {
      for (const [el] of fades) el.style.opacity = "";
      sky.style.maskImage = "";
      document.documentElement.removeAttribute("data-starfall");
      canvas.width = canvas.height = 1;
    },
  };
}
