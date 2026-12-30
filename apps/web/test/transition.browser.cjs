// Run with the two separate origins in transition-server.mjs.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium, firefox, webkit } = require('playwright-core');

const engine = process.env.BROWSER || 'chrome';
const home = 'http://127.0.0.1:4173/#orbital';
const journal = 'http://127.0.0.1:4174/';
const planet = 'a[data-planet="neptune"]';
const ready = 'iframe[src$="/handoff/"][data-ready="true"]';
const covers = '#signature, #reprise, #wormhole';
const desktop = { width: 1280, height: 800 };
const phone = { width: 390, height: 844 };

let browser;
before(async () => {
  const engines = { chrome: chromium, firefox, webkit };
  const options = { chrome: { channel: 'chrome' }, webkit: { executablePath: process.env.WEBKIT_EXECUTABLE_PATH } };
  browser = await engines[engine].launch(options[engine]);
  console.log(engine, browser.version());
});
after(async () => { await browser?.close(); });

async function open(t, viewport = desktop, mode = '') {
  const page = await browser.newPage({
    viewport, hasTouch: viewport === phone, isMobile: viewport === phone && engine !== 'firefox',
    javaScriptEnabled: mode !== 'no JavaScript', reducedMotion: mode === 'reduced motion' ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  if (mode === 'blocked frame') await page.route('**/handoff/', route => route.abort());
  await page.addInitScript(({ covers, mode }) => {
    // Let the hidden frame announce itself but simulate a lost request.
    if (window !== top && mode === 'unavailable storage') {
      Object.defineProperty(window, 'sessionStorage', {
        get() { throw new DOMException('Unavailable', 'SecurityError'); },
      });
    }
    if (window !== top && mode === 'no reply') {
      addEventListener('message', event => event.stopImmediatePropagation(), true);
    }
    // Even a short-lived cover is a failure for a plain navigation.
    window.arrivals = [];
    new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) if (node.matches?.(covers)) window.arrivals.push(node.id);
      }
    }).observe(document, { childList: true, subtree: true });
  }, { covers, mode });
  await page.goto(home);
  assert.equal(await page.locator(planet).getAttribute('href'), journal);
  if (mode !== 'no JavaScript') {
    await page.locator('#stage[data-core-rendered="true"][data-stardust]').waitFor();
    await atOrbit(page);
    if (mode === '' || mode === 'no reply') await page.locator(ready).waitFor({ state: 'attached' });
    if (mode === 'paused') await page.locator('#motion').click();
  }
  return page;
}

async function atOrbit(page) {
  await page.waitForFunction(() => Math.abs(document.querySelector('#orbital').getBoundingClientRect().top) < 1);
}

async function depart(page, viewport = desktop) {
  const link = page.locator(planet);
  if (viewport === phone) {
    // The link is moving. Tap the center of its visible sphere.
    const { x, y, width, height } = await link.locator('.sphere').boundingBox();
    await page.touchscreen.tap(x + width / 2, y + height / 2);
  } else await link.press('Enter');
  await page.waitForURL(journal);
}

async function returnHome(page, viewport = desktop) {
  const link = page.locator(`nav a[href="${home}"]`);
  if (viewport === phone) await link.tap();
  else await link.click();
  await page.waitForURL(home);
}

async function arrival(page, selector) {
  // Chrome must paint the real flight on the new origin. Other engines can
  // isolate the iframe's storage, in which case the link must still work.
  if (engine === 'chrome') {
    await page.waitForFunction(selector => {
      const layer = document.querySelector(selector);
      if (!layer) return false;
      const { width, height } = layer;
      const { data } = layer.getContext('2d').getImageData(0, height / 4, width, height / 2);
      let lit = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 1] > 115 && data[i + 1] > data[i] + 20 && data[i + 3] > 80) lit++;
      }
      return lit > 100;
    }, selector, { polling: 60 });
  }
  await page.locator(covers).waitFor({ state: 'detached' });
  const arrivals = await page.evaluate(() => window.arrivals);
  console.log(page.url(), arrivals.length ? arrivals.join(', ') : 'plain navigation');
  assert.ok(await page.locator('main').isVisible());
  assert.equal(await page.locator('html[data-signature], html[data-reprise], html[data-wormhole]').count(), 0);
}

async function blackHole(page) {
  // Keep the real picker and flight. Limit its random destinations to the peer.
  await page.locator('#stage').evaluate((stage, url) => {
    if (!JSON.parse(stage.dataset.destinations).includes(url)) throw Error('Missing Journal destination');
    stage.dataset.destinations = JSON.stringify([url]);
  }, journal);
  await page.locator('#black-hole-trigger').click();
}

for (const viewport of [desktop, phone]) {
  test(`Journal planet and return to Neptune at ${viewport.width}px`, async t => {
    const page = await open(t, viewport);
    await depart(page, viewport);
    await arrival(page, 'html[data-signature] canvas#signature');
    await page.locator(ready).waitFor({ state: 'attached' });
    await returnHome(page, viewport);
    await arrival(page, 'html[data-reprise="neptune"] canvas#reprise');
    await atOrbit(page);
    if (engine === 'chrome') assert.equal(await page.locator(planet).evaluate(a => a === document.activeElement), true);
  });

  test(`black hole opens the Journal at ${viewport.width}px`, async t => {
    const page = await open(t, viewport);
    await blackHole(page);
    await page.waitForURL(journal);
    await arrival(page, 'canvas#wormhole');
  });
}

test('Back returns to Orbital without a second flight', async t => {
  const page = await open(t);
  await depart(page);
  await page.goBack();
  await page.waitForURL(home);
  await atOrbit(page);
  assert.deepEqual(await page.evaluate(() => window.arrivals), []);
});

test('Escape cancels the black hole and leaves the planet usable', async t => {
  const page = await open(t);
  await blackHole(page);
  await page.locator('#wormhole').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#wormhole').waitFor({ state: 'detached' });
  assert.equal(page.url(), home);
  assert.equal(await page.locator('#stage[data-journey]').count(), 0);
  await depart(page);
  await arrival(page, 'html[data-signature] canvas#signature');
});

for (const mode of ['blocked frame', 'no reply', 'unavailable storage', 'reduced motion', 'paused', 'no JavaScript']) {
  test(`ordinary links in both directions with ${mode}`, async t => {
    const page = await open(t, desktop, mode);
    await depart(page);
    assert.equal(await page.locator(covers).count(), 0);
    if (mode !== 'no JavaScript') assert.deepEqual(await page.evaluate(() => window.arrivals), []);
    if (mode === 'no reply') await page.locator(ready).waitFor({ state: 'attached' });
    await returnHome(page);
    assert.equal(await page.locator(covers).count(), 0);
    if (mode !== 'no JavaScript') assert.deepEqual(await page.evaluate(() => window.arrivals), []);
  });
}
