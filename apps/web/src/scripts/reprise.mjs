import { colors, createFlight, ease, flightDuration, glow } from "./planet-flight.mjs";
import { sampleInk } from "./signature-ink.mjs";

const { PI, sin, cos } = Math;

// One expanding ring, a scatter of dust and the flare on the upper limb.
function landing(c, { x, y, size, color }, p, light) {
  const t = ease(.808, 1, p);
  if (!t || t >= 1) return;
  const f = sin(t * PI) ** 1.5, r = size / 3.84;
  c.save();
  c.translate(x, y);
  c.strokeStyle = light ? "#006445" : color;
  c.globalAlpha = .48 * f;
  c.lineWidth = 1.2;
  c.beginPath();
  c.arc(0, 0, r * (.74 + t * 1.22), 0, PI * 2);
  c.stroke();
  let seed = 67899;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const a = random() * PI * 2, radius = r * (.78 + t * (.42 + random() * 1.03));
    c.globalAlpha = f * random();
    c.fillStyle = i % 2 ? color : light ? "#005634" : "#f8fffc";
    c.fillRect(cos(a) * radius, sin(a) * radius, 1.2, 1.2);
  }
  c.translate(r * .62, -r * .77);
  glow(c, 0, 0, r, r, color, .27 * f * .78);
  glow(c, 0, 0, r * 1.85, r * .07, color, .8 * f * .78);
  glow(c, 0, 0, r * .05, r * .75, "#fffcee", .8 * f * .78);
  glow(c, 0, 0, r * .2, r * .2, "#ffffff", f * .78);
  c.restore();
}

async function arrive(canvas) {
  const { trip, controller, timeout } = canvas.returning;
  const { signal } = controller;
  const root = document.documentElement;
  const stage = document.getElementById("stage");
  const link = [...stage.querySelectorAll(".planet-link")].find(a =>
    trip.from ? a.dataset.planet === "neptune" && a.href === trip.from : a.pathname === trip.path);
  if (!link || (window.visualViewport?.scale ?? 1) !== 1) return controller.abort();

  // History can restore a partial scroll after the document has loaded.
  // Keep the moving target on screen until the first user gesture.
  const orbital = document.getElementById("orbital");
  function position() {
    if (Math.abs(orbital.getBoundingClientRect().top) > 1) orbital.scrollIntoView({ behavior: "instant" });
  }
  position();
  window.addEventListener("scroll", position, { signal, passive: true });
  const image = new Image();
  image.src = trip.plane;
  await image.decode();
  if (signal.aborted) return;
  const plane = document.createElement("canvas");
  plane.width = image.naturalWidth;
  plane.height = image.naturalHeight;
  plane.getContext("2d").drawImage(image, 0, 0);
  const title = sampleInk({ ...trip, plane });
  if (!title) return controller.abort();

  // Wait for the first real Stardust frame, including after a cache restore.
  while (!stage.dataset.coreRendered && !signal.aborted) await new Promise(requestAnimationFrame);
  if (signal.aborted || document.hidden || !stage.hasAttribute("data-stardust") || stage.dataset.motion !== "running") {
    return controller.abort();
  }
  const globe = link.querySelector(".sphere canvas");
  const planet = { size: globe.getBoundingClientRect().width, color: colors[link.dataset.planet] };
  const light = matchMedia("(prefers-color-scheme: light)");
  const paint = createFlight(canvas, planet, globe, title);
  const context = canvas.getContext("2d");
  const width = innerWidth, height = innerHeight;
  let frame;
  const deadline = setTimeout(() => controller.abort(), 2400);
  signal.addEventListener("abort", () => {
    clearTimeout(deadline);
    cancelAnimationFrame(frame);
    delete link.dataset.receiving;
    delete root.dataset.reprise;
    for (const key of ["origin", "zoom", "labels", "chosen"]) root.style.removeProperty("--reprise-" + key);
  });
  window.addEventListener("resize", () => {
    if (width !== innerWidth || height !== innerHeight) controller.abort();
  }, { signal });
  window.addEventListener("focusin", () => controller.abort(), { signal });
  clearTimeout(timeout);
  link.dataset.receiving = "";
  root.dataset.reprise = link.dataset.planet;
  root.style.setProperty("--reprise-origin", title.center.x + "px " + title.center.y + "px");
  canvas.style.background = "transparent";
  const start = performance.now();
  function step(now) {
    const p = Math.max(0, (now - start) / flightDuration);
    if (p >= 1) {
      controller.abort();
      link.focus({ preventScroll: true });
      return;
    }
    const box = globe.getBoundingClientRect();
    planet.x = box.x + box.width / 2;
    planet.y = box.y + box.height / 2;
    paint(1 - p);
    landing(context, planet, p, light.matches);
    if (p > .75) root.style.setProperty("--reprise-labels", 1 - (1 - p) * 4);
    if (p > 8 / 9) root.style.setProperty("--reprise-chosen", 1 - (1 - p) * 9);
    frame = requestAnimationFrame(step);
  }
  step(start);
}

function returnHome() {
  const canvas = document.getElementById("reprise");
  if (canvas?.returning) arrive(canvas).catch(() => canvas.returning.controller.abort());
}
returnHome();
window.addEventListener("pageshow", event => { if (event.persisted) returnHome(); });
