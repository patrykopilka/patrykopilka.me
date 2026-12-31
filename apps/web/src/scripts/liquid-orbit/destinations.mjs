// Preview hosts can navigate to the Journal. Only the paired origins can send a frame.
export function destinationsFor(root = globalThis.document?.querySelector("[data-liquid-orbit]")){
  try {
    const values = JSON.parse(root?.dataset.destinations || "[]");
    if (!Array.isArray(values)) return [];
    const journal = root?.ownerDocument?.documentElement.dataset.journal;
    return values.filter(value => typeof value === "string" &&
      (/^\/(?:[a-z0-9][a-z0-9-]*\/)+$/.test(value) || (journal && value === journal + "/")));
  } catch {
    return [];
  }
}
