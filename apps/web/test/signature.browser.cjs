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

async function orbit(t, viewport = desktop, colorScheme = 'dark', reducedMotion = 'no-preference') {
  const mobile = viewport.width < 1000;
  const page = await browser.newPage({ viewport, colorScheme, reducedMotion, isMobile: mobile, hasTouch: mobile });
  await servePair(page);
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(new URL('/#orbital', site).href);
  await page.locator('#stage[data-stardust][data-core-rendered=true]').waitFor();
  await page.waitForFunction(() => document.querySelector('#orbital').getBoundingClientRect().top === 0);
  return page;
}

async function open(page, planet, path, keyboard = false) {
  const link = page.locator(`[data-planet="${planet}"]`);
  assert.equal(await link.getAttribute('href'), path);
  if (path === journal) await waitForPeer(page);
  if (keyboard) {
    await link.focus();
    await page.keyboard.press('Enter');
  } else {
    // The link orbits continuously. Aim at its current center without waiting for it to stop.
    const { x, y, width, height } = await link.locator('.sphere').boundingBox();
    const point = [x + width / 2, y + height / 2];
    if (page.viewportSize().width < 1000) await page.touchscreen.tap(...point);
    else await page.mouse.click(...point);
  }
  await page.waitForURL(new URL(path, site).href, { waitUntil: 'commit' });
}

async function settled(page) {
  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('#signature, html[data-signature]').count(), 0);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('planet-signature') === null), true);
  assert.equal(await page.locator('h1').isVisible(), true);
  assert.ok(await page.evaluate(() => {
    const page = document.querySelector('.site-shell, main');
    return !page.style.transform && !page.style.transformOrigin &&
      getComputedStyle(page).opacity === '1' && document.documentElement.scrollWidth <= innerWidth;
  }), 'the page is fully revealed without a lingering transform or horizontal overflow');
}

for (const [planet, path] of [
  ['earth', '/about/'], ['neptune', journal], ['jupiter', '/projects/'], ['saturn', '/resume/'],
]) {
  for (const [viewport, scheme] of [[desktop, 'dark'], [phone, 'light']]) {
    test(`Signature paints from ${planet} to ${path} in ${scheme} at ${viewport.width}px`, async t => {
      const page = await orbit(t, viewport, scheme);
      await open(page, planet, path);
      const canvas = page.locator('canvas#signature');
      await page.locator('html[data-signature] canvas#signature').waitFor();
      // Sample midway through the two-second flight, after the original planet fades.
      await page.waitForFunction(start => {
        if (performance.now() - start < 950) return false;
        const layer = document.querySelector('canvas#signature');
        if (!layer) return false;
        const { width, height } = layer;
        const { data } = layer.getContext('2d').getImageData(0, height / 4, width, height / 2);
        let mint = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 1] > 165 && data[i + 1] > data[i] + 25 && data[i + 2] > 100 && data[i + 3] > 80) mint++;
        }
        return mint > 100;
      }, await page.evaluate(() => performance.now()), { polling: 80 });
      // Scroll snap can interrupt the dissolve as soon as the destination moves.
      // Wait for the cover to become mostly transparent with the transform still active.
      await page.waitForFunction(width => {
        const layer = document.querySelector('html[data-signature] canvas#signature');
        if (layer && (innerWidth !== width || layer.clientWidth !== width)) {
          throw new Error(`Dissolve changed width from ${width} to ${innerWidth} with a ${layer.clientWidth}px cover`);
        }
        return layer && !scrollY && document.querySelector('.site-shell, main').style.transform &&
          layer.getContext('2d').getImageData(0, 0, 1, 1).data[3] < 90;
      }, viewport.width);
      await canvas.waitFor({ state: 'detached' });
      await settled(page);
    });
  }
}

test('Back during Signature returns to Orbital and Forward does not replay it', async t => {
  const page = await orbit(t);
  await open(page, 'neptune', journal, true);
  await page.locator('html[data-signature] canvas#signature').waitFor();
  await page.goBack();
  await page.waitForURL('**/#orbital');
  await page.waitForFunction(() => document.querySelector('#orbital').getBoundingClientRect().top === 0);
  await page.goForward();
  await page.waitForURL(journal);
  await settled(page);
});

for (const mode of ['reduced motion', 'paused orbit', 'unavailable tab storage']) {
  test(`Planet links skip Signature with ${mode}`, async t => {
    const page = await orbit(t, desktop, 'light', mode === 'reduced motion' ? 'reduce' : 'no-preference');
    if (mode === 'paused orbit') await page.locator('#motion').click();
    if (mode === 'unavailable tab storage') {
      await page.evaluate(() => {
        Object.defineProperty(window, 'sessionStorage', {
          get() { throw new DOMException('Storage unavailable', 'SecurityError'); },
        });
      });
    }
    await open(page, 'earth', '/about/');
    await settled(page);
  });
}

for (const action of ['Escape', 'resize']) {
  test(`${action} ends an active Signature transition immediately`, async t => {
    const page = await orbit(t);
    await open(page, 'saturn', '/resume/');
    await page.locator('html[data-signature] canvas#signature').waitFor();
    if (action === 'Escape') await page.keyboard.press('Escape');
    else await page.setViewportSize(phone);
    await page.locator('#signature').waitFor({ state: 'detached', timeout: 800 });
    await settled(page);
  });
}

for (const viewport of [desktop, phone]) {
  test(`Dismissing Signature at ${viewport.width}px does not activate a covered link`, async t => {
    const page = await orbit(t, viewport);
    await open(page, 'earth', '/about/');
    await page.locator('html[data-signature] canvas#signature').waitFor();
    const projects = page.locator('.intro a[href="/projects/"]');
    const box = await projects.boundingBox();
    const point = [box.x + box.width / 2, box.y + box.height / 2];
    await projects.evaluate(link => link.addEventListener('click', () => { window.clickedProjects = true; }));
    if (viewport === phone) await page.touchscreen.tap(...point);
    else await page.mouse.click(...point);
    await page.locator('#signature').waitFor({ state: 'detached', timeout: 800 });
    await settled(page);
    assert.equal(await page.evaluate(() => !!window.clickedProjects), false);
    assert.equal(new URL(page.url()).pathname, '/about/');
  });
}
