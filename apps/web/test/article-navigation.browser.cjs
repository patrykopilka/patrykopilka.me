// Opt-in Chrome tests. TEST_SITE must serve both published articles.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

const site = process.env.TEST_SITE || 'http://localhost:4321';
const companion = 'practical-companion-pcie-and-s390x-boundaries';
let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
after(async () => { await browser?.close(); });

async function articlePage(t) {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference',
  });
  t.after(() => page.close());
  return page;
}

// A momentary match during Chrome's native fragment scroll can be misleading.
// Wait for both scroll positions to stop changing before checking the result.
async function waitForScroll(page) {
  await page.evaluate(async () => {
    const nav = document.querySelector('.contents nav');
    for (let i = 0; i < 30; i++) {
      const y = scrollY, top = nav.scrollTop;
      await new Promise(resolve => setTimeout(resolve, 120));
      if (y === scrollY && top === nav.scrollTop) return;
    }
    throw new Error('Article and contents scroll positions did not settle');
  });
}

async function openWithSlowFonts(page, slug, id, whileLoading) {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/*.woff2', async route => {
    await pending;
    await route.continue();
  });
  try {
    await page.goto(new URL(`/blog/${slug}/#${id}`, site).href, { waitUntil: 'domcontentloaded' });
    // Let Chrome start its fragment navigation using fallback font metrics.
    await page.waitForFunction(() => scrollY > 100 && document.fonts.status === 'loading',
      null, { timeout: 3000 });
    await whileLoading?.();
  } finally {
    release();
  }
  await page.waitForLoadState('load');
  assert.ok(await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some(font => font.status === 'loaded');
  }), 'No web fonts loaded');
  await waitForScroll(page);
}

async function assertInPanel(link) {
  const bounds = await link.evaluate(link => {
    const panel = link.closest('nav').getBoundingClientRect();
    const row = link.getBoundingClientRect();
    return {
      hash: link.hash, height: row.height,
      top: row.top - Math.max(0, panel.top),
      bottom: Math.min(innerHeight, panel.bottom) - row.bottom,
    };
  });
  assert.ok(bounds.height > 0 && bounds.top >= -1 && bounds.bottom >= -1,
    `Clipped contents link ${JSON.stringify(bounds)}`);
}

async function assertCurrent(page, id) {
  const nav = page.locator('.contents nav');
  for (const selector of ['a.current', 'a[aria-current="location"]']) {
    assert.deepEqual(await nav.locator(selector).evaluateAll(links => links.map(a => a.hash)), ['#' + id]);
  }
  await assertInPanel(nav.locator('a.current'));
}

async function assertLanding(page, id) {
  const landing = await page.evaluate(() => {
    const target = document.querySelector(':target');
    const root = document.documentElement;
    const top = target.getBoundingClientRect().top;
    const offset = parseFloat(getComputedStyle(root).scrollPaddingTop)
      + parseFloat(getComputedStyle(target).scrollMarginTop);
    // Chrome can run out of scroll range at the final s390x heading.
    const expected = Math.max(offset, top + scrollY - (root.scrollHeight - innerHeight));
    return { id: target.id, top, expected };
  });
  assert.equal(landing.id, id);
  assert.ok(Math.abs(landing.top - landing.expected) <= 1, JSON.stringify(landing));
  await assertCurrent(page, id);
}

for (const [slug, id] of [
  ['endianness', 'byte-lab'],
  ['endianness', companion],
  ['s390-linux-kernel', '07-when-it-breaks'],
]) {
  test(`a direct link to #${id} stays aligned and visible after fonts load`, async t => {
    const page = await articlePage(t);
    await openWithSlowFonts(page, slug, id);
    await assertLanding(page, id);
  });
}

test('smooth scrolling waits for fonts and respects reduced motion', async t => {
  const page = await articlePage(t);
  const behavior = () => page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
  await openWithSlowFonts(page, 'endianness', 'byte-lab', async () => {
    assert.equal(await behavior(), 'auto');
  });
  assert.equal(await behavior(), 'smooth');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await behavior(), 'auto');
});

test('moving the contents pane does not interrupt a long native fragment scroll', async t => {
  const page = await articlePage(t);
  await page.goto(new URL('/blog/endianness/', site).href);
  await page.evaluate(() => document.fonts.ready);
  await page.locator(`.contents a[href="#${companion}"]`).click();
  await page.waitForFunction(() => document.querySelector('.contents a.current'), null, { timeout: 3000 });
  await waitForScroll(page);
  await assertLanding(page, companion);
});

test('scrolling away from an initial fragment before fonts load keeps the reader in control', async t => {
  const page = await articlePage(t);
  await openWithSlowFonts(page, 'endianness', 'byte-lab', async () => {
    await waitForScroll(page);
    await page.mouse.move(1250, 400);
    await page.mouse.wheel(0, -10000);
    await page.waitForFunction(() => scrollY === 0, null, { timeout: 2000 });
  });
  assert.equal(await page.evaluate(() => scrollY), 0);
  assert.equal(await page.locator('.contents a.current, .contents a[aria-current]').count(), 0);
});

async function wheelIntoSection(page, id) {
  // Scroll into the section, away from its normal fragment landing position.
  const { delta, expected } = await page.evaluate(id => {
    const delta = Math.round(document.getElementById(id).getBoundingClientRect().top + 125);
    return { delta, expected: scrollY + delta };
  }, id);
  await page.mouse.move(1250, 400);
  await page.mouse.wheel(0, delta);
  // Chrome may return from mouse.wheel before the scroll event reaches the page.
  await page.waitForFunction(y => scrollY === y, expected, { timeout: 3000 });
  await waitForScroll(page);
  assert.equal(await page.evaluate(() => scrollY), expected);
  return expected;
}

test('wheel scrolling reveals the current entry in both directions without moving focus or the page further', async t => {
  const page = await articlePage(t);
  await page.goto(new URL('/blog/endianness/', site).href);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#hex-input').evaluate(input => input.focus({ preventScroll: true }));
  for (const id of [companion, 'byte-lab']) {
    await wheelIntoSection(page, id);
    assert.equal(await page.evaluate(() => location.hash), '');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'hex-input');
    await assertCurrent(page, id);
  }
});

test('the focused contents link stays visible until focus leaves the panel', async t => {
  const page = await articlePage(t);
  await page.goto(new URL('/blog/endianness/#byte-lab', site).href);
  await page.evaluate(() => document.fonts.ready);
  await waitForScroll(page);
  const links = page.locator('.contents nav a');
  await links.first().focus();
  await page.keyboard.press('Tab');
  const y = await wheelIntoSection(page, companion);
  assert.ok(await links.nth(1).evaluate(a => a === document.activeElement));
  await assertInPanel(links.nth(1));
  assert.equal(await page.locator('.contents a.current').getAttribute('href'), '#' + companion);

  await page.mouse.click(1250, 400); // Blank margin outside the panel.
  await waitForScroll(page);
  assert.equal(await page.evaluate(() => scrollY), y);
  await assertCurrent(page, companion);
});

for (const javaScriptEnabled of [true, false]) {
  test(`s390x figures work at phone width with scripting ${javaScriptEnabled ? 'on' : 'off'}`, async t => {
    const page = await browser.newPage({
      viewport: { width: 360, height: 760 }, reducedMotion: 'reduce', javaScriptEnabled,
    });
    t.after(() => page.close());
    await page.goto(new URL('/blog/s390-linux-kernel/', site).href);
    await page.evaluate(() => document.fonts.ready);

    const steps = page.locator('#psw-steps li:visible');
    const next = page.locator('#s390-lowcore [data-next]');
    const back = page.locator('#s390-lowcore [data-back]');
    const input = page.locator('#dat-address');
    const walker = page.locator('#s390-dat-indices');
    assert.equal(await steps.count(), javaScriptEnabled ? 1 : 5);
    assert.equal(await next.isVisible(), javaScriptEnabled);
    assert.equal(await input.isEditable(), javaScriptEnabled);
    assert.equal(await input.inputValue(), '0x0000000080123456');
    assert.deepEqual(await walker.locator('.machine').first().locator('dd b').allTextContents(),
      ['0x0', '0x0', '0x1', '0x1', '0x23', '0x456']);
    assert.equal(await walker.locator('button:visible').count(), javaScriptEnabled ? 3 : 0);

    if (javaScriptEnabled) {
      assert.ok(await back.isDisabled());
      await next.press('Enter');
      assert.equal(await page.locator('#s390-lowcore [data-count]').textContent(), '2 of 5');
      await back.press('Enter');
      for (let i = 0; i < 4; i++) await next.press('Space');
      assert.match(await steps.innerText(), /r2 = 4096/);
      await next.press('Enter');
      assert.ok(await back.isDisabled());

      await walker.locator('button').nth(1).press('Enter');
      assert.match(await walker.locator('.note').first().textContent(), /4 table lookups/);
      await input.fill('xyz');
      assert.equal(await input.getAttribute('aria-invalid'), 'true');
      assert.ok(await walker.locator('#dat-error').isVisible());
      await walker.locator('button').last().click();
      assert.ok(await walker.locator('#dat-error').isHidden());
      assert.match(await walker.locator('.note').first().textContent(), /5 table lookups/);
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  });
}
