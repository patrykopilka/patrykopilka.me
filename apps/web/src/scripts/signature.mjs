import { headingInk } from "./signature-ink.mjs";

const { PI, sin, cos, min, max, floor, round } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = x => max(0, min(1, x));
function ease(a, b, p) {
  const t = clamp((p - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function glow(c, x, y, rx, ry, color, strength) {
  if (strength <= 0 || !rx || !ry) return;
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(.12, color + "bb");
  g.addColorStop(.43, color + "43");
  g.addColorStop(1, color + "00");
  c.globalAlpha = strength;
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

// Pick bright pixels from the globe, including Saturn's rings. Each particle
// takes a curved path to one of the actual strokes of the incoming title.
function particles(globe, planet, { ink, center, wide }, unit) {
  const sample = document.createElement("canvas");
  const n = sample.width = sample.height = globe.naturalWidth;
  const c = sample.getContext("2d");
  c.drawImage(globe, 0, 0);
  const data = c.getImageData(0, 0, n, n).data;
  const sphere = [];
  for (let i = 0; i < data.length; i += 8) {
    if (data[i + 3] > 120 && data[i + 1] > 42) sphere.push(i / 4);
  }
  let seed = 413;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = min(5400, 1600 + ink.length * .043);
  return Array.from({ length: max(1850, count) }, (_, i) => {
    const [x, y] = ink[floor(random() * ink.length)];
    const pixel = sphere[floor(random() * sphere.length)] ?? floor(n * n / 2 + n / 2);
    const delay = .017 + random() * .21 + .094 * (.5 + (x - center.x) / max(1, wide));
    const flight = .31 + random() * .17;
    const lane = (i % 4 - 1.5) / 1.5, turn = random() * PI * 2, energy = random();
    return {
      x: x - center.x, y: y - center.y, delay, flight, lane, energy,
      sx: planet.x + ((pixel % n) / n - .5) * planet.size,
      sy: planet.y + (floor(pixel / n) / n - .5) * planet.size,
      dx: cos(turn) * unit * .022, dy: sin(turn) * unit * .024 + lane * unit * .103,
      radius: unit * (.1 + lane * .064 + energy * .038),
    };
  });
}

function createFlight(canvas, planet, scene, globe, title, page) {
  const w = document.documentElement.clientWidth, h = innerHeight;
  const ratio = min(devicePixelRatio || 1, 1.75, 3000 / max(w, h));
  canvas.width = round(w * ratio);
  canvas.height = round(h * ratio);
  const c = canvas.getContext("2d");
  c.scale(ratio, ratio);
  const unit = min(w, h);
  const { center, wide, tall } = title;
  const factor = min(2.1, max(1, w * .72 / max(wide, 10)), h * .4 / max(tall, 10));
  const grains = particles(globe, planet, title, unit);
  const colors = ["#f5fffe", planet.color, "#68ffee", "#a5ffc3", "#dcffd7"];
  const bounds = page.getBoundingClientRect();
  page.style.transformOrigin = (center.x - bounds.x) + "px " + (center.y - bounds.y) + "px";

  return p => {
    const land = ease(.615, .94, p), shine = 1 - ease(.745, .95, p);
    const cx = mix(w * .5, center.x, land), cy = mix(h * .475, center.y, land);
    const size = mix(factor, 1, land);
    // Move the printed title and the glowing strokes together during the dissolve.
    if (p >= .7) {
      page.style.transform = `translate(${cx - center.x}px, ${cy - center.y}px) scale(${size})`;
    }
    c.clearRect(0, 0, w, h);
    c.save();
    c.fillStyle = "#020608";
    c.globalAlpha = 1 - ease(.70, .969, p);
    c.fillRect(0, 0, w, h);
    if (p < .57) {
      c.globalAlpha = 1 - ease(.01, .57, p);
      c.drawImage(scene, 0, 0, w, h);
      const d = planet.size * (1 + .07 * sin(p * 9));
      c.globalAlpha = 1 - ease(.07, .435, p);
      c.drawImage(globe, planet.x - d / 2, planet.y - d / 2, d, d);
    }
    glow(c, cx, cy, min(w, wide * size * .83), unit * .33, planet.color, .105 * ease(.13, .58, p) * shine);

    for (let j = 0; j < grains.length && shine > 0; j++) {
      const g = grains[j];
      const q = clamp((p - g.delay) / g.flight);
      if (!q) continue;
      const t = q * q * (3 - 2 * q), bend = sin(t * PI);
      const X = cx + g.x * size, Y = cy + g.y * size;
      const twist = (g.lane * .85 + .2 * t) * PI + q * 3.9;
      const rx = cos(twist) * g.radius, ry = sin(twist) * g.radius;
      const dx = rx + g.dx, dy = ry + g.dy;
      const x = mix(g.sx, X, t) + dx * bend, y = mix(g.sy, Y, t) + dy * bend;
      const length = (1.05 + g.energy * 1.32) * min(1.15, .7 + w / 3100);
      c.fillStyle = colors[j % 5];
      c.globalAlpha = (.47 + .52 * g.energy) * shine * ease(0, .1, q);
      if (q < 1 && j % 7 === 1) {
        const lift = .046 * bend, arc = PI * cos(t * PI);
        const ax = (X - g.sx + dx * arc - ry * 2.3 * bend) * lift;
        const ay = (Y - g.sy + dy * arc + rx * 2.3 * bend) * lift;
        c.lineWidth = .84;
        c.strokeStyle = colors[j % 5] + "99";
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - ax, y - ay);
        c.stroke();
      }
      c.fillRect(x, y, length, length);
    }
    if (p > .43 && shine > 0) {
      c.globalAlpha = .72 * ease(.43, .73, p) * shine;
      c.save();
      c.translate(cx, cy);
      c.scale(size, size);
      c.drawImage(title.plane, title.x - center.x, title.y - center.y, title.width, title.height);
      c.restore();
      const sweep = ease(.485, .775, p);
      const x = cx + wide * size * (sweep - .5), amp = sin(sweep * PI);
      glow(c, x, cy, unit * .2, unit * .022, planet.color, amp * .65);
      glow(c, x, cy, unit * .025, unit * .025, "#eaffff", amp);
    }
    c.restore();
  };
}

async function arrive(canvas) {
  const { trip, controller, timeout } = canvas.departure;
  const scene = new Image(), globe = new Image();
  scene.src = trip.scene;
  globe.src = trip.globe;
  await Promise.all([scene.decode(), globe.decode(), document.fonts.ready]);
  if (controller.signal.aborted) return;
  const title = headingInk(document.querySelector("h1"));
  if (!title || document.hidden || scrollY) return controller.abort();

  const page = document.querySelector(".site-shell, main");
  // Also remove the cover if rendering stalls after the first frame.
  const deadline = setTimeout(() => controller.abort(), 2400);
  let frame;
  controller.signal.addEventListener("abort", () => {
    clearTimeout(deadline);
    cancelAnimationFrame(frame);
    document.documentElement.removeAttribute("data-signature");
    page.style.removeProperty("transform");
    page.style.removeProperty("transform-origin");
  });
  document.documentElement.setAttribute("data-signature", "");
  const paint = createFlight(canvas, trip, scene, globe, title, page);
  paint(0);
  canvas.style.background = "transparent";
  clearTimeout(timeout);
  const start = performance.now();
  function step(now) {
    const p = (now - start) / 1990;
    if (p >= 1) return controller.abort();
    paint(max(0, p));
    frame = requestAnimationFrame(step);
  }
  frame = requestAnimationFrame(step);
}
const canvas = document.getElementById("signature");
if (canvas?.departure) arrive(canvas).catch(() => canvas.departure.controller.abort());
