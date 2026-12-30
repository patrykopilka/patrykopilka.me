import { canSend, isPeer, prepare, send } from "./handoff.mjs";
import { headingPlane } from "./signature-ink.mjs";

// Preserve only the lettering, never page HTML. Where available, the browser
// supplies a snapshot of the real outgoing viewport for the opening dissolve.
function saveTitle(historyOnly, link) {
  if (document.getElementById("signature") || (window.visualViewport?.scale ?? 1) !== 1 ||
      matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)").matches) return false;
  try {
    if (sessionStorage.getItem("orbit-paused")) return false;
    const title = headingPlane(document.querySelector("h1"), scrollY);
    if (!title) return false;
    const trip = {
      ...title, plane: title.plane.toDataURL(), path: location.pathname,
      w: innerWidth, h: innerHeight, time: Date.now(), historyOnly,
    };
    if (link) {
      const href = link.href;
      send("planet-reprise", trip).then(() => location.assign(href));
    } else {
      sessionStorage.setItem("planet-reprise", JSON.stringify(trip));
    }
    return true;
  } catch {
    // Storage and canvas readback are optional. Keep navigation native.
    return false;
  }
}

function home(url) {
  // Scrolling back down after using the up arrow can leave #hero in history.
  return url.origin === location.origin && url.pathname === "/" &&
    ["", "#orbital", "#main", "#hero"].includes(url.hash);
}

// History traversal across origins is native. Only a deliberate Portfolio
// click on the Journal cover may send the lettering back to Neptune.
if (document.documentElement.dataset.journal) {
  prepare();
  window.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || !isPeer(link) || !canSend() || link.target || link.hasAttribute("download") ||
        event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (saveTitle(false, link)) event.preventDefault();
  });
} else if ("onpageswap" in window) {
  window.addEventListener("pageswap", event => {
    const url = event.activation?.entry.url;
    event.viewTransition?.ready.catch(() => {});
    if (!url || !home(new URL(url)) || !saveTitle(false)) event.viewTransition?.skipTransition();
  });
} else {
  // Older browsers don't reveal the destination on exit. Only accept an
  // unmodified Home link or a history traversal back to the referring home.
  let explicit = false;
  window.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    explicit = link && home(link) && !link.target && !link.hasAttribute("download") &&
      !event.defaultPrevented && !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  });
  window.addEventListener("pagehide", () => {
    if (explicit || (document.referrer && home(new URL(document.referrer)))) saveTitle(!explicit);
    explicit = false;
  });
}
