// Chrome integration tests. See docs/validation.md for setup.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { journal, servePair } = require('./journal-fixture.cjs');

let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome' }); });
after(async () => { await browser?.close(); });

async function openHome(t, width, height, {
  javaScriptEnabled = true, path = '/', colorScheme = 'light', reducedMotion = 'reduce',
} = {}) {
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: width < 1000,
    hasTouch: width < 1000, reducedMotion, javaScriptEnabled, colorScheme,
  });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  await page.goto(new URL(path, process.env.TEST_SITE || 'http://localhost:4321').href);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height * 2,
    'the hero and Orbital including the footer fill exactly two screens');
  if (path === '/') {
    const hero = await page.locator('.caustic').boundingBox();
    assert.deepEqual(hero, { x: 0, y: 0, width, height });
    assert.equal((await page.locator('#orbital').boundingBox()).y, height);
  }
  return page;
}

async function atScreen(page, top) {
  // Poll from Node since the page's animation-frame callbacks are disabled without JS.
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline && await page.evaluate(() => scrollY) !== top) {
    await page.waitForTimeout(30);
  }
  assert.equal(await page.evaluate(() => scrollY), top);
}

test('short wheel steps snap smoothly both ways and respect reduced motion', async t => {
  const page = await openHome(t, 1440, 900, { reducedMotion: 'no-preference' });
  await page.mouse.move(100, 300);
  await page.evaluate(() => {
    window.steps = [];
    window.addEventListener('scroll', () => window.steps.push(scrollY));
  });
  for (const [delta, top] of [[100, 900], [-100, 0]]) {
    await page.evaluate(() => { window.steps = []; });
    await page.mouse.wheel(0, delta);
    await page.waitForFunction(() => scrollY > innerHeight * .35 && scrollY < innerHeight * .65);
    const painted = await page.locator('#starfall').evaluate(canvas => {
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      return data.some((channel, index) => index % 4 === 3 && channel > 100);
    });
    assert.ok(painted, 'Starfall draws particles in both directions');
    await atScreen(page, top);
    assert.equal(await page.locator('#starfall').isVisible(), false);
    assert.ok(await page.evaluate(() => window.steps.some(y => y > 0 && y < innerHeight)));
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { window.steps = []; });
  await page.mouse.wheel(0, 80);
  await atScreen(page, 900);
  assert.ok(await page.evaluate(() => window.steps.every(y => y === 0 || y === innerHeight)));
  assert.equal(await page.locator('#starfall').isVisible(), false);
});

test('Back and Forward during Starfall restore the intended screen and focus', async t => {
  const page = await openHome(t, 1280, 800, { reducedMotion: 'no-preference', colorScheme: 'dark' });
  await page.locator('.caustic-scroll').click();
  await page.waitForFunction(() => scrollY > 240 && scrollY < 480);
  await page.goBack();
  await atScreen(page, 0);
  await page.waitForFunction(() => document.activeElement.id === 'hero');
  await page.goForward();
  await atScreen(page, 800);
  await page.waitForFunction(() => document.activeElement.id === 'orbital');
  assert.equal(await page.locator('#starfall').isVisible(), false);
  assert.equal(await page.locator('#orbital').evaluate(el => el.getBoundingClientRect().top), 0);
});

test('a short swipe between the two screens settles even without a fling', async t => {
  const page = await openHome(t, 390, 844, { reducedMotion: 'no-preference' });
  const session = await page.context().newCDPSession(page);
  const touch = (type, y) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: y === undefined ? [] : [{ x: 130, y, id: 1 }],
  });
  for (const [start, step, top] of [[610, -20, 844], [210, 20, 0]]) {
    await touch('touchStart', start);
    for (let i = 1; i <= 10; i++) await touch('touchMove', start + i * step);
    // Hold the finger still before lifting so momentum won't carry the page.
    await page.waitForTimeout(200);
    await touch('touchEnd');
    await atScreen(page, top);
  }
  // A collapsing browser toolbar changes viewport height under the finger.
  await touch('touchStart', 610);
  for (let i = 1; i <= 6; i++) await touch('touchMove', 610 - i * 20);
  await page.locator('#starfall').waitFor();
  await page.setViewportSize({ width: 390, height: 900 });
  await touch('touchMove', 445);
  await touch('touchEnd');
  await atScreen(page, 900);
  assert.equal(await page.locator('#starfall').isVisible(), false);
});

