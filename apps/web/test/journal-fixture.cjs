// Give Chrome two real origins while both documents come from the local
// preview. A small stand-in for the Journal uses the same transition scripts.
const site = 'https://patrykopilka.me';
const journal = 'https://journal.patrykopilka.me/';
const preview = new URL(process.env.TEST_SITE || 'http://localhost:4321');

async function servePair(page) {
  if (preview.origin === site) return;
  await page.context().route(/^https:\/\/(?:journal\.)?patrykopilka\.me\//, async route => {
    const url = new URL(route.request().url());
    // For an explicit Pages preview, use the real Journal instead.
    if (preview.hostname.endsWith('.pages.dev') && url.origin !== site) return route.continue();
    const cover = url.href === journal;
    const target = new URL(preview);
    target.pathname = cover ? '/resume/' : url.pathname;
    target.search = url.search;
    const response = await route.fetch({ url: target.href, maxRedirects: 0 });
    if (!cover) return route.fulfill({ response });

    const { journalPage } = await import('./journal-page.mjs');
    const body = journalPage(await response.text(), site, url.origin, site + '/');
    await route.fulfill({ status: response.status(), contentType: 'text/html; charset=utf-8', body });
  });
}

async function waitForPeer(page) {
  await page.locator('iframe[src$="/handoff/"][data-ready="true"]').waitFor({ state: 'attached' });
}

module.exports = { site, journal, servePair, waitForPeer };
