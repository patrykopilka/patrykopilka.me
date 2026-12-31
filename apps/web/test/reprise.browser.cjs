// Chrome integration tests. See docs/validation.md for setup.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { site, journal, servePair, waitForPeer } = require('./journal-fixture.cjs');

let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
after(async () => { await browser?.close(); });

const desktop = { width: 1280, height: 800 };
const phone = { width: 390, height: 844 };
const active = 'html[data-reprise], canvas#reprise';

async function visit(t, path, viewport = desktop, media = {}) {
  const mobile = viewport === phone;
  const page = await browser.newPage({
    viewport, isMobile: mobile, hasTouch: mobile, colorScheme: mobile ? 'light' : 'dark',
    reducedMotion: 'no-preference', ...media,
  });
  await servePair(page);
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(new URL(path, site).href);
  await page.evaluate(() => document.fonts.ready);
  if (path === journal) await waitForPeer(page);
  return page;
}

async function flight(page, planet) {
  await page.waitForURL(url => url.origin === site && url.pathname === '/', { waitUntil: 'commit' });
  await page.locator(`html[data-reprise="${planet}"] canvas#reprise`).waitFor();
  // Look for the glowing grains between the departing title and the landing.
  await page.waitForFunction(start => {
    if (performance.now() - start < 700) return false;
    const canvas = document.querySelector('canvas#reprise');
    if (!canvas) return false;
    const { width, height } = canvas;
    const { data } = canvas.getContext('2d').getImageData(0, height / 4, width, height / 2);
    let mint = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 1] > 165 && data[i + 1] > data[i] + 25 && data[i + 2] > 100 && data[i + 3] > 80) mint++;
    }
    return mint > 100;
  }, await page.evaluate(() => performance.now()), { polling: 80 });
  await page.locator('#reprise').waitFor({ state: 'detached' });
  await landed(page, planet);
}

async function landed(page, planet) {
  assert.equal(await page.locator(active).count(), 0);
  await page.waitForFunction(() => document.querySelector('#orbital').getBoundingClientRect().top === 0);
  const link = page.locator(`[data-planet="${planet}"]`);
  assert.ok(await link.evaluate(link => {
    const sphere = link.querySelector('.sphere');
    const { x, y, width, height } = sphere.getBoundingClientRect();
    return sphere.querySelector('canvas').checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
      link.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  }), 'the planet is visible and its center is clickable');
}

for (const [path, planet, selector] of [
  ['/about/', 'earth', '.horizon a[href="/"]'], ['/projects/', 'jupiter', '.console-brand'],
  [journal, 'neptune', `nav a[href="${site}/"]`], ['/resume/', 'saturn', '.console-brand'],
]) {
  for (const viewport of [desktop, phone]) {
    test(`Reprise flies from ${path} to ${planet} at ${viewport.width}px`, async t => {
      const page = await visit(t, path, viewport);
      const home = page.locator(selector);
      assert.equal(await home.getAttribute('href'), path === journal ? site + '/' : '/');
      if (viewport === phone) await home.tap();
      else await home.click();
      await flight(page, planet);
    });
  }
}

test('Back from a scrolled résumé returns to Saturn once', async t => {
  const page = await visit(t, '/#orbital', { width: 1280, height: 480 });
  await page.locator('#stage[data-stardust][data-core-rendered=true]').waitFor();
  await page.locator('[data-planet="saturn"]').press('Enter');
  await page.waitForURL('**/resume/');
  await page.locator('#signature').waitFor({ state: 'detached' });
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.waitForFunction(() => document.querySelector('h1').getBoundingClientRect().bottom < 0);
  await page.goBack({ waitUntil: 'commit' });
  await flight(page, 'saturn');
  await page.reload();
  assert.equal(await page.locator(active).count(), 0);
});

test('Escape dismisses Reprise and leaves the destination available', async t => {
  const page = await visit(t, journal);
  await page.locator(`nav a[href="${site}/"]`).press('Enter');
  await page.locator('html[data-reprise] canvas#reprise').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#reprise').waitFor({ state: 'detached', timeout: 800 });
  await landed(page, 'neptune');
});

for (const [mode, media] of [['reduced motion', { reducedMotion: 'reduce' }], ['forced colors', { forcedColors: 'active' }]]) {
  test(`Home links skip Reprise with ${mode}`, async t => {
    const page = await visit(t, '/projects/', desktop, media);
    await page.locator('.console-brand').click();
    await page.waitForURL(url => url.pathname === '/');
    assert.equal(await page.locator(active).count(), 0);
  });
}

test('Control-clicking Home opens a fresh tab without Reprise', async t => {
  const page = await visit(t, '/resume/');
  const opened = page.context().waitForEvent('page', { timeout: 6000 });
  await page.locator('.console-brand').click({ modifiers: ['Control'] });
  const home = await opened;
  await home.waitForLoadState('load');
  assert.equal(new URL(home.url()).pathname, '/');
  assert.equal(new URL(page.url()).pathname, '/resume/');
  assert.equal(await home.locator(active).count(), 0);
  await home.close();
});

test('Back to a paused orbit stays still even on a fresh document', async t => {
  const page = await visit(t, '/#orbital');
  await page.locator('#motion').click();
  await page.locator('[data-planet="earth"]').press('Enter');
  await page.waitForURL('**/about/');
  await page.goBack();
  await page.locator('#stage[data-motion="paused"][data-core-rendered]').waitFor();
  assert.equal(await page.locator(active).count(), 0);
  await page.locator('#motion').click();
  assert.equal(await page.locator('#stage').getAttribute('data-motion'), 'running');
});

test('Returning to the planets after a manual scroll works with #hero still in history', async t => {
  const page = await visit(t, '/#hero');
  await page.evaluate(() => document.querySelector('#orbital').scrollIntoView({ behavior: 'instant' }));
  await page.locator('#stage[data-core-rendered] [data-planet="earth"]').press('Enter');
  await page.waitForURL('**/about/');
  await page.locator('#signature').waitFor({ state: 'detached' });
  await page.goBack({ waitUntil: 'commit' });
  await flight(page, 'earth');
});

test('Unavailable tab storage leaves the Home link usable', async t => {
  const page = await visit(t, journal);
  // The receiving portfolio frame owns the arrival storage.
  await page.frame({ url: site + '/handoff/' }).evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Unavailable', 'QuotaExceededError'); };
  });
  await page.locator(`.site-footer [href="${site}/"]`).click();
  await page.waitForURL(site + '/');
  assert.equal(await page.locator(active).count(), 0);
  assert.ok(await page.locator('#hero').isVisible());
});
