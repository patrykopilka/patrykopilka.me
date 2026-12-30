// Passed from Astro's published collection for this build. Preview builds never need private drafts.
export function destinationsFor(root = globalThis.document?.querySelector("[data-liquid-orbit]")){
  try {
    const values = JSON.parse(root?.dataset.destinations || "[]");
    if (!Array.isArray(values)) return [];
    const { portfolio, journal } = globalThis.document?.documentElement?.dataset ?? {};
    const paired = portfolio && portfolio === globalThis.location?.origin && journal;
    return values.filter(value => typeof value === "string" &&
      (/^\/(?:[a-z0-9][a-z0-9-]*\/)+$/.test(value) || (paired && value === journal + "/")));
  } catch {
    return [];
  }
}
