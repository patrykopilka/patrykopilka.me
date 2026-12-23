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

async function activateCard(page, key = 'Space', id) {
  await page.keyboard.press(key);
  await waitForSettledCard(page, id);
}

async function waitForSettledCard(page, id = 'project-tools') {
  // With reduced motion the card centers synchronously, before the focus scroll runs.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  await page.waitForFunction(id => {
    const card = document.querySelector(`[aria-controls="${id}"]:focus`);
    return card?.style.getPropertyValue('--shift-x') === '0%';
  }, id, { timeout: 3000 });
}

async function pinchCard(page, touch, steps, x, y) {
  const active = page.locator('[data-carousel-card][aria-pressed="true"]');
  await active.focus();
  await active.evaluate(card => card.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await touch('touchStart', [x - 70, y], [x + 70, y]);
  for (let i = 1; i <= steps; i++)
    await touch('touchMove', [x - 70 - i * 10, y], [x + 70 + i * 10, y]);
  await touch('touchEnd');
  const scale = await page.evaluate(() => visualViewport.scale);
  assert.ok(scale > 1);
  return { active, scale };
}

async function assertVisible(active, scale, target) {
  const bounds = await active.evaluate((card, target) => {
    const v = window.visualViewport;
    const caption = card.querySelector('.card-caption');
    // At maximum zoom the text can fit even when its container is wider.
    const text = document.createRange();
    text.selectNodeContents(caption.querySelector(target === 'category' ? 'small' : 'strong'));
    const box = (target === 'card' ? card : target === 'caption' ? caption : text).getBoundingClientRect();
    return {
      scale: v.scale, top: box.top - v.offsetTop, bottom: v.offsetTop + v.height - box.bottom,
      left: box.left - v.offsetLeft, right: v.offsetLeft + v.width - box.right,
    };
  }, target);
  assert.equal(bounds.scale, scale);
  // A near-exact card fit can lose a fraction of a pixel when Chrome rounds
  // the viewport offset. Keep the text checks strict.
  const tolerance = target === 'card' ? 1 : 0;
  assert.ok(Math.min(bounds.top, bounds.bottom, bounds.left, bounds.right) >= -tolerance,
    `${target} ${JSON.stringify(bounds)}`);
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
    await activateCard(page);
    const box = await active.boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= 390, JSON.stringify(box));
  });

  test(`zoomed tablet reveals the whole card without document scrolling (${reducedMotion})`, async t => {
    const { page, touch } = await openCarousel(t, { viewport: { width: 1024, height: 1366 }, reducedMotion });
    const { active, scale } = await pinchCard(page, touch, 8, 512, 683);
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0);
    await activateCard(page, 'End');
    await assertVisible(active, scale, 'card');
  });
}

for (const [steps, target] of [[3, 'card'], [8, 'caption'], [9, 'title']]) {
  test(`pinch zoom and keyboard selection keep the focused ${target} in the visual viewport`, async t => {
    const { page, touch } = await openCarousel(t, { viewport: { width: 844, height: 390 } });
    const { active, scale } = await pinchCard(page, touch, steps, 400, 180);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.locator('[data-carousel-next]:focus').waitFor({ timeout: 1500 });
    await activateCard(page);
    assert.equal(await active.evaluate(card => card.offsetHeight <= visualViewport.height), target === 'card');
    await assertVisible(active, scale, target);
  });
}

test('Shift during keyboard selection still reveals the zoomed project title', async t => {
  const { page, touch } = await openCarousel(t, { viewport: { width: 844, height: 390 }, reducedMotion: 'no-preference' });
  const { active, scale } = await pinchCard(page, touch, 8, 400, 180);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  // Let Chrome pan to Next, then press Shift while the selected card is moving.
  await page.waitForFunction(() => {
    const next = document.querySelector('[data-carousel-next]:focus');
    return next && next.getBoundingClientRect().bottom <= visualViewport.offsetTop + visualViewport.height;
  }, null, { timeout: 1500 });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => {
    const card = document.querySelector('[aria-controls="project-tools"]:focus');
    const shift = parseFloat(card?.style.getPropertyValue('--shift-x'));
    return shift > 0 && shift < 12;
  }, null, { timeout: 1500 });
  await page.keyboard.press('Shift');
  await waitForSettledCard(page);
  await assertVisible(active, scale, 'title');
});

test('quick Tab then Space keeps the title in view on a zoomed tablet', async t => {
  const { page, touch } = await openCarousel(t, { viewport: { width: 834, height: 1194 }, reducedMotion: 'no-preference' });
  const { active, scale } = await pinchCard(page, touch, 9, 417, 575);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await activateCard(page);
  await assertVisible(active, scale, 'title');
});

for (const height of [360, 260]) {
  test(`Enter preserves readable text in a zoomed 740 × ${height} landscape viewport`, async t => {
    const { page, touch } = await openCarousel(t, { viewport: { width: 740, height } });
    const { active, scale } = await pinchCard(page, touch, 10, 370, height / 2);
    const text = height === 360 ? ['category', 'title'] : ['title'];
    await active.locator(height === 360 ? '.card-caption' : '.card-caption strong')
      .evaluate(el => el.scrollIntoView({ inline: 'start', block: 'center', behavior: 'instant' }));
    for (const part of text) await assertVisible(active, scale, part);
    await activateCard(page, 'Enter', 'project-simplejim');
    for (const part of text) await assertVisible(active, scale, part);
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
