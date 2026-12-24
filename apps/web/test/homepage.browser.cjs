// Opt-in Chrome integration tests. See docs/validation.md for setup.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
after(async () => { await browser?.close(); });

async function openHome(t, width, height, javaScriptEnabled = true) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: width < 1000,
    hasTouch: width < 1000, reducedMotion: 'reduce', javaScriptEnabled,
  });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  await page.goto(new URL('/', process.env.TEST_SITE || 'http://localhost:4321').href);
  await page.evaluate(() => document.fonts.ready);
  const hero = await page.locator('.caustic').boundingBox();
  assert.deepEqual(hero, { x: 0, y: 0, width, height });
  assert.equal((await page.locator('#orbital').boundingBox()).y, height);
  return page;
}

for (const [width, height] of [[1440, 900], [390, 844], [844, 390], [568, 320]]) {
  test(`Tab from Caustic reveals the first planet and its preview at ${width}×${height}`, async t => {
    const page = await openHome(t, width, height);
    const planet = page.locator('[data-planet="neptune"]');
    for (let step = 0; step < 20; step++) {
      await page.keyboard.press('Tab');
      if (await planet.evaluate(node => node === document.activeElement)) break;
    }
    assert.equal(await planet.getAttribute('aria-expanded'), 'true');
    for (const el of [planet, page.locator('#reveal-card')]) {
      const box = await el.boundingBox();
      assert.ok(box && box.y >= 0 && box.y + box.height <= height, JSON.stringify(box));
    }
    await page.keyboard.press('Enter');
    assert.ok(await page.locator('#card-link').evaluate(node => node === document.activeElement));
    await page.keyboard.press('Escape');
    assert.ok(await planet.evaluate(node => node === document.activeElement));
  });
}

test('the two wave fields can be played and paused independently', async t => {
  const page = await openHome(t, 390, 844);
  const hero = page.locator('[data-caustic-motion]');
  const orbit = page.locator('[data-liquid-orbit]');
  const state = () => Promise.all([hero, orbit].map(el => el.getAttribute('data-motion')));
  assert.deepEqual(await state(), ['paused', 'paused']);
  await hero.tap();
  assert.deepEqual(await state(), ['running', 'paused']);
  await hero.tap();
  await page.locator('.caustic-scroll').tap();
  await page.locator('#motion').tap();
  assert.deepEqual(await state(), ['paused', 'running']);
});

test('the down arrow and planets work without scripting', async t => {
  const page = await openHome(t, 390, 844, false);
  await page.locator('.caustic-scroll').tap();
  await page.waitForURL('**/#orbital');
  assert.equal((await page.locator('#orbital').boundingBox()).y, 0);
  assert.equal(await page.locator('.planet-link:visible').count(), 4);
  await page.locator('[data-planet="earth"]').tap();
  await page.waitForURL('**/about/');
});
