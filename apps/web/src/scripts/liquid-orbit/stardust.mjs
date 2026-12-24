// Orthographic worlds. Local +z faces the viewer, +y points down.
const { PI, sin, cos, abs, sqrt, floor } = Math;
const TAU = PI * 2;
const worlds = [
  {
    tilt: 0.24,
    pitch: 0.3,
    rate: 0.23,
    zero: -0.2,
    ink: ["#020e1c", "#063a58", "#087399", "#00aec6", "#1be4e4", "#90fff0", "#ebfffa"],
  },
  {
    tilt: -0.38,
    pitch: -0.29,
    rate: 0.19,
    zero: -0.6,
    ink: ["#101407", "#383c0b", "#737921", "#a4c32a", "#ccec50", "#f3ff9b", "#ffffe1"],
  },
  {
    tilt: -0.31,
    pitch: -0.18,
    rate: 0.26,
    zero: -0.12,
    ink: ["#021b19", "#04423d", "#008465", "#11be66", "#5af978", "#bcff83", "#f2ffd8"],
  },
  {
    tilt: 0.12,
    pitch: -0.21,
    rate: 0.28,
    zero: 0.25,
    ink: ["#071a12", "#12473c", "#209278", "#61c794", "#a1fcaa", "#ffda87", "#fffede"],
  },
];

