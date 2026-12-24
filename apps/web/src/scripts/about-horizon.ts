/** Static artwork. Repaint only when the scene changes size. */
export function drawHorizon(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context || typeof ResizeObserver === "undefined") return;

  const earth = new Image();
  earth.onload = () => {
    const observer = new ResizeObserver(() => paint(context, earth));
    observer.observe(canvas);
  };
  earth.src = "/images/solar-planets/earth.webp";
}

/** Resist small downward gestures only while the whole introduction fits on screen. */
export function setupHorizonScroll(scene: HTMLElement) {
  const atTop = () => scrollY <= 0 && innerHeight >= 320 && scene.offsetHeight <= innerHeight + 1 &&
    (window.visualViewport?.scale ?? 1) === 1;
  const showCredits = () => document.getElementById("logo-credit")?.scrollIntoView();

  let distance = 0;
  let lastWheel = 0;
  scene.addEventListener("wheel", event => {
    if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || event.deltaY <= Math.abs(event.deltaX) || !atTop()) {
      distance = 0;
      return;
    }
    event.preventDefault();
    // Count one continuous wheel or trackpad gesture, never unrelated nudges.
    if (event.timeStamp - lastWheel > 240) distance = 0;
    lastWheel = event.timeStamp;
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
      event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? innerHeight : 1;
    distance += event.deltaY * unit;
    if (distance >= Math.min(320, Math.max(240, innerHeight * .32))) {
      distance = 0;
      showCredits();
    }
  }, { passive: false });

  let start: Touch | undefined;
  scene.addEventListener("touchstart", event => {
    start = event.touches.length === 1 && atTop() ? event.touches[0] : undefined;
  }, { passive: true });
  scene.addEventListener("touchmove", event => {
    if (!start) return;
    const finger = event.touches[0];
    if (!event.cancelable || event.touches.length !== 1 ||
        start.clientY - finger.clientY <= Math.abs(start.clientX - finger.clientX)) {
      start = undefined;
      return;
    }
    event.preventDefault();
  }, { passive: false });
  scene.addEventListener("touchend", event => {
    if (start && start.clientY - event.changedTouches[0].clientY >= Math.min(160, innerHeight * .2)) {
      showCredits();
    }
    start = undefined;
  }, { passive: true });
  scene.addEventListener("touchcancel", () => { start = undefined; }, { passive: true });
}

function paint(ctx: CanvasRenderingContext2D, earth: HTMLImageElement) {
  const { clientWidth: width, clientHeight: height } = ctx.canvas;
  if (!width || !height) return;

  // Limit the backing store on high-density and very large displays.
  const scale = Math.min(devicePixelRatio, 2, 4096 / Math.max(width, height));
  ctx.canvas.width = Math.round(width * scale);
  ctx.canvas.height = Math.round(height * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#02050b";
  ctx.fillRect(0, 0, width, height);

  // Keep the star field repeatable across redraws.
  let seed = 521;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < width * height / 2000; i++) {
    const size = random() ** 4 * 1.3 + .4;
    ctx.fillStyle = `rgba(220,232,255,${.12 + random() * .55})`;
    ctx.fillRect(random() * width, random() * height, size, size);
  }

  function glow(x: number, y: number, radius: number, stops: [number, string][]) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    for (const [offset, color] of stops) gradient.addColorStop(offset, color);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }

  const radius = Math.max(width * .91, height * .82);
  const cx = .46 * width;
  const horizon = height * .625;
  const cy = horizon + radius;
  const atmosphere = radius + height * .46;
  glow(cx, cy, atmosphere, [
    [radius / atmosphere, "#538ccc"],
    [(radius + height * .06) / atmosphere, "#153662a0"],
    [1, "#07132e00"],
  ]);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#030913";
  ctx.fillRect(0, 0, width, height);

  // Sample a latitude per screen row. A slight overlap avoids hairline
  // gaps between rows at fractional browser zoom.
  const step = 1 / scale;
  for (let y = Math.floor(horizon); y < height; y += step) {
    const angle = Math.acos(Math.min(1, (cy - y) / radius));
    const halfWidth = Math.sin(angle) * radius;
    if (halfWidth <= 1) continue;
    const sourceY = angle / Math.PI * earth.naturalHeight;
    ctx.drawImage(earth, 0, sourceY, earth.naturalWidth, 1,
      cx - 2 * halfWidth, y, 4 * halfWidth, step + .65);
  }

  const night = ctx.createLinearGradient(0, horizon, 0, height);
  night.addColorStop(0, "#70b5fe55");
  night.addColorStop(.2, "#12356799");
  night.addColorStop(.7, "#020917ed");
  night.addColorStop(1, "#00040d");
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const rim = radius + 36;
  glow(cx, cy, rim, [
    [0, "#00051100"],
    [(radius - 50) / rim, "#08132100"],
    [(radius - 8) / rim, "#438fe199"],
    [radius / rim, "#d6faff"],
    [(radius + 5) / rim, "#518fe3ba"],
    [1, "#2871da00"],
  ]);

  const offset = Math.min(radius * .22, .2 * width);
  const sunY = cy - Math.sqrt(radius ** 2 - offset ** 2);
  ctx.globalCompositeOperation = "screen";
  glow(cx + offset, sunY, height * .25, [
    [0, "#fafbff"],
    [.045, "#f9f8ebee"],
    [.22, "#f8be8175"],
    [.6, "#76abf633"],
    [1, "#559af000"],
  ]);
  ctx.globalCompositeOperation = "source-over";
  const shade = ctx.createLinearGradient(0, 0, width, 0);
  shade.addColorStop(0, "#01030aba");
  shade.addColorStop(.5, "#00051100");
  shade.addColorStop(1, "#01040a90");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
}
