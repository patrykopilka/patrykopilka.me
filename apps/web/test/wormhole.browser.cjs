// Chrome integration tests. See docs/validation.md for setup.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { site, journal, servePair, waitForPeer } = require('./journal-fixture.cjs');

let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
after(async () => { await browser?.close(); });

const home = new URL('/#orbital', site).href;
const trigger = '#black-hole-trigger';
const canvas = 'canvas#wormhole';

async function newPage(t, mobile = false, media = {}) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    isMobile: mobile, hasTouch: mobile, colorScheme: mobile ? 'light' : 'dark',
    reducedMotion: 'no-preference', ...media,
  });
  await servePair(page);
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  return page;
}

async function orbit(t, mobile, media) {
  const page = await newPage(t, mobile, media);
  await page.goto(home);
  await page.locator('#stage[data-stardust][data-core-rendered=true]').waitFor();
  await page.waitForFunction(() => document.querySelector('#orbital').getBoundingClientRect().top === 0);
  return page;
}

async function destinations(page, pin) {
  const stage = page.locator('#stage');
  const routes = JSON.parse(await stage.getAttribute('data-destinations'));
  assert.deepEqual(routes.toSorted(), ['/about/', '/projects/', '/resume/', journal]);
  if (!pin || pin === journal) await waitForPeer(page);
  if (pin) {
    // Limit the real picker to one published page. Keep the click handler,
    // renderer, native navigation and arrival code unchanged.
    assert.ok(routes.includes(pin), `${pin} is in the surprise pool`);
    await stage.evaluate((node, path) => { node.dataset.destinations = JSON.stringify([path]); }, pin);
  }
  return routes;
}

async function settled(page) {
  await page.waitForLoadState('load');
  assert.equal(await page.locator('#wormhole, #signature, #reprise').count(), 0);
  assert.ok(await page.locator('h1').isVisible());
  assert.ok(await page.evaluate(() => {
    const main = document.querySelector('main');
    return !main.closest('[inert]') && main.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
      document.documentElement.scrollWidth <= innerWidth;
  }), 'the destination is visible, fits the viewport and accepts input');
}

for (const fault of ['early progress', 'late progress', 'future time', 'string width', 'fractional height', 'array frame']) {
  test(`Wormhole discards an arrival with ${fault}`, async t => {
    const page = await newPage(t);
    await page.addInitScript(fault => {
      const frame = document.createElement('canvas').toDataURL('image/jpeg');
      const trip = { path: '/about/', time: Date.now(), p: .5, w: innerWidth, h: innerHeight, frame };
      const bad = {
        'early progress': { p: .38 },
        'late progress': { p: .62 },
        'future time': { time: trip.time + 60_000 },
        'string width': { w: String(innerWidth) },
        'fractional height': { h: innerHeight + .5 },
        'array frame': { frame: [frame] },
      };
      sessionStorage.setItem('black-hole-flight', JSON.stringify({ ...trip, ...bad[fault] }));
      // A transient cover may already be gone when the load event fires.
      window.sawWormhole = false;
      new MutationObserver(records => {
        for (const record of records) {
          if ([...record.addedNodes].some(node => node.id === 'wormhole')) window.sawWormhole = true;
        }
      }).observe(document, { childList: true, subtree: true });
    }, fault);
    await page.goto(new URL('/about/', site).href);
    assert.equal(await page.evaluate(() => sessionStorage.getItem('black-hole-flight')), null);
    assert.equal(await page.evaluate(() => window.sawWormhole), false);
    await settled(page);
  });
}

for (const [path, action] of [
  ['/about/', 'click'], ['/projects/', 'tap'], ['/resume/', 'Enter'],
  [journal, 'tap'], [journal, 'click'], [journal, 'Enter'],
]) {
  test(`Wormhole carries one ${action} through the black hole to ${path}`, async t => {
    const page = await orbit(t, action === 'tap');
    await destinations(page, path);
    const hole = page.locator(trigger);
    if (action === 'Enter') await hole.press('Enter');
    else await hole[action]();
    await page.locator('#stage[data-journey="wormhole"]').waitFor();
    await page.locator(canvas).waitFor();
    // The zoom must not expand a phone's layout viewport or move the
    // center of the tunnel before the real page has even changed.
    await page.waitForFunction(() => {
      const screen = document.querySelector('.orbital-screen');
      return screen?.style.opacity && Number(screen.style.opacity) < .85;
    });
    assert.deepEqual(await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth]),
      [page.viewportSize().width, page.viewportSize().width]);
    await page.waitForURL(new URL(path, site).href, { waitUntil: 'commit' });
    // Check the actual green tunnel on the new document, before its opening
    // grows to uncover the page. A plain dark cover cannot satisfy this.
    await page.waitForFunction(() => {
      const layer = document.querySelector('canvas#wormhole');
      if (!layer) return false;
      const { width, height } = layer;
      const { data } = layer.getContext('2d').getImageData(0, height / 4, width, height / 2);
      let mint = 0;
      for (let i = 0; i < data.length; i += 4) {
        const green = data[i + 1];
        if (green > 115 && green > data[i] + 20 && green > data[i + 2] + 6 && data[i + 3] > 80) mint++;
      }
      return mint > 100;
    }, null, { polling: 60 });
    await page.locator(canvas).waitFor({ state: 'detached' });
    await settled(page);
    if (path === journal && action === 'click') {
      await page.goBack();
      await page.waitForURL(home);
      await page.waitForFunction(() => document.querySelector('#orbital').getBoundingClientRect().top === 0);
      assert.equal(await page.locator('#wormhole, #stage[data-journey]').count(), 0);
      assert.ok(await hole.isEnabled());
      await page.goForward();
      await page.waitForURL(new URL(path, site).href);
      await settled(page);
    }
  });
}

test('Escape cancels departure and the next surprise belongs to the published pool', async t => {
  const page = await orbit(t);
  const routes = await destinations(page);
  const hole = page.locator(trigger);
  await hole.press('Enter');
  await page.locator(canvas).waitFor();
  await page.keyboard.press('Escape');
  await page.locator(canvas).waitFor({ state: 'detached', timeout: 600 });
  assert.ok(await hole.isEnabled());
  assert.equal(await page.locator('#stage[data-journey]').count(), 0);
  // Let the original handoff deadline pass to catch a forgotten timer.
  await page.waitForTimeout(1000);
  assert.equal(page.url(), home);
  await hole.click();
  await page.waitForURL(url => url.href !== home);
  assert.ok(routes.some(path => new URL(path, site).href === page.url()));
  await page.locator(canvas).waitFor({ state: 'detached' });
  await settled(page);
});

for (const [mode, media] of [
  ['reduced motion', { reducedMotion: 'reduce' }], ['forced colors', { forcedColors: 'active' }],
  ['a paused orbit', {}], ['unavailable storage', {}],
]) {
  test(`The black hole navigates directly with ${mode}`, async t => {
    const page = await orbit(t, false, media);
    await destinations(page, '/about/');
    if (mode === 'a paused orbit') await page.locator('#motion').click();
    if (mode === 'unavailable storage') {
      await page.evaluate(() => {
        Object.defineProperty(window, 'sessionStorage', {
          get() { throw new DOMException('Storage unavailable', 'SecurityError'); },
        });
      });
    }
    // Inspect departure in the click's own task, before the document unloads.
    const animated = await page.locator(trigger).evaluate(hole => {
      hole.click();
      return !!document.querySelector('#stage[data-journey], #wormhole');
    });
    assert.equal(animated, false);
    await page.waitForURL(new URL('/about/', site).href);
    await settled(page);
  });
}
