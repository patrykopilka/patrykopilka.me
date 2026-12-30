// Each origin owns its own sessionStorage. Only the sibling frame writes the
// arrival, never the outgoing page. A missing frame must not block a link.
const version = "orbit/1";
const limit = 150;

function peer() {
  const { portfolio, journal } = document.documentElement.dataset;
  if (location.origin === portfolio) return journal;
  if (location.origin === journal) return portfolio;
}

let frame;
let ready = false;
export function prepare() {
  const origin = peer();
  if (!origin || frame || window !== top) return;
  frame = document.createElement("iframe");
  frame.hidden = true;
  frame.tabIndex = -1;
  frame.title = "Transition handoff";
  frame.referrerPolicy = "no-referrer";
  frame.src = origin + "/handoff/";
  window.addEventListener("message", event => {
    if (event.origin === origin && event.source === frame.contentWindow &&
        event.data?.version === version && event.data.type === "ready") {
      ready = true;
      frame.dataset.ready = "true";
    }
  });
  document.body.append(frame);
}

export function isPeer(url) {
  return url.origin === peer() && url.pathname === "/" && !url.search &&
    (!url.hash || (url.origin === document.documentElement.dataset.portfolio && url.hash === "#orbital"));
}

export function canSend() {
  return ready && !!frame?.contentWindow;
}

let sequence = 0;
export function send(key, trip, signal) {
  if (!canSend() || signal?.aborted) return Promise.resolve(false);
  const origin = peer();
  const id = ++sequence;
  return new Promise(resolve => {
    const timer = setTimeout(finish, limit);
    function finish(event) {
      clearTimeout(timer);
      window.removeEventListener("message", reply);
      signal?.removeEventListener("abort", finish);
      resolve(event?.data?.ok === true);
    }
    function reply(event) {
      if (event.origin === origin && event.source === frame.contentWindow &&
          event.data?.version === version && event.data.type === "stored" && event.data.id === id) finish(event);
    }
    window.addEventListener("message", reply);
    signal?.addEventListener("abort", finish, { once: true });
    try {
      frame.contentWindow.postMessage({ version, type: "store", id, key, trip }, origin);
    } catch {
      finish();
    }
  });
}

// Whitelist the fields written to the existing single-use arrival slots.
// Only a bitmap of the title travels back. Never accept HTML or a redirect.
export function arrival(key, trip, destination, journal, now) {
  const positive = n => Number.isFinite(n) && n > 0 && n <= 16384;
  const png = s => typeof s === "string" && s.length <= 4_000_000 && /^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(s);
  if (!trip || !Number.isFinite(trip.time) || trip.time > now || now - trip.time > 4000 ||
      ![trip.w, trip.h].every(n => Number.isInteger(n) && positive(n))) return;
  const { time, w, h, x, y } = trip;
  if (destination === journal) {
    if (key === "black-hole-flight" && trip.path === "/" && Number.isFinite(trip.p) && trip.p >= .39 && trip.p <= .61 &&
        typeof trip.frame === "string" && trip.frame.length <= 4_000_000 &&
        /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(trip.frame)) {
      return { time, w, h, path: "/", p: trip.p, frame: trip.frame };
    }
    if (key === "planet-signature" && trip.href === journal + "/" && [x, y].every(Number.isFinite) &&
        positive(trip.size) && png(trip.globe) && png(trip.scene)) {
      return { time, w, h, x, y, size: trip.size, href: trip.href, globe: trip.globe, scene: trip.scene, color: "#67efff" };
    }
  } else if (key === "planet-reprise" && [x, y].every(Number.isFinite) &&
             [trip.width, trip.height, trip.scale].every(positive) && png(trip.plane)) {
    return { time, w, h, x, y, width: trip.width, height: trip.height, scale: trip.scale,
      plane: trip.plane, path: "/", from: journal + "/" };
  }
}

export function receive() {
  const origin = peer();
  if (!origin || window === top || parent !== top) return;
  const { journal } = document.documentElement.dataset;
  window.addEventListener("message", ({ origin: sender, source, data }) => {
    if (sender !== origin || source !== parent || data?.version !== version ||
        data.type !== "store" || !Number.isSafeInteger(data.id)) return;
    let ok = false;
    try {
      const trip = arrival(data.key, data.trip, location.origin, journal, Date.now());
      if (trip && !(data.key === "planet-reprise" && sessionStorage.getItem("orbit-paused"))) {
        if (location.origin === journal) {
          sessionStorage.removeItem("planet-signature");
          sessionStorage.removeItem("black-hole-flight");
        }
        sessionStorage.setItem(data.key, JSON.stringify(trip));
        ok = true;
      }
    } catch { /* Disabled or full storage leaves navigation intact. */ }
    parent.postMessage({ version, type: "stored", id: data.id, ok }, origin);
  });
  parent.postMessage({ version, type: "ready" }, origin);
}
