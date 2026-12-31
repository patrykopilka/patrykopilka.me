// Build-time only. A paired preview pins both origins and does not switch live links.
const paired = process.env.TRANSITION_PREVIEW === "1";
export const portfolio = paired ? process.env.TRANSITION_PORTFOLIO || "http://127.0.0.1:4173" : "https://patrykopilka.me";
export const journal = paired ? process.env.TRANSITION_JOURNAL || "http://127.0.0.1:4174" : "https://journal.patrykopilka.me";

for (const origin of [portfolio, journal]) {
  const url = new URL(origin);
  if (url.origin !== origin || !(url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "127.0.0.1"))) {
    throw new Error("Transition endpoints must be exact HTTPS or loopback origins");
  }
}
if (journal === portfolio) throw new Error("Transitions require two different origins");

export const journalHome = journal + "/";
export const origins = { "data-portfolio": portfolio, "data-journal": journal };
