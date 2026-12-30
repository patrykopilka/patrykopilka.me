// Chrome integration tests. See docs/validation.md for setup.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
after(async () => { await browser?.close(); });

async function openAbout(t, width, height, options = {}) {
  const page = await browser.newPage({ viewport: { width, height }, ...options });
  t.after(() => page.close());
  page.setDefaultTimeout(4000);
  await page.goto(new URL('/about/', process.env.TEST_SITE || 'http://localhost:4321').href);
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(await page.locator('.horizon').boundingBox(), { x: 0, y: 0, width, height });
  return page;
}

const atFooter = () => scrollY === document.documentElement.scrollHeight - innerHeight;
const atTop = () => scrollY === 0;

test('About holds isolated wheel steps and opens the footer on a sustained scroll', async t => {
  const page = await openAbout(t, 1440, 900);
  await page.mouse.move(280, 420);
  for (let i = 0; i < 2; i++) {
    await page.mouse.wheel(0, 160);
    await page.waitForTimeout(350);
    assert.ok(await page.evaluate(atTop));
  }
  // Chrome rounds the scroll offset to the bottom before the smooth scroll ends.
  await page.evaluate(() => {
    document.addEventListener('scrollend', () => { window.settled = true; }, { once: true });
  });
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 120);
  await page.waitForFunction(() => window.settled);
  assert.ok(await page.evaluate(atFooter));
  await page.mouse.wheel(0, -400);
  await page.waitForFunction(atTop);
});

test('About holds a short swipe and releases on a longer swipe', async t => {
  const page = await openAbout(t, 390, 844, { hasTouch: true, isMobile: true });
  const session = await page.context().newCDPSession(page);
  const touch = (type, y) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: y === undefined ? [] : [{ x: 130, y, id: 1 }],
  });
  for (const step of [8, 22]) {
    await touch('touchStart', 620);
    for (let i = 1; i <= 10; i++) await touch('touchMove', 620 - i * step);
    await touch('touchEnd');
    if (step === 8) {
      await page.waitForTimeout(350);
      assert.ok(await page.evaluate(atTop));
    } else {
      await page.waitForFunction(atFooter);
    }
  }
});

test('keyboard scrolling works and enlarged credit links stay visible on short screens', async t => {
  const page = await openAbout(t, 320, 320, { reducedMotion: 'reduce' });
  await page.keyboard.press('PageDown');
  await page.waitForFunction(atFooter);
  await page.keyboard.press('Home');
  await page.waitForFunction(atTop);
  // Enlarge the text before the page loads, as a visitor's browser would. Changing it
  // on a loaded page makes Chrome snap again and scroll away from the focused link.
  await page.addInitScript(() => {
    const style = document.createElement('style');
    style.textContent = 'html { font-size: 200% !important }';
    document.documentElement.append(style);
  });
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.credit').focus();
  for (const link of await page.locator('#logo-credit a, .site-footer a').all()) {
    const label = await link.textContent();
    await page.keyboard.press('Tab');
    // Chrome can scroll to the focused link a frame or more after the key press.
    await page.waitForFunction(node => {
      const { top, bottom } = node.getBoundingClientRect();
      return document.activeElement === node && top >= 0 && bottom <= innerHeight;
    }, await link.elementHandle()).catch(() => assert.fail(`${label} is not focused and visible`));
  }
});