for (const [width, height] of [[320, 568], [568, 320], [1920, 540]]) {
  test(`hero text fits between the artwork and motion control at ${width}×${height}`, async t => {
    const page = await openHome(t, width, height);
    const link = page.locator('.caustic-scroll');
    assert.equal(await link.innerText(), 'BARE-METAL ARCHITECT & KERNEL HACKER\nComputer engineer · NJIT · IBM');
    const box = await link.boundingBox();
    const knot = await page.locator('.glass-knot').boundingBox();
    const motion = await page.locator('[data-caustic-motion]').boundingBox();
    assert.ok(box.y >= knot.y + knot.height && box.y + box.height <= height);
    assert.ok(box.x >= 0 && box.x + box.width <= motion.x);
  });
}

test('Orbital keeps the same title on reload and when visiting About', async t => {
  const page = await openHome(t, 390, 844, { path: '/#orbital' });
  const title = page.locator('[data-visit-title]');
  const chosen = await title.innerText();
  assert.equal(chosen, await page.evaluate(() => sessionStorage.getItem('visit-title')));
  await page.reload();
  assert.equal(await title.innerText(), chosen);
  await page.locator('[data-planet="earth"]').tap();
  await page.waitForURL('**/about/');
  assert.equal(await title.innerText(), chosen);
});

test('the longest title fits below the return arrow on a small screen', async t => {
  const page = await openHome(t, 320, 320, { path: '/#orbital' });
  const longest = 'Silicon Whisperer // Low-Level Systems';
  await page.evaluate(value => sessionStorage.setItem('visit-title', value), longest);
  await page.reload();
  await atScreen(page, 320);
  const title = page.locator('[data-visit-title]');
  assert.equal(await title.innerText(), longest);
  const box = await title.boundingBox();
  const arrow = await page.locator('.orbital-up').boundingBox();
  assert.ok(Math.abs(box.x + box.width / 2 - 160) < 1 && box.x >= 0);
  assert.ok(box.y >= arrow.y + arrow.height);
  for (const planet of await page.locator('.sphere').all()) {
    assert.ok(box.y + box.height <= (await planet.boundingBox()).y);
  }
});

test('Page Down and Page Up land on the two screens without scripting', async t => {
  const page = await openHome(t, 1440, 900, { javaScriptEnabled: false });
  await page.keyboard.press('PageDown');
  await atScreen(page, 900);
  await page.keyboard.press('PageUp');
  await atScreen(page, 0);
});

test('the Journal menu link works without JavaScript', async t => {
  const page = await openHome(t, 390, 844, { javaScriptEnabled: false });
  await servePair(page);
  const link = page.getByRole('navigation', { name: 'Explore' }).getByRole('link', { name: 'Journal' });
  assert.equal(await link.getAttribute('href'), journal);
  await link.tap();
  await page.waitForURL(journal);
});

for (const [width, height] of [[1440, 900], [390, 844], [844, 390], [568, 320]]) {
  test(`Tab from Caustic focuses the Journal planet and Enter opens it at ${width}×${height}`, async t => {
    const page = await openHome(t, width, height);
    await servePair(page);
    const planet = page.locator('[data-planet="neptune"]');
    assert.equal(await planet.getAttribute('href'), journal);
    for (let step = 0; step < 20; step++) {
      await page.keyboard.press('Tab');
      if (await planet.evaluate(node => node === document.activeElement)) break;
    }
    assert.ok(await planet.evaluate(node => node === document.activeElement));
    const box = await planet.boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= height, JSON.stringify(box));
    assert.equal(await page.locator('#reveal-card, .planet-link[aria-expanded]').count(), 0);
    await page.keyboard.press('Enter');
    await page.waitForURL(journal);
  });
}

for (const [name, path, width, height] of [
  ['Journal', journal, 1440, 900], ['Résumé', '/resume/', 390, 844],
  ['About', '/about/', 1440, 900], ['Projects', '/projects/', 568, 320],
]) {
  test(`${name} opens ${path} with one ${width < 1000 ? 'tap' : 'click'}`, async t => {
    const page = await openHome(t, width, height, { path: '/#orbital' });
    if (path === journal) await servePair(page);
    const planet = page.locator('#planet-group').getByRole('link', { name, exact: true });
    if (width < 1000) {
      await planet.tap();
    } else {
      await planet.hover();
      assert.equal(await page.locator('#reveal-card, .planet-link[aria-controls]').count(), 0);
      await planet.click();
    }
    await page.waitForURL(new URL(path, page.url()).href);
  });
}

