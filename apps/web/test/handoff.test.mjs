import test from "node:test";
import assert from "node:assert/strict";
import { arrival } from "../src/scripts/handoff.mjs";
import { handoff, hold } from "../src/scripts/wormhole.mjs";
import { colors } from "../src/scripts/planet-flight.mjs";

const journal = "https://journal.example";
const site = "https://portfolio.example";
const png = "data:image/png;base64,AA==";
const base = { time: 5000, w: 1440, h: 900 };
const frames = [
  ["planet-signature", { ...base, href: journal + "/", scene: png, globe: png, x: 123, y: 320, size: 80 }, journal],
  ["black-hole-flight", { ...base, path: "/", p: handoff, frame: "data:image/jpeg;base64,AA==" }, journal],
  ["planet-reprise", { ...base, x: 5, y: 40, plane: png, scale: 1.4, width: 400, height: 120 }, site],
];

for (const [key, frame, target] of frames) {
  test(key + " accepts only its own direction and a fresh frame", () => {
    const valid = arrival(key, { ...frame, html: "<div>" }, target, journal, 5001);
    assert.ok(valid);
    assert.ok(!("html" in valid));
    assert.equal(arrival(key, frame, target === site ? journal : site, journal, 5001), undefined);
    for (const changes of [{ time: 9000 }, { time: 100 }, { time: NaN }, { w: 0 }, { h: "900" }]) {
      assert.equal(arrival(key, { ...frame, ...changes }, target, journal, 5001), undefined);
    }
    assert.equal(arrival("unrelated", frame, target, journal, 5001), undefined);
  });
}

test("only the Journal cover and its own planet can receive a flight", () => {
  const read = (index, extra) => {
    const [key, trip, target] = frames[index];
    return arrival(key, { ...trip, ...extra }, target, journal, 5001);
  };
  assert.equal(read(0, {}).color, colors.neptune);
  assert.equal(read(0, { href: journal + "/other/" }), undefined);
  assert.equal(read(0, { globe: "https://example.org/sprite" }), undefined);
  assert.equal(read(1, { p: hold }).p, hold);
  assert.equal(read(1, { p: hold + .1 }), undefined);
  assert.equal(read(1, { path: "/other/" }), undefined);
  assert.equal(read(2, { from: site }).from, journal + "/");
  assert.equal(read(2, { plane: "data:image/svg+xml;base64,AA==" }), undefined);
});
