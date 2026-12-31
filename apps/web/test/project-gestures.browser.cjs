// Chrome integration tests. See docs/validation.md for the local setup.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { journal, servePair } = require('./journal-fixture.cjs');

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
  await page.waitForFunction(id => {
    const card = document.querySelector(`[aria-controls="${id}"]:focus`);
    return card?.style.getPropertyValue('--shift-x') === '0%';
  }, id, { timeout: 3000 });
  // The focus scroll runs a few frames after the card centers. Measuring before
  // it lands can pass on a position the visitor never keeps.
  await page.evaluate(() => new Promise(resolve => {
    let last, still = 0;
    requestAnimationFrame(function check() {
      const { offsetLeft, offsetTop } = visualViewport;
      const now = [offsetLeft, offsetTop, scrollX, scrollY].join();
      still = now === last ? still + 1 : 0;
      last = now;
      if (still >= 8) resolve(); else requestAnimationFrame(check);
    });
  }));
}

async function pinchCard(page, touch, steps, x, y) {
  const active = page.locator('[data-carousel-card][aria-pressed="true"]');
  await active.focus();
  await active.evaluate(card => card.scrollIntoView({ block: 'center', behavior: 'instant' }));
  return { active, scale: await pinch(page, touch, steps, x, y) };
}

async function pinch(page, touch, steps, x, y) {
  await touch('touchStart', [x - 70, y], [x + 70, y]);
  for (let i = 1; i <= steps; i++)
    await touch('touchMove', [x - 70 - i * 10, y], [x + 70 + i * 10, y]);
  await touch('touchEnd');
  const scale = await page.evaluate(() => visualViewport.scale);
  assert.ok(scale > 1);
  return scale;
}

async function tabToNext(page) {
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => {
    const next = document.querySelector('[data-carousel-next]:focus');
    return next && next.getBoundingClientRect().bottom <= visualViewport.offsetTop + visualViewport.height;
  }, null, { timeout: 1500 });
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

for (const [reducedMotion, steps] of [['reduce', 8], ['no-preference', 8], ['no-preference', 9]]) {
  test(`Shift+Tab reveals the background control (${reducedMotion}, ${steps} pinch steps)`, async t => {
    const { page, touch } = await openCarousel(t, { viewport: { width: 812, height: 375 }, reducedMotion });
    await page.evaluate(() => document.fonts.ready);
    const active = page.locator('[data-carousel-card][aria-pressed="true"]');
    // Enter through the native tab order and let Chrome position the card before pinching.
    for (let i = 0; i < 25 && !await page.locator('[data-carousel-card]:focus').count(); i++)
      await page.keyboard.press('Tab');
    await page.waitForFunction(() => {
      const card = document.querySelector('[data-carousel-card]:focus');
      return card && card.getBoundingClientRect().bottom <= innerHeight + 1;
    }, null, { timeout: 1500 });
    const scale = await pinch(page, touch, steps, 406, 181);
    await tabToNext(page);
    await activateCard(page, 'Enter');
    await activateCard(page, 'ArrowLeft', 'project-simplejim');
    await assertVisible(active, scale, 'title');
    await page.keyboard.press('Shift+Tab');
    // Let the vertical focus scroll finish before measuring the horizontal clipping.
    await page.waitForFunction(() => {
      const box = document.querySelector('[data-matrix-toggle]:focus-visible')?.getBoundingClientRect();
      return box && Math.abs(box.top + box.height / 2 - visualViewport.offsetTop - visualViewport.height / 2) <= 1;
    }, null, { timeout: 1500 });
    const toggle = page.locator('[data-matrix-toggle]:focus-visible');
    const labels = ['Pause background', 'Resume background'];
    if (reducedMotion === 'reduce') labels.reverse();
    for (const label of labels) {
      const bounds = await toggle.evaluate(button => {
        const v = visualViewport, box = button.getBoundingClientRect(), style = getComputedStyle(button);
        return {
          label: button.textContent, scale: v.scale,
          ring: parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset),
          left: box.left - v.offsetLeft, right: v.offsetLeft + v.width - box.right,
          top: box.top - v.offsetTop, bottom: v.offsetTop + v.height - box.bottom,
        };
      });
      assert.equal(bounds.label, label);
      assert.equal(bounds.scale, scale);
      assert.ok(Math.min(bounds.left, bounds.right, bounds.top, bounds.bottom) >= bounds.ring, JSON.stringify(bounds));
      await page.keyboard.press('Space');
    }
    await page.keyboard.press('Tab');
    await waitForSettledCard(page, 'project-simplejim');
    await assertVisible(active, scale, 'title');
  });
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
  // Let Chrome pan to Next, then press Shift while the selected card is moving.
  await tabToNext(page);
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

for (const drag of [false, true]) {
  test(`releasing a ${drag ? 'drag after Home and Enter' : 'held press after Home'} keeps the keyboard selection`, async t => {
    const { page, x, y, selected } = await openCarousel(t, {
      viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, reducedMotion: 'no-preference',
    });
    await page.mouse.move(x, y);
    await page.mouse.down();
    if (drag) await page.mouse.move(x - 80, y, { steps: 3 });
    await page.keyboard.press('Home');
    if (drag) await page.keyboard.press('Enter');
    await page.mouse.up();
    assert.equal(await selected(), 'project-journal');
    await waitForSettledCard(page, 'project-journal');
    assert.equal(await page.locator('[data-dragging]').count(), 0);
  });
}

test('the first card opens the Journal in the same tab', async t => {
  const { page, selected } = await openCarousel(t);
  await servePair(page);
  await page.locator('[data-carousel-prev]').tap();
  assert.equal(await selected(), 'project-journal');
  assert.equal(await page.locator('[data-carousel-selection]').textContent(), 'Journal, project 1 of 3');
  await page.locator('#project-journal').getByRole('link', { name: 'Open the Journal' }).tap();
  await page.waitForURL(journal);
});

test('the Journal link works in the project list without JavaScript', async t => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  t.after(() => page.close());
  const site = process.env.TEST_SITE || 'http://localhost:4321';
  await page.goto(new URL('/projects/', site).href);
  assert.equal(await page.locator('[data-carousel-panel]:visible').count(), 3);
  await servePair(page);
  await page.locator('#project-journal').getByRole('link', { name: 'Open the Journal' }).click();
  await page.waitForURL(journal);
});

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