test('Caustic and Orbital can be played and paused independently', async t => {
  const page = await openHome(t, 390, 844);
  const hero = page.locator('[data-caustic-motion]');
  const emblem = page.locator('.caustic-head img.emblem');
  const logo = () => emblem.evaluate(async img => {
    await img.decode();
    return img.getAttribute('src');
  });
  const orbit = page.locator('[data-liquid-orbit]');
  const state = () => Promise.all([hero, orbit].map(el => el.getAttribute('data-motion')));
  assert.deepEqual(await state(), ['paused', 'paused']);
  assert.equal(await logo(), '/images/trefoil-knot.png');
  await hero.tap();
  assert.equal(await logo(), '/images/trefoil-knot.webp');
  assert.deepEqual(await state(), ['running', 'paused']);
  await hero.tap();
  assert.equal(await logo(), '/images/trefoil-knot.png');
  await page.locator('.caustic-scroll').tap();
  assert.equal(await page.evaluate(() => scrollY), 844);
  await page.locator('#motion').tap();
  assert.deepEqual(await state(), ['paused', 'running']);
});

test('scroll arrows bounce independently and stay still with reduced motion', async t => {
  const page = await openHome(t, 1440, 900, { reducedMotion: 'no-preference' });
  const arrows = page.locator('.caustic-scroll svg, .orbital-up svg');
  const bouncing = () => arrows.evaluateAll(icons =>
    icons.map(icon => getComputedStyle(icon).animationName !== 'none'));
  const hero = page.locator('[data-caustic-motion]');
  assert.deepEqual(await bouncing(), [true, true]);
  await hero.click();
  assert.deepEqual(await bouncing(), [false, true]);
  await hero.click();
  await page.locator('#motion').click();
  assert.deepEqual(await bouncing(), [true, false]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.deepEqual(await bouncing(), [false, false]);
});

const frame = locator => locator.evaluate(canvas => canvas.toDataURL());

test('Stardust paints all four planets and their trails without the design gallery', async t => {
  const page = await openHome(t, 390, 844, { path: '/#orbital', colorScheme: 'dark' });
  await page.locator('#stage[data-core-rendered=true]').waitFor();
  assert.equal(await page.locator('#studies, #gallery, #planet-group .sphere img:visible').count(), 0);
  const layers = page.locator('#stage canvas#paths:visible, #planet-group .sphere canvas:visible');
  assert.equal(await layers.count(), 5);
  const painted = await layers.evaluateAll(canvases => canvases.every(canvas => {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    return data.some((channel, i) => i % 4 === 3 && channel > 0);
  }));
  assert.ok(painted, 'each Stardust layer is visible even with reduced motion');
});

test('a colony near the horizon leaves the grid and reappears on the black hole canvas', async t => {
  const { firefly } = await import('../src/scripts/life-colors.mjs');
  const page = await openHome(t, 1440, 900, { path: '/#orbital', colorScheme: 'dark' });
  const box = await page.locator('#stage[data-core-rendered=true] #core').boundingBox();
  // Outside the surprise button, inside the capture radius.
  const x = Math.round(box.x + box.width / 2 + 110), y = Math.round(box.y + box.height / 2);
  const check = onGrid => page.waitForFunction(({ x, y, birth, onGrid }) => {
    const hasCells = (selector, color) => {
      const canvas = document.querySelector(selector), rect = canvas.getBoundingClientRect();
      const cx = (x - rect.left) * canvas.width / rect.width;
      const cy = (y - rect.top) * canvas.height / rect.height;
      const { data } = canvas.getContext('2d').getImageData(cx - 10, cy - 10, 20, 20);
      const pixels = new DataView(data.buffer);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] && (color === undefined || (pixels.getUint32(i) >>> 8) === color)) return true;
      }
      return false;
    };
    return hasCells('[data-orbital-life]') === onGrid && (onGrid || hasCells('#core', birth));
  }, { x, y, onGrid, birth: parseInt(firefly.dark[0].slice(1), 16) });
  await page.mouse.click(x, y);
  await check(true);
  await page.locator('#motion').click();
  await check(false);
});

test('Orbital follows system colors and repaints Halo while paused', async t => {
  const page = await openHome(t, 1440, 900, { path: '/#orbital', colorScheme: 'dark' });
  const core = page.locator('#stage[data-core-rendered=true] canvas#core');
  await core.waitFor();
  assert.equal(await page.locator('#hole-picker').count(), 0);
  const background = () => page.locator('body.home-landing').evaluate(body => getComputedStyle(body).backgroundColor);
  assert.equal(await background(), 'rgb(0, 0, 0)');
  const dark = await frame(core);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.waitForFunction(last =>
    getComputedStyle(document.body).backgroundColor === 'rgb(255, 255, 255)' &&
    document.querySelector('#core').toDataURL() !== last, dark);
  assert.equal(await page.locator('#stage').getAttribute('data-motion'), 'paused');
});

