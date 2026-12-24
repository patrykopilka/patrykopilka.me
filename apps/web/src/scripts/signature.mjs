import { headingPlane, sampleInk } from "./signature-ink.mjs";
import { createFlight, flightDuration } from "./planet-flight.mjs";
import "./return-departure.mjs";

async function arrive(canvas) {
  const { trip, controller, timeout } = canvas.departure;
  const scene = new Image(), globe = new Image();
  scene.src = trip.scene;
  globe.src = trip.globe;
  await Promise.all([scene.decode(), globe.decode(), document.fonts.ready]);
  if (controller.signal.aborted) return;
  const title = sampleInk(headingPlane(document.querySelector("h1")));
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
  const paint = createFlight(canvas, trip, globe, title, scene, page);
  paint(0);
  canvas.style.background = "transparent";
  clearTimeout(timeout);
  const start = performance.now();
  function step(now) {
    const p = (now - start) / flightDuration;
    if (p >= 1) return controller.abort();
    paint(Math.max(0, p));
    frame = requestAnimationFrame(step);
  }
  frame = requestAnimationFrame(step);
}
const canvas = document.getElementById("signature");
if (canvas?.departure) arrive(canvas).catch(() => canvas.departure.controller.abort());
