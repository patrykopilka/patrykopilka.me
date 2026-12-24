// The glass is a rendered trefoil. A displaced copy of the live SVG bends
// through it, while a second texture lets us relight it without a 3D engine.
export function initCaustic(hero: HTMLElement) {
  const toggle = hero.querySelector<HTMLButtonElement>("[data-caustic-motion]")!;
  const emblem = hero.querySelector<HTMLImageElement>(".emblem")!;
  const field = hero.querySelector<SVGSVGElement>("#caustic-field")!;
  const lens = hero.querySelector<SVGSVGElement>(".caustic-lens")!;
  const sample = lens.querySelector("use")!;
  const displacement = lens.querySelector("feDisplacementMap")!;
  const canvas = hero.querySelector("canvas")!;
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  const controller = new AbortController();
  const { signal } = controller;

  function alignGlass() {
    const glass = lens.getBoundingClientRect();
    const waves = field.getBoundingClientRect();
    sample.setAttribute("x", String(waves.left - glass.left));
    sample.setAttribute("y", String(waves.top - glass.top));
    sample.setAttribute("width", String(waves.width));
    sample.setAttribute("height", String(waves.height));
    displacement.setAttribute("scale", String(glass.width * .47));
  }
  const resize = new ResizeObserver(alignGlass);
  resize.observe(hero);
  resize.observe(lens);

  let paused = preference.matches;
  let paint: ReturnType<typeof studioLight> = null;
  let x = -.2, y = .1, targetX = x, targetY = y;
  let power = 0, strength = 0, frame = 0, last = 0, hold = 0;

  // Only render while the light is moving. Pointer events never own the scroll.
  function requestFrame() {
    if (!frame && !paused && paint && !document.hidden) {
      frame = requestAnimationFrame(shine);
    }
  }
  function shine(now: number) {
    frame = 0;
    if (paused || !paint || document.hidden) return;
    const ease = 1 - Math.exp(-Math.max(12, Math.min(55, now - last)) / 135);
    last = now;
    x += (targetX - x) * ease;
    y += (targetY - y) * ease;
    power += (strength - power) * ease;
    paint(x, y);
    canvas.style.opacity = String(power);
    if (Math.abs(targetX - x) + Math.abs(targetY - y) + Math.abs(strength - power) > .002) {
      requestFrame();
    }
  }

  function setMotion(stop: boolean) {
    paused = stop;
    emblem.src = paused ? "/images/trefoil-knot.png" : "/images/trefoil-knot.webp";
    toggle.dataset.motion = paused ? "paused" : "running";
    toggle.title = paused ? "Resume hero motion" : "Pause hero motion";
    toggle.setAttribute("aria-label", toggle.title);
    if (!paused && strength !== power) requestFrame();
  }
  toggle.addEventListener("click", () => setMotion(!paused), { signal });
  preference.addEventListener("change", e => setMotion(e.matches), { signal });
  setMotion(paused);
  toggle.hidden = false;

  const map = new Image();
  map.addEventListener("load", () => {
    paint = studioLight(canvas, map);
    if (strength) requestFrame();
  }, { signal });
  map.src = "/images/caustic/reflections.png";

  function aim(clientX: number, clientY: number) {
    if (paused) return;
    clearTimeout(hold);
    const rect = hero.getBoundingClientRect();
    targetX = 2 * (clientX - rect.left) / rect.width - 1;
    targetY = 1 - 2 * (clientY - rect.top) / rect.height;
    strength = .97;
    requestFrame();
  }
  function release() {
    strength = 0;
    requestFrame();
  }
  const point = (event: PointerEvent) => aim(event.clientX, event.clientY);
  hero.addEventListener("pointermove", point, { passive: true, signal });
  hero.addEventListener("pointerdown", point, { passive: true, signal });
  hero.addEventListener("pointerleave", e => {
    if (e.pointerType === "touch") hold = window.setTimeout(release, 820);
    else release();
  }, { signal });
  hero.addEventListener("pointercancel", release, { signal });
  hero.addEventListener("focusin", e => {
    if (!(e.target instanceof HTMLAnchorElement && e.target.matches(":focus-visible"))) return;
    const box = e.target.getBoundingClientRect();
    aim(box.left + box.width / 2, box.top + box.height / 2);
  }, { signal });
  hero.addEventListener("focusout", release, { signal });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && (power || strength)) release();
  }, { signal });
  document.addEventListener("astro:before-swap", () => {
    cancelAnimationFrame(frame);
    clearTimeout(hold);
    controller.abort();
    resize.disconnect();
  }, { once: true, signal });
}

function studioLight(canvas: HTMLCanvasElement, map: HTMLImageElement) {
  const context = canvas.getContext("2d");
  if (!context) return null;
  const { width, height } = canvas;
  context.drawImage(map, 0, 0, width, height);
  const rays = context.getImageData(0, 0, width, height).data;
  const image = context.createImageData(width, height);
  const pixels = image.data;
  context.clearRect(0, 0, width, height);

  // RGB encodes a unit reflection vector. Neutral gray is outside the glass.
  const active: number[] = [];
  for (let i = 0; i < rays.length; i += 4) {
    if (Math.abs(rays[i] - 127) + Math.abs(rays[i + 1] - 127) + Math.abs(rays[i + 2] - 127) > 105) {
      active.push(i);
    }
  }
  return (x: number, y: number) => {
    const azimuth = x * 2.1, elevation = y * 1.4;
    const dx = Math.sin(azimuth) * Math.cos(elevation);
    const dy = Math.sin(elevation);
    const dz = Math.cos(azimuth) * Math.cos(elevation);
    for (const i of active) {
      const a = rays[i] - 127.5, b = rays[i + 1] - 127.5, c = rays[i + 2] - 127.5;
      const dot = (dx * a + dy * b + dz * c) / 127.5;
      if (dot < .72) {
        pixels[i + 3] = 0;
        continue;
      }
      // A narrow white reflection over a wider green sheen.
      const offset = (a * dz - c * dx) * .011;
      const highlight = Math.max(0, dot - 1.4 * offset * offset) ** 62;
      const sheen = dot ** 10;
      pixels[i] = 235 * highlight + 14 * sheen;
      pixels[i + 1] = 255 * highlight + 180 * sheen;
      pixels[i + 2] = 249 * highlight + 102 * sheen;
      pixels[i + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  };
}
