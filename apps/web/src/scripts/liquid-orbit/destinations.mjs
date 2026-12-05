// Passed from Astro's published collection for this build. Preview builds never need private drafts.
export function destinationsFor(root = globalThis.document?.querySelector("[data-liquid-orbit]")){
  try {
    const values = JSON.parse(root?.dataset.destinations || "[]");
    if (!Array.isArray(values)) return [];
    return values.filter(value => typeof value === "string" && /^\/(?:[a-z0-9][a-z0-9-]*\/)*$/.test(value));
  } catch {
    return [];
  }
}