test('Orbital uses Firefly without a picker and repaints paused cells on a system theme change', async t => {
  const { firefly } = await import('../src/scripts/life-colors.mjs');
  const page = await openHome(t, 1440, 900, { path: '/#orbital', colorScheme: 'dark' });
  const life = page.locator('[data-orbital-life]');
  assert.equal(await page.locator('#life-colors, [data-life-colors]').count(), 0);
  const checkColors = async palette => {
    const colors = await life.evaluate(canvas => {
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const pixels = new DataView(data.buffer);
      const visible = new Set();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3]) visible.add(pixels.getUint32(i) >>> 8);
      }
      return [...visible].map(rgb => '#' + rgb.toString(16).padStart(6, '0'));
    });
    assert.ok(colors.length > 1, 'reduced motion starts with multiple cell ages');
    for (const color of colors) assert.ok(palette.includes(color), color);
  };
  await checkColors(firefly.dark);
  const dark = await frame(life);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.waitForFunction(last => document.querySelector('[data-orbital-life]').toDataURL() !== last, dark);
  await checkColors(firefly.light);
  assert.equal(await page.locator('#stage').getAttribute('data-motion'), 'paused');
});

for (const [width, height] of [[1440, 900], [390, 844], [320, 640]]) {
  test(`Orbital grows Life at the pointer and pauses both canvases at ${width}×${height}`, async t => {
    const page = await openHome(t, width, height, { path: '/#orbital' });
    const life = page.locator('#main canvas[data-orbital-life]');
    const stage = page.locator('#stage[data-core-rendered=true]');
    const core = stage.locator('#core');
    const scene = page.locator('#orbital');
    const bounds = await scene.boundingBox();
    assert.equal(bounds.y, 0);
    const footer = await page.locator('.site-footer--home').boundingBox();
    assert.equal(bounds.height, footer.y);
    assert.equal(footer.y + footer.height, height);
    assert.equal(await page.locator('main nav, .console-header, .orbit-path, .home-heading, #seed-life').count(), 0);
    assert.equal(await stage.getAttribute('data-motion'), 'paused');
    assert.equal((await life.boundingBox()).width, width);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    const before = await frame(life);
    await page.locator('.orbital-up').click();
    await page.locator('.caustic-scroll').click();
    assert.ok(await frame(life) === before, 'navigation links must not seed cells');

    const box = await stage.boundingBox();
    const point = { x: Math.round(width * .12), y: box.y + box.height / 2 };
    const patch = () => life.evaluate((canvas, { x, y }) => {
      const rect = canvas.getBoundingClientRect();
      const cx = (x - rect.left) * canvas.width / rect.width;
      const cy = (y - rect.top) * canvas.height / rect.height;
      return canvas.getContext('2d').getImageData(cx - 20, cy - 20, 40, 40).data.toString();
    }, point);
    const original = await patch();
    if (width < 1000) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
    assert.ok(await patch() !== original, 'cells appeared at the chosen spot');

    const motion = page.locator('#motion');
    const still = [await frame(core), await frame(life)];
    await motion.click();
    await page.waitForFunction(([halo, board]) =>
      document.querySelector('#core').toDataURL() !== halo &&
      document.querySelector('[data-orbital-life]').toDataURL() !== board, still, { polling: 100 });
    await motion.click();
    assert.equal(await stage.getAttribute('data-motion'), 'paused');
    const paused = [await frame(core), await frame(life)];
    await page.waitForTimeout(600);
    assert.ok(await frame(core) === paused[0] && await frame(life) === paused[1]);
  });
}

test('the centered up arrow scrolls smoothly back to the hero', async t => {
  const page = await openHome(t, 1440, 900, { reducedMotion: 'no-preference' });
  await page.locator('.caustic-scroll').click();
  await atScreen(page, 900);
  const up = page.getByRole('link', { name: 'Back to the top' });
  const box = await up.boundingBox();
  assert.equal(box.x + box.width / 2, 720);
  assert.ok(box.y >= 0 && box.y < 50 && box.width >= 44 && box.height >= 44);
  await up.click();
  await page.waitForFunction(() => scrollY > 0 && scrollY < innerHeight);
  await atScreen(page, 0);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'hero');
});

test('both arrows and the planets work without scripting', async t => {
  const page = await openHome(t, 390, 844, { javaScriptEnabled: false });
  await page.locator('.caustic-scroll').tap();
  await page.waitForURL('**/#orbital');
  assert.equal((await page.locator('#orbital').boundingBox()).y, 0);
  await page.locator('#orbital a[href="#hero"]').tap();
  await page.waitForURL('**/#hero');
  await atScreen(page, 0);
  await page.locator('.caustic-scroll').tap();
  assert.equal(await page.locator('.planet-link:visible').count(), 4);
  const fallback = page.locator('.planet-link .sphere img:visible');
  assert.equal(await fallback.count(), 4);
  assert.ok(await fallback.evaluateAll(images => images.every(img => img.naturalWidth > 0)));
  await page.locator('[data-planet="earth"]').tap();
  await page.waitForURL('**/about/');
});
