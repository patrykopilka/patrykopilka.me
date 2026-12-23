import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import ts from "typescript";
const output = ts.transpileModule(readFileSync(new URL("../src/scripts/project-carousel.ts", import.meta.url), "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const sandbox = { exports: {} };
vm.runInNewContext(output, sandbox);
const { carouselGeometry, carouselWheel } = sandbox.exports;

test("active portrait stands upright above neighbors that fan from upper left to lower right", () => {
  const center = carouselGeometry(0);
  assert.deepEqual({ ...center }, { x:0, y:0, rotation:0, size:1, alpha:1, layer:500 });
  const left = carouselGeometry(-1);
  const right = carouselGeometry(1);
  assert.deepEqual([left.x, left.y, left.rotation], [-87, -20, -12.5]);
  assert.deepEqual([right.x, right.y, right.rotation], [87, 20, 12.5]);
  assert.ok(left.alpha < center.alpha && right.alpha < center.alpha);
  assert.ok(left.layer < center.layer && right.layer < center.layer);
  assert.ok(carouselGeometry(2).alpha < right.alpha);
});

test("partials shift continuously during horizontal drag or wheel", () => {
  let last = -Infinity;
  for (const offset of [-1, -.87, -.43, 0, .34, .53, .95, 1]) {
    const value = carouselGeometry(offset);
    assert.ok(value.x > last);
    assert.ok(value.x === 87 * offset && value.y === 20 * offset);
    assert.ok(value.size > .68 && value.alpha > .27);
    last = value.x;
  }
});

test("wheel consumes only while moving toward an available slot", () => {
  for (const [position, delta, next, consume] of [
    [0, -.6, 0, false], [2, .6, 2, false], [1, .35, 1.35, true],
    [1, -.3, .7, true], [.6, -1, 0, true], [1.6, 1, 2, true], [1, 0, 1, false],
  ]) {
    assert.deepEqual({ ...carouselWheel(position, delta, 3) }, { next, consume });
  }
});

function gestureFixture() {
  class Node {
    listeners = new Map();
    attributes = new Map();
    dataset = {};
    style = { setProperty() {} };
    offsetWidth = 200;
    addEventListener(name, listener, options) {
      if (name === 'touchmove') assert.equal(options?.passive, false);
      this.listeners.set(name, listener);
    }
    setAttribute(name, value) { this.attributes.set(name, value); }
    emit(name, values = {}) { this.listeners.get(name)?.({ target: this, ...values }); }
    contains() { return false; }
    focus() { sandbox.document.activeElement = this; }
  }
  const root = new Node();
  const stage = new Node();
  const count = new Node();
  stage.top = -238;
  stage.getBoundingClientRect = () => ({ top: stage.top });
  stage.captured = null;
  stage.setPointerCapture = id => { stage.captured = id; };
  stage.hasPointerCapture = id => stage.captured === id;
  stage.releasePointerCapture = () => { stage.captured = null; };
  const cards = Array.from({ length: 3 }, () =>
    Object.assign(new Node(), { offsetTop: 74, offsetHeight: 307 }));
  stage.contains = item => cards.includes(item);
  const panels = cards.map((_, i) => {
    const panel = new Node();
    panel.querySelector = () => ({ textContent: "Project " + i });
    return panel;
  });
  const selection = new Node();
  const nodes = {
    '[data-carousel-stage]': stage, '[data-carousel-count]': count, '[data-carousel-selection]': selection,
    '[data-carousel-controls]': new Node(), '[data-carousel-prev]': new Node(), '[data-carousel-next]': new Node(),
  };
  root.dataset.initialIndex = '1';
  root.querySelector = selector => nodes[selector];
  root.querySelectorAll = selector => selector === '[data-carousel-card]' ? cards : panels;
  const document = new Node();
  document.activeElement = null;
  const frames = [];
  Object.assign(sandbox, {
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    requestAnimationFrame: callback => frames.push(callback),
    window: {
      innerHeight: 390,
      scrollBy({ top, behavior }) {
        assert.equal(behavior, 'instant');
        stage.top -= top;
      },
    },
    document, clearTimeout,
  });
  sandbox.exports.setupProjectCarousel(root);
  return {
    root, stage, count, cards, nodes, selection, document,
    paint() { frames.splice(0).forEach(callback => callback()); },
    touchMove(clientX, clientY, fingers = 1, cancelable = true) {
      let prevented = false;
      const touches = Array(fingers).fill({ clientX, clientY });
      stage.emit('touchmove', { touches, cancelable, preventDefault() { prevented = true; } });
      return prevented;
    },
    event(type, x, y, target = stage) {
      const event = { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true, button: 0, target };
      if (type === 'pointerdown') document.emit(type, event);
      stage.emit(type, event);
    },
  };
}

test("keyboard activation reveals the focused card without moving the page on a pointer click", () => {
  for (const [control, index] of [['prev', 0], ['next', 2]]) {
    for (const detail of [0, 1]) {
      const f = gestureFixture();
      const button = f.nodes[`[data-carousel-${control}]`];
      const card = f.cards[index];
      button.focus();
      button.emit('click', { detail });
      f.paint();
      assert.equal(f.document.activeElement, card);
      if (detail === 1) assert.equal(f.stage.top, -238);
      else {
        const top = f.stage.top + card.offsetTop;
        assert.ok(top >= 0 && top + card.offsetHeight <= sandbox.window.innerHeight);
      }
    }
  }
});

test("focus scrolling uses the visible part of a pinched page and preserves pointer placement", () => {
  for (const height of [331.5, 78]) {
    for (const detail of [0, 1]) {
      const f = gestureFixture();
      const viewport = { scale: 390 / height, height, width: 844 * height / 390, offsetTop: 20 };
      f.cards[2].querySelector = () => ({ offsetWidth: 170 });
      f.stage.style.scrollMarginInlineStart = '0px';
      sandbox.window.visualViewport = viewport;
      let panned = false;
      f.stage.scrollIntoView = ({ inline, behavior }) => {
        assert.equal(inline, 'center');
        assert.equal(behavior, 'instant');
        assert.equal(parseFloat(f.stage.style.scrollMarginInlineStart) > 0, viewport.width < 170);
        panned = true;
        viewport.offsetTop = 390 - height; // Panning can also move the visual viewport vertically.
      };
      const next = f.nodes['[data-carousel-next]'];
      next.focus();
      next.emit('click', { detail });
      f.paint();
      assert.equal(panned, detail === 0);
      assert.equal(f.stage.style.scrollMarginInlineStart, '0px');
      if (detail === 1) assert.equal(f.stage.top, -238);
      else {
        const card = f.cards[2];
        const top = f.stage.top + card.offsetTop - viewport.offsetTop;
        if (card.offsetHeight <= height) assert.ok(top >= 0 && top + card.offsetHeight <= height);
        else assert.equal(top + card.offsetHeight, height);
      }
    }
  }
});

test("focus scrolling uses the latest Tab scroll position and stops if focus moves on", () => {
  for (const moved of [false, true]) {
    const f = gestureFixture();
    const next = f.nodes['[data-carousel-next]'];
    next.focus();
    next.emit('click', { detail: 0 });
    assert.equal(f.document.activeElement, f.cards[2]);
    f.stage.top -= 40; // A pending smooth scroll advances before the next frame.
    if (moved) f.nodes['[data-carousel-prev]'].focus();
    f.paint();
    if (moved) assert.equal(f.stage.top, -278);
    else assert.ok(f.stage.top + f.cards[2].offsetTop >= 0);
  }
});

test("a card losing implicit touch capture to the stage does not cancel a swipe", () => {
  for (const [end, label] of [[82, '03 / 03'], [258, '01 / 03']]) {
    const f = gestureFixture();
    f.event('pointerdown', 170, 100, f.cards[1]);
    f.event('pointermove', end > 170 ? 185 : 155, 103, f.cards[1]);
    assert.equal(f.stage.captured, 7);
    f.event('lostpointercapture', 155, 103, f.cards[1]); // bubbles from the former implicit owner
    f.event('pointermove', end, 104);
    f.event('pointerup', end, 104);
    assert.equal(f.count.textContent, label);
    assert.equal(f.stage.captured, null);
    assert.equal('dragging' in f.root.dataset, false);
    f.cards[1].emit('click'); // trailing click must not undo the swipe
    assert.equal(f.count.textContent, label);
  }
});

test("a true loss of stage capture cancels without changing selection", () => {
  const f = gestureFixture();
  f.event('pointerdown', 170, 100, f.cards[1]);
  f.event('pointermove', 120, 102, f.cards[1]);
  f.stage.captured = null;
  f.event('lostpointercapture', 120, 102);
  f.event('pointerup', 80, 102);
  assert.equal(f.count.textContent, '02 / 03');
  assert.equal('dragging' in f.root.dataset, false);
});

test("vertical touch movement is left to the browser, and a subsequent swipe still works", () => {
  const f = gestureFixture();
  f.event('pointerdown', 170, 100, f.cards[1]);
  f.event('pointermove', 165, 128, f.cards[1]);
  assert.equal(f.touchMove(165, 128), false);
  f.event('pointercancel', 165, 128);
  assert.equal(f.stage.captured, null);
  assert.equal(f.count.textContent, '02 / 03');
  f.event('pointerdown', 170, 100, f.cards[1]);
  f.event('pointermove', 80, 101, f.cards[1]);
  f.event('pointerup', 80, 101);
  assert.equal(f.count.textContent, '03 / 03');
});

test("a horizontal swipe prevents native fling only during a cancelable single-touch drag", () => {
  const f = gestureFixture();
  f.event('pointerdown', 235, 100, f.cards[1]);
  f.event('pointermove', 231, 102, f.cards[1]);
  assert.equal(f.touchMove(231, 102), false, 'leave a tentative tap alone');
  f.event('pointermove', 110, 100, f.cards[1]);
  assert.equal(f.touchMove(110, 100), true, 'Chrome would consume the following tap to stop a fling');
  assert.equal(f.touchMove(110, 100, 1, false), false);
  assert.equal(f.touchMove(110, 100, 2), false);
  f.event('pointerup', 110, 100);
  assert.equal(f.touchMove(110, 100), false);
  assert.equal(f.count.textContent, '03 / 03');
  f.event('pointerdown', 40, 100, f.cards[1]);
  f.event('pointerup', 40, 100, f.cards[1]);
  f.cards[1].emit('click', { detail: 1 });
  assert.equal(f.count.textContent, '02 / 03');
});

test("an initial sideways nudge does not block the first vertical touchmove", () => {
  const f = gestureFixture();
  f.event('pointerdown', 195, 555, f.cards[1]);
  f.event('pointermove', 207, 555);
  assert.equal(f.stage.captured, 7);
  f.event('pointermove', 208, 535);
  assert.equal(f.touchMove(208, 535), false);
  f.event('pointercancel', 208, 535);
  assert.equal(f.count.textContent, '02 / 03');
});

test("a second touch cancels even a captured drag without waiting for pointercancel", () => {
  for (const dragging of [false, true]) {
    const f = gestureFixture();
    f.event('pointerdown', 200, 100, f.cards[1]);
    if (dragging) f.event('pointermove', 160, 100);
    // The other finger can land outside the carousel. Chrome may then send
    // ordinary pointerup events with coordinates changed by the page zoom.
    f.document.emit('pointerdown', { pointerId: 8, pointerType: 'touch', isPrimary: false });
    assert.equal(f.stage.captured, null);
    assert.equal('dragging' in f.root.dataset, false);
    f.event('pointermove', 64, 100);
    assert.equal(f.touchMove(64, 100), false);
    f.event('pointerup', 64, 100);
    f.cards[0].emit('click', { detail: 1 });
    assert.equal(f.count.textContent, '02 / 03');
    assert.equal(f.selection.textContent, undefined);
    f.event('pointerdown', 200, 100, f.cards[1]);
    f.event('pointermove', 100, 100);
    f.event('pointerup', 100, 100);
    assert.equal(f.count.textContent, '03 / 03');
  }
});

test("a tap can select by click without switching into drag mode", () => {
  const f = gestureFixture();
  f.event('pointerdown', 170, 100, f.cards[0]);
  f.event('pointerup', 170, 100, f.cards[0]);
  f.cards[0].emit('click');
  assert.equal(f.count.textContent, '01 / 03');
  assert.equal(f.stage.captured, null);
});

test("only the selected card is in the tab order and project changes are announced by name", () => {
  const f = gestureFixture();
  assert.deepEqual(f.cards.map(card => card.tabIndex), [-1, 0, -1]);
  assert.equal(sandbox.document.activeElement, null);
  f.cards[1].focus();
  f.event('pointerdown', 170, 100, f.cards[1]);
  f.event('pointermove', 80, 100);
  f.event('pointerup', 80, 100);
  assert.deepEqual(f.cards.map(card => card.tabIndex), [-1, -1, 0]);
  assert.equal(sandbox.document.activeElement, f.cards[2]);
  assert.equal(f.selection.textContent, "Project 2, project 3 of 3");
  f.nodes['[data-carousel-prev]'].focus();
  f.nodes['[data-carousel-prev]'].emit('click');
  assert.equal(sandbox.document.activeElement, f.nodes['[data-carousel-prev]']);
  f.nodes['[data-carousel-prev]'].emit('click');
  assert.equal(sandbox.document.activeElement, f.cards[0]);
});

test("drag suppression ends on a new tap and never suppresses keyboard activation", () => {
  for (const keyboard of [true, false]) {
    const f = gestureFixture();
    f.event('pointerdown', 170, 100, f.cards[1]);
    f.event('pointermove', 80, 100);
    f.event('pointerup', 80, 100);
    f.cards[1].emit('click', { detail: 1 });
    assert.equal(f.count.textContent, '03 / 03');
    if (!keyboard) {
      f.event('pointerdown', 70, 100, f.cards[1]);
      f.event('pointerup', 70, 100, f.cards[1]);
    }
    f.cards[1].emit('click', { detail: keyboard ? 0 : 1 });
    assert.equal(f.count.textContent, '02 / 03');
  }
});
