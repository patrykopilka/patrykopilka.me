// Opt-in Chrome integration tests. See docs/validation.md for the local setup.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
after(async () => { await browser?.close(); });

async function openCarousel(t, options = {}) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    deviceScaleFactor: 2, reducedMotion: 'reduce', ...options,
  });
  t.after(() => page.close());
  await page.goto(new URL('/projects/', process.env.TEST_SITE || 'http://localhost:4321').href);
  const stage = page.locator('[data-ready] [data-carousel-stage]');
  const cards = stage.locator('[data-carousel-card]');
  const selected = () => stage.locator('[aria-pressed="true"]').getAttribute('aria-controls');
  assert.equal(await selected(), 'project-simplejim');
  const box = await cards.nth(1).boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const left = (box.x + (await stage.boundingBox()).x) / 2;
  const session = await page.context().newCDPSession(page);
  // CDP drives Chrome's native gesture recognizer, including fling and pinch.
  const touch = (type, ...points) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })),
  });
  return { page, touch, x, y, left, selected };
}

async function activateNext(page) {
  await page.keyboard.press('Space');
  // With reduced motion the card centers synchronously, before the focus scroll runs.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  await page.waitForFunction(() => {
    const card = document.querySelector('[aria-controls="project-tools"]:focus');
    return card?.style.getPropertyValue('--shift-x') === '0%';
  }, null, { timeout: 3000 });
}

for (const reducedMotion of ['reduce', 'no-preference']) {
  test(`landscape keyboard focus reveals the settled card with motion set to ${reducedMotion}`, async t => {
    const { page } = await openCarousel(t, { viewport: { width: 844, height: 390 }, reducedMotion });
    const next = page.locator('[data-carousel-next]');
    await next.focus();
    // Reproduce the scroll position after tabbing to the controls on a short screen.
    await next.evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const active = page.locator('[data-carousel-card][aria-pressed="true"]');
    assert.ok((await active.boundingBox()).y < 0);
    await activateNext(page);
    const box = await active.boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= 390, JSON.stringify(box));
  });
}

for (const [steps, target] of [[3, 'card'], [8, 'caption'], [9, 'title']]) {
  test(`pinch zoom and keyboard selection keep the focused ${target} in the visual viewport`, async t => {
    const { page, touch } = await openCarousel(t, { viewport: { width: 844, height: 390 } });
    const active = page.locator('[data-carousel-card][aria-pressed="true"]');
    await active.focus();
    await active.evaluate(card => card.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await touch('touchStart', [330, 180], [470, 180]);
    for (let i = 1; i <= steps; i++)
      await touch('touchMove', [330 - i * 10, 180], [470 + i * 10, 180]);
    await touch('touchEnd');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.locator('[data-carousel-next]:focus').waitFor({ timeout: 1500 });
    const scale = await page.evaluate(() => visualViewport.scale);
    assert.ok(scale > 1);
    await activateNext(page);
    const bounds = await active.evaluate((card, target) => {
      const v = window.visualViewport;
      const caption = card.querySelector('.card-caption');
      // At maximum zoom the box is wider than the viewport, but its text still fits.
      const title = document.createRange();
      title.selectNodeContents(caption.querySelector('strong'));
      const box = { card, caption, title }[target].getBoundingClientRect();
      return {
        scale: v.scale, fits: card.offsetHeight <= v.height,
        top: box.top - v.offsetTop, bottom: v.offsetTop + v.height - box.bottom,
        left: box.left - v.offsetLeft, right: v.offsetLeft + v.width - box.right,
      };
    }, target);
    assert.equal(bounds.scale, scale);
    assert.equal(bounds.fits, target === 'card');
    assert.ok(Math.min(bounds.top, bounds.bottom, bounds.left, bounds.right) >= 0, JSON.stringify(bounds));
  });
}

test('a fast swipe leaves the next tap available to the visible neighbor', async t => {
  const { page, touch, x, y, left, selected } = await openCarousel(t);
  await touch('touchStart', [x + 40, y]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [x + 40 - i * 125 / 6, y]);
  await touch('touchEnd');
  assert.equal(await selected(), 'project-tools');
  await page.waitForTimeout(75); // Tap during the native fling suppression window.
  await page.touchscreen.tap(left, y);
  await page.waitForSelector('[aria-controls="project-simplejim"][aria-pressed="true"]:focus', { timeout: 1500 });
});

for (const outside of [false, true]) {
  test(`adding a second finger ${outside ? 'outside' : 'inside'} the carousel zooms without picking a card`, async t => {
    const { page, touch, x, y, selected } = await openCarousel(t);
    const secondY = outside ? y - 270 : y;
    await touch('touchStart', [x + 5, y]);
    for (let i = 1; i <= 4; i++) await touch('touchMove', [x + 5 - i * 10, y]);
    assert.equal(await page.locator('[data-dragging]').count(), 1);
    await touch('touchStart', [x - 35, y], [x + 35, secondY]);
    for (let i = 1; i <= 8; i++)
      await touch('touchMove', [x - 35 - i * 12, y], [x + 35 + i * 12, secondY]);
    await touch('touchEnd');
    assert.ok(await page.evaluate(() => visualViewport.scale > 1));
    assert.equal(await selected(), 'project-simplejim');
    assert.equal(await page.locator('[data-dragging]').count(), 0);
  });
}

test('a sideways nudge followed by vertical movement still scrolls the page', async t => {
  const { page, touch, x, y, selected } = await openCarousel(t);
  await touch('touchStart', [x, y]);
  await touch('touchMove', [x + 12, y]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [x + 12, y - i * 20]);
  await touch('touchEnd');
  await page.waitForFunction(() => scrollY > 0, null, { timeout: 1500 });
  assert.equal(await selected(), 'project-simplejim');
});
