import { startStarfall } from "./starfall.mjs";

const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const range = () => root.scrollHeight - innerHeight;
const progress = () => Math.min(1, Math.max(0, scrollY / range()));
// Leave zoomed pages and content taller than two screens to the browser.
function canSnap() {
  return (
    (window.visualViewport?.scale ?? 1) === 1 && innerHeight >= 320 && Math.abs(range() - innerHeight) <= 1
  );
}

let effect = null,
  trip = null,
  touchStart = null;
function stop() {
  if (trip) cancelAnimationFrame(trip.frame);
  trip = null;
}
function clearFlight() {
  stop();
  touchStart = null;
  effect?.finish();
  effect = null;
}
function finish(target, anchor) {
  clearFlight();
  window.scrollTo({ top: target * range(), behavior: "instant" });
  anchor?.focus({ preventScroll: true });
}
function resumeNativeScroll() {
  if (effect) finish(trip?.target ?? Math.round(progress()), trip?.anchor);
}

// Match the preview's two-way flight. Keep the actual scroll offset in sync
// so a swipe or a direction change can take over at the current frame.
function travel(target, anchor) {
  if (trip?.target === target && !anchor) return;
  const from = progress();
  stop();
  if (reduced.matches || Math.abs(target - from) < 0.002) {
    finish(target, anchor);
    return;
  }
  effect ??= startStarfall();
  if (!effect) {
    finish(target, anchor);
    return;
  }
  const duration = Math.max(480, 2350 * Math.abs(target - from) ** 0.72);
  const start = performance.now();
  function step(now) {
    const t = Math.max(0, (now - start) / duration);
    if (t >= 1) {
      finish(target, anchor);
      return;
    }
    const p = from + (target - from) * t * t * (3 - 2 * t);
    const height = trip.height;
    const top = Math.min(height - 1, Math.max(1, Math.round(p * height)));
    window.scrollTo({ top, behavior: "instant" });
    effect.paint(p);
    trip.frame = requestAnimationFrame(step);
  }
  effect.paint(from);
  trip = { target, anchor, height: range(), frame: requestAnimationFrame(step) };
}

const modified = (event) => event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
for (const link of document.querySelectorAll(".caustic-scroll, .orbital-up")) {
  link.addEventListener("click", (event) => {
    if (event.defaultPrevented || modified(event) || event.button || !canSnap() || reduced.matches) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState({ starfall: true }, "", link.hash);
    travel(link.hash === "#orbital" ? 1 : 0, document.querySelector(link.hash));
  });
}
window.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || modified(event) || !canSnap() || reduced.matches) return;
  if (event.key === " " && event.target.closest("button, a")) return;
  if (["PageDown", "End", "ArrowDown", " "].includes(event.key)) travel(1);
  else if (["PageUp", "Home", "ArrowUp"].includes(event.key)) travel(0);
  else return;
  event.preventDefault();
});

let lastWheel = 0,
  distance = 0;
window.addEventListener(
  "wheel",
  (event) => {
    if (
      !event.cancelable ||
      event.defaultPrevented ||
      modified(event) ||
      Math.abs(event.deltaX) >= Math.abs(event.deltaY) ||
      !canSnap()
    )
      return;
    event.preventDefault();
    // Accumulate small trackpad deltas without restarting on every frame.
    if (event.timeStamp - lastWheel > 180 || event.deltaY * distance < 0) distance = 0;
    lastWheel = event.timeStamp;
    const threshold = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 10 : 1;
    if (Math.abs(distance) >= threshold) return;
    distance += event.deltaY;
    if (Math.abs(distance) >= threshold) travel(distance > 0 ? 1 : 0);
  },
  { passive: false },
);

// Let native touch scrolling drive the particles until the finger lifts.
window.addEventListener(
  "touchstart",
  (event) => {
    touchStart = null;
    if (event.touches.length !== 1 || !canSnap()) {
      resumeNativeScroll();
      return;
    }
    stop();
    touchStart = scrollY;
  },
  { passive: true },
);
window.addEventListener(
  "scroll",
  () => {
    if (touchStart === null || trip || reduced.matches || !canSnap() || (scrollY === touchStart && !effect))
      return;
    effect ??= startStarfall();
    effect?.paint(progress());
  },
  { passive: true },
);
window.addEventListener(
  "touchend",
  () => {
    if (touchStart === null) return;
    const delta = scrollY - touchStart;
    touchStart = null;
    if (!canSnap()) return resumeNativeScroll();
    if (Math.abs(delta) >= 48) travel(delta > 0 ? 1 : 0);
    else if (effect) travel(Math.round(progress()));
  },
  { passive: true },
);
window.addEventListener("touchcancel", () => {
  touchStart = null;
  resumeNativeScroll();
});

// Do not strand the user between panels on a focus jump, resize or Back.
document.addEventListener("focusin", (event) => {
  if (effect) finish(event.target.closest(".orbital-screen") ? 1 : 0);
});
let width = innerWidth;
window.addEventListener("resize", () => {
  const sameWidth = width === innerWidth;
  width = innerWidth;
  if (!effect) return;
  if (!sameWidth || !canSnap()) return resumeNativeScroll();
  // A phone's address bar can change the height while a swipe is in progress.
  effect.measure();
  if (trip) trip.height = range();
  else effect.paint(progress());
});
window.addEventListener("popstate", (event) => {
  if (!effect && !event.state?.starfall) return;
  clearFlight();
  // A history entry can store an intermediate offset. Let the browser restore
  // that position first, then land on the requested screen and move focus.
  requestAnimationFrame(() => {
    if (effect || !canSnap()) return;
    const id = location.hash.slice(1);
    const target = id === "orbital" || id === "main" ? 1 : id === "hero" ? 0 : Math.round(progress());
    finish(target, document.getElementById(id || (target ? "orbital" : "hero")));
  });
});
window.addEventListener("pagehide", resumeNativeScroll);
reduced.addEventListener("change", resumeNativeScroll);
