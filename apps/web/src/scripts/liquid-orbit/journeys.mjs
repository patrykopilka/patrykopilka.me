import { canSend, isPeer, send } from "../handoff.mjs";
import { destinationsFor } from "./destinations.mjs";
import { createTunnel, duration, handoff, hold } from "../wormhole.mjs";

export function chooseJourney(rng = Math.random, destinations = destinationsFor()) {
  if (!destinations.length) return null;
  const index = Math.floor(rng() * destinations.length);
  return destinations[Math.min(destinations.length - 1, Math.max(0, index))];
}

// Navigate only once the mesh covers the entire viewport. The old document
// can keep flying while the next one loads, up to the start of the reveal.
export function enterWormhole(core, radius, url, cancel) {
  const still = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");
  if (still.matches || !radius || (window.visualViewport?.scale ?? 1) !== 1) return null;
  const target = new URL(url, location.href);
  const away = target.origin !== location.origin;
  if (away && (!isPeer(target) || !canSend())) return null;
  const screen = core.closest(".orbital-screen");
  const layer = document.createElement("canvas");
  layer.id = "wormhole";
  layer.setAttribute("aria-hidden", "true");
  const box = core.getBoundingClientRect();
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2, r: radius };
  const paint = createTunnel(layer, center, screen);
  if (!paint) return null;
  try {
    // Check both read and write access before adding any delay.
    sessionStorage.setItem("black-hole-flight", "");
    sessionStorage.removeItem("black-hole-flight");
  } catch {
    screen.style.removeProperty("transform-origin");
    return null;
  }

  const controller = new AbortController();
  const { signal } = controller;
  const width = innerWidth, height = innerHeight;
  const start = performance.now();
  let frame, deadline;
  const root = document.documentElement;
  root.setAttribute("data-wormhole", "");
  document.body.append(layer);

  function step(now) {
    const p = Math.min(hold, Math.max(0, now - start) / duration);
    paint(p);
    if (p < hold) frame = requestAnimationFrame(step);
  }
  frame = requestAnimationFrame(step);
  // Capture only the opaque tunnel. A slow response may have allowed the
  // camera to move several rings farther than the initial handoff point.
  function saveFrame() {
    try {
      const time = Date.now();
      const p = Math.min(hold, Math.max(handoff, (performance.now() - start) / duration));
      paint(p);
      const trip = { path: target.pathname, time, p, w: width, h: height, frame: layer.toDataURL("image/jpeg", .8) };
      if (away) return send("black-hole-flight", trip, signal);
      sessionStorage.setItem("black-hole-flight", JSON.stringify(trip));
    } catch {
      // A quota or canvas failure still opens the chosen URL.
    }
  }

  function transfer() {
    deadline = setTimeout(cancel, 4000);
    // A cross-origin pageswap is too late to wait for the sibling's reply.
    if (away) return saveFrame();
    if ("onpageswap" in window) window.addEventListener("pageswap", saveFrame, { signal, once: true });
    else saveFrame();
  }

  for (const event of ["wheel", "touchmove", "focusin"]) {
    window.addEventListener(event, cancel, { signal, capture: true, passive: true });
  }
  window.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") cancel();
  }, { signal, capture: true });
  window.addEventListener("resize", () => {
    if (width !== innerWidth || height !== innerHeight) cancel();
  }, { signal });
  still.addEventListener("change", cancel, { signal });

  function stop(leaving) {
    controller.abort();
    cancelAnimationFrame(frame);
    clearTimeout(deadline);
    if (!leaving) {
      try { sessionStorage.removeItem("black-hole-flight"); } catch { /* optional */ }
    }
    layer.remove();
    root.removeAttribute("data-wormhole");
    for (const name of ["transform", "transform-origin", "opacity"]) screen.style.removeProperty(name);
  }
  return { delay: duration * handoff, transfer, stop };
}