function seed(n) {
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
}
function gradient(c, x, y, r, ...stops) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
  return g;
}
function disc(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function halo(c, r, color, amount) {
  const bound = r * 1.43;
  disc(c, 0, 0, bound, gradient(c, 0, 0, bound, 0, color + amount, 0.68, color + amount, 1, color + "00"));
}

// Simplified land outlines in degrees, used only while building the texture caches.
const land = [
  [
    -17, 16, -6, 35, 11, 37, 33, 31, 43, 12, 52, 11, 42, -3, 37, -19, 28, -33, 17, -35, 10, -15, 12, -4, 7, 5,
    -7, 5,
  ],
  [44, -14, 51, -11, 46, -25, 42, -22],
  [
    -10, 36, -9, 44, -3, 44, -5, 48, 7, 54, 14, 53, 10, 59, 5, 58, 12, 68, 29, 71, 34, 65, 44, 68, 54, 67, 64,
    73, 80, 72, 109, 76, 137, 70, 165, 67, 179, 59, 159, 60, 156, 51, 138, 55, 128, 43, 132, 38, 121, 32, 111,
    22, 105, 21, 108, 10, 100, 14, 103, 3, 96, 13, 93, 22, 87, 22, 79, 7, 71, 20, 63, 25, 54, 26, 57, 18, 44,
    11, 35, 31, 29, 39, 23, 36, 17, 44, 16, 38, 8, 44, 3, 39,
  ],
  [-8, 51, -5, 58, 1, 52],
  [-11, 51, -9, 56, -6, 53],
  [130, 31, 145, 45, 139, 35],
  [
    -81, 8, -71, 13, -61, 9, -48, 0, -35, -7, -44, -23, -54, -30, -59, -42, -68, -55, -74, -42, -71, -19, -82,
    -5,
  ],
  [
    -168, 69, -138, 71, -123, 68, -105, 73, -76, 70, -80, 55, -61, 54, -54, 47, -75, 38, -81, 25, -86, 30,
    -98, 26, -95, 19, -86, 20, -82, 9, -88, 13, -103, 19, -120, 34, -125, 51, -144, 61, -161, 57, -155, 63,
  ],
  [-55, 60, -69, 78, -22, 84, -17, 70, -37, 65],
  [114, -21, 130, -11, 138, -17, 144, -11, 153, -27, 148, -38, 130, -32, 115, -35],
  [97, 5, 111, -7, 104, -6],
  [109, 1, 118, 7, 119, -3, 112, -4],
  [131, -2, 145, -5, 151, -11, 138, -8],
];
function isLand(lon, lat) {
  const x = (lon * 180) / PI,
    y = (-lat * 180) / PI;
  if (y < -72 + 4 * sin(5 * lon)) return true;
  for (const p of land) {
    let inside = false;
    for (let j = p.length - 2, k = 0; k < p.length; j = k, k += 2) {
      if (
        p[j + 1] > y !== p[k + 1] > y &&
        x < ((p[k] - p[j]) * (y - p[j + 1])) / (p[k + 1] - p[j + 1]) + p[j]
      )
        inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
function strata(i, lon, lat) {
  if (i === 2) return isLand(lon, lat) ? 0.95 : 0.09;
  const x = lon + (i === 3 ? 0.61 : -0.27),
    y = lat - 0.26;
  const eye = sqrt(x * x + 3 * y * y);
  if (i !== 1 && eye < 0.39) return eye < 0.19 ? 0.05 : 0.73 + 0.26 * cos(39 * eye);
  const d = lat + 0.03 * sin(5 * lon + lat * 8) + 0.02 * cos(9 * lon - 4 * lat);
  if (i === 0) return 0.38 + 0.32 * cos(8 * d + 0.9) + 0.18 * cos(19 * d - 0.9);
  if (i === 1) return 0.44 + 0.27 * cos(10 * lat) + 0.2 * cos(24 * lat);
  return 0.49 + 0.35 * sin(14 * d - 1) + 0.15 * cos(32 * d + lon * 2);
}

function project(lon, lat, r) {
  return [r * cos(lat) * sin(lon), r * sin(lat), r * cos(lat) * cos(lon)];
}
// Dense belt populations and sparser high-altitude particles. The cloud
// rotates as a rigid sphere while the detached outer particles rotate faster.
const clouds = [];
const count = 2570;
// Reused for all four planets, sorted by tone to avoid thousands of
// canvas color changes per frame. Each point occupies a triple.
const pointsByTone = Array.from({ length: 7 }, () => new Float32Array(3 * count));
const lengths = new Uint16Array(7);
function cloudCache(i) {
  const rand = seed(4209 + 37 * i),
    layers = [[], []];
  for (let n = 0; n < count; n++) {
    let lon = TAU * (rand() - 0.5),
      lat = Math.asin(rand() * 2 - 1);
    let tone = (i === 2 ? 0.58 : 0.14) + 3.25 * strata(i, lon, lat) + rand() * 1.65;
    // Condense a fraction of the grains into the atmospheric currents.
    if (i !== 2 && n < 420) {
      if (i === 3 && n < 115) {
        lat = 0.26 + 0.122 * sin(lon);
        lon = -0.61 + 0.23 * cos(lon);
      } else if (i === 0) lat = (n % 2 ? -0.67 : 0.13) + 0.04 * sin(3 * lon);
      else if (i === 1) lat = ((n % 4) - 1.5) * 0.34;
      else lat = ((n % 3) - 1) * 0.46 - 0.08 + 0.04 * sin(6 * lon);
      lat += (rand() - 0.5) * 0.09;
      tone = 4 + rand() * 1.8;
    }
    const air = rand() < 0.085;
    const r = air ? 51 + 12 * rand() ** 2 : 48 + 2 * rand();
    const v = project(lon, lat, r);
    layers[+air].push([...v, tone, 0.82 + rand() ** 2 * 2.31]);
  }
  if (i === 1) {
    const rings = [];
    for (let j = 0; j < 680; j++) {
      const a = rand() * TAU,
        r = rand() < 0.69 ? 54 + 11 * rand() : 68 + 7 * rand();
      rings.push([cos(a) * r, 0, sin(a) * r, 3.1 + 2.9 * rand(), 0.65 + rand() * 1.45]);
    }
    layers.push(rings);
  }
  return layers;
}
function drawPlanet(c, i, t, light, lit) {
  const w = worlds[i],
    { ink, pitch, tilt } = w;
  const layers = (clouds[i] ??= cloudCache(i));
  const co = cos(pitch),
    si = sin(pitch);
  c.save();
  c.rotate(tilt);
  lit -= tilt;
  const scale = i === 1 ? 0.83 : 1,
    r = 50 * scale;
  const lx = cos(lit),
    ly = sin(lit);
  halo(c, r, light ? ink[2] : ink[3], "32");
  disc(c, 0, 0, r, gradient(c, 0, 0, r, 0, ink[0], 0.67, ink[0], 0.88, ink[1], 1, ink[2]));
  for (let k = 0; k < layers.length; k++) {
    const a = w.zero + t * w.rate * (1 + 0.31 * k),
      ca = cos(a),
      sa = sin(a);
    const factor = k === 2 ? 1 : scale,
      points = layers[k];
    lengths.fill(0);
    for (let j = 0; j < points.length; j++) {
      const p = points[j],
        d = p[2] * ca - p[0] * sa;
      const z = d * co + p[1] * si;
      if (!k && z < 0) continue;
      const x = (p[0] * ca + p[2] * sa) * factor,
        y = (p[1] * co - d * si) * factor;
      const gap = x * x + y * y - r * r;
      if (k && z < 0 && gap < 0) continue;
      const tone = Math.max(
        1,
        Math.min(
          light && gap > 0 ? 3 : 6,
          floor(p[3] + (x * lx + y * ly) * 0.025 + (abs(z) < 16 ? 1.5 : 0.2)),
        ),
      );
      const size = p[4] * (k === 1 ? 0.62 : 1);
      const bucket = pointsByTone[tone],
        offset = lengths[tone];
      bucket[offset] = x - size * 0.5;
      bucket[offset + 1] = y - size * 0.5;
      bucket[offset + 2] = size;
      lengths[tone] += 3;
    }
    for (let tone = 1; tone < 7; tone++) {
      const bucket = pointsByTone[tone];
      c.fillStyle = ink[tone];
      for (let j = 0; j < lengths[tone]; j += 3) {
        c.fillRect(bucket[j], bucket[j + 1], bucket[j + 2], bucket[j + 2]);
      }
    }
  }
  c.restore();
}

const darkTrails = ["#4adbd0", "#c6ee5b", "#4ee79e", "#81e8a8"];
const lightTrails = ["#006d74", "#738800", "#028148", "#188451"];
const frac = (x) => x - floor(x);

// The four streams follow the same ellipse as the links. Each starts at
// its moving planet and tightens to a circle at the event horizon.
function drawTrails(ctx, centers, { rx, ry }, radius, t, light) {
  const scale = Math.min(1, Math.min(rx, ry) / 175);
  const spread = 17 * scale;
  centers.forEach(({ x, y }, i) => {
    const a = Math.atan2(y / ry, x / rx);
    const color = (light ? lightTrails : darkTrails)[i];
    ctx.fillStyle = color;
    for (let k = 0; k < 350; k++) {
      const u = frac(k * 0.61803 + t * (0.068 + frac(k * 0.1424) * 0.067));
      const phase = (frac(k * 0.421) - 0.5) * 0.24;
      const fade = (1 - u) ** 1.2;
      const angle = a + u * (0.22 + 2.8 * u) + phase * sin(u * PI);
      const px = cos(angle) * ((rx - radius) * fade + radius);
      const py = sin(angle) * ((ry - radius) * fade + radius);
      const size = (0.68 + frac(k * 0.314) * 1.9) * (0.65 + scale * 0.45);
      ctx.globalAlpha = (0.22 + 0.61 * frac(k * 0.33)) * (0.75 + 0.25 * sin(k + t * 1.8));
      ctx.fillRect(px + spread * sin(k * 3), py + spread * cos(k), size, size);
    }
    // Leave a thinner wake along the outer orbit.
    for (let j = 0; j < 110; j++) {
      const u = frac(j * 0.618 + t * 0.15),
        b = a - u * 1.25;
      const drift = (4 + 19 * u) * scale;
      const side = 1 + frac(j * 0.4) * 2;
      ctx.globalAlpha = 0.88 * (1 - u);
      ctx.fillStyle = j % 5 === 0 ? (light ? "#809917" : "#dfff69") : color;
      ctx.fillRect(rx * cos(b) + drift * sin(j * 7.6), ry * sin(b) + drift * cos(j * 2.33), side, side);
    }
  });
}

// Starfall lands on the visible globes, including when their clock is paused.
export let orbitFrame;
export function setupStardust(stage, links, scheme) {
  const paths = stage.querySelector("#paths");
  const trails = paths.getContext("2d");
  const globes = links.map((link) => link.querySelector(".sphere canvas").getContext("2d"));
  if (!trails || globes.some((ctx) => !ctx)) return () => {};
  stage.dataset.stardust = "";
  let lastPaint = -1,
    lastTheme,
    width,
    height,
    ratio;

  return (time, centers, bounds, w, h, radius) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const resized = w !== width || h !== height || ratio !== dpr;
    const light = scheme.matches;
    // Repaint on theme changes and resizes even if the clock is paused.
    if (!resized && lastTheme === light && time - lastPaint < 0.033) return;
    orbitFrame = { centers, radius };
    lastPaint = time;
    lastTheme = light;
    if (resized) {
      width = w;
      height = h;
      ratio = dpr;
      paths.width = Math.round(w * dpr);
      paths.height = Math.round(h * dpr);
      trails.setTransform(dpr, 0, 0, dpr, (w * dpr) / 2, (h * dpr) / 2);
    }
    trails.clearRect(-w / 2, -h / 2, w, h);
    drawTrails(trails, centers, bounds, radius, time, light);
    centers.forEach(({ x, y }, i) => {
      const ctx = globes[i],
        half = ctx.canvas.width / 2;
      // Leave room outside the 50-unit globe for its halo and Saturn's rings.
      ctx.setTransform(half / 96, 0, 0, half / 96, half, half);
      ctx.clearRect(-96, -96, 192, 192);
      drawPlanet(ctx, i, time, light, Math.atan2(-y, -x));
    });
  };
}
