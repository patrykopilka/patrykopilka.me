import { canSend, isPeer, prepare, send } from "./handoff.mjs";
import { colors } from "./planet-flight.mjs";

// Keep the anchors native. Send the visible orbital layers through this tab
// just once, so the actual destination can lay out its own type and play it.
export function setupDeparture(stage) {
  prepare();
  const still = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)");

  // Hold the captured positions while the browser opens the next document.
  // A cancelled navigation or Back must leave the orbit running as before.
  let timer;
  function release() {
    clearTimeout(timer);
    delete stage.dataset.departing;
  }
  window.addEventListener("pagehide", release);

  stage.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-planet]");
    const away = link && link.origin !== location.origin;
    if (!link || (away && (link.dataset.planet !== "neptune" || !isPeer(link) || !canSend())) ||
        link.target || link.hasAttribute("download") ||
        event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
        still.matches || stage.dataset.motion !== "running" || !stage.hasAttribute("data-core-rendered") ||
        !stage.hasAttribute("data-stardust") || stage.dataset.journey || document.documentElement.hasAttribute("data-starfall") ||
        (window.visualViewport?.scale ?? 1) !== 1) return;

    try {
      const sprite = link.querySelector(".sphere canvas");
      const { x, y, width } = sprite.getBoundingClientRect();
      const departure = {
        href: link.href, time: Date.now(), color: colors[link.dataset.planet],
        w: innerWidth, h: innerHeight, x: x + width / 2, y: y + width / 2, size: width,
        globe: sprite.toDataURL(), scene: backdrop(sprite),
      };
      if (away) {
        const href = link.href;
        event.preventDefault();
        send("planet-signature", departure).then(() => location.assign(href));
      } else {
        sessionStorage.setItem("planet-signature", JSON.stringify(departure));
      }
      clearTimeout(timer);
      stage.dataset.departing = "";
      timer = setTimeout(release, 1600);
    } catch {
      // Unavailable canvas readback or tab storage only skips the animation.
    }
  });
}

function backdrop(selected) {
  const canvas = document.createElement("canvas");
  // Bound both the synchronous readback and the amount held in session storage.
  const scale = Math.min(1, 1440 / Math.max(innerWidth, innerHeight));
  canvas.width = Math.round(innerWidth * scale);
  canvas.height = Math.round(innerHeight * scale);
  const c = canvas.getContext("2d", { alpha: false });
  c.scale(scale, scale);
  const bg = getComputedStyle(document.body).backgroundColor;
  c.fillStyle = bg;
  c.fillRect(0, 0, innerWidth, innerHeight);
  for (const layer of document.querySelectorAll("[data-orbital-life], #paths, #core, .sphere canvas")) {
    if (layer === selected) continue;
    const box = layer.getBoundingClientRect();
    c.imageSmoothingEnabled = !layer.hasAttribute("data-orbital-life");
    c.globalAlpha = Number(getComputedStyle(layer).opacity);
    c.drawImage(layer, box.x, box.y, box.width, box.height);
  }
  c.globalAlpha = 1;
  // Let the arrow, labels and footer dissolve along with the star field.
  const arrow = document.querySelector(".orbital-up path");
  if (arrow) {
    c.save();
    const m = arrow.getScreenCTM();
    c.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    c.strokeStyle = getComputedStyle(arrow).stroke;
    c.lineWidth = 1.5;
    c.stroke(new Path2D(arrow.getAttribute("d")));
    c.restore();
  }
  const footer = document.querySelector(".site-footer--home");
  const box = footer.getBoundingClientRect();
  c.fillStyle = getComputedStyle(footer).backgroundColor;
  c.fillRect(box.x, box.y, box.width, box.height);
  c.fillStyle = getComputedStyle(footer).borderTopColor;
  c.fillRect(box.x, box.y, box.width, 1);
  c.textBaseline = "middle";
  c.textAlign = "center";
  for (const label of document.querySelectorAll("[data-visit-title], .planet-link strong, .site-footer--home :is(a, p, button)")) {
    const box = label.getBoundingClientRect();
    if (!box.width) continue;
    const style = getComputedStyle(label);
    c.fillStyle = style.backgroundColor;
    c.fillRect(box.x, box.y, box.width, box.height);
    if (label.tagName === "BUTTON") {
      c.strokeStyle = style.borderColor;
      c.strokeRect(box.x, box.y, box.width, box.height);
    }
    c.fillStyle = style.color;
    c.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    c.fillText(label.textContent.trim(), box.x + box.width / 2, box.y + box.height / 2);
  }
  return canvas.toDataURL();
}
