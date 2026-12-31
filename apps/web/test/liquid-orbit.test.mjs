import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {stepMass} from '../src/scripts/liquid-orbit/weight.mjs';
import test from 'node:test';
import { orbitBounds, orbitClearance } from '../src/scripts/liquid-orbit/geometry.mjs';
import { chooseJourney } from '../src/scripts/liquid-orbit/journeys.mjs';
import { destinationsFor } from '../src/scripts/liquid-orbit/destinations.mjs';
import { capture, flight, drawInfall } from '../src/scripts/liquid-orbit/gravity.mjs';

test('the well absorbs cells inside the horizon and launches only those in its annulus', () => {
  // At a pitch of 12, each square's center is 5 pixels from its top-left corner.
  const well = { x: 41, y: 41, dx: 12, dy: 12, radius: 12, reach: 25 };
  const board = new Uint8Array(49), ages = new Uint8Array(49), falling = [];
  // Center, horizon, annulus, diagonal outside the circle, far outside.
  for (const i of [24, 25, 26, 8, 48]) { board[i] = 1; ages[i] = 3; }
  capture(board, ages, 7, well, 5, falling);
  const remaining = new Uint8Array(49);
  remaining[8] = remaining[48] = 1;
  assert.deepEqual(board, remaining);
  assert.deepEqual(ages, remaining.map(cell => cell * 3));
  assert.equal(falling.length, 1);
  const [cell] = falling;
  assert.equal(cell.time, 5);
  assert.equal(cell.shade, 2);
  assert.ok(cell.duration > 0);
  const start = flight(cell, 0), mid = flight(cell, .5), end = flight(cell, 1);
  assert.deepEqual([start.x, start.y], [2, 0]);
  const distance = Math.hypot(mid.x, mid.y);
  assert.ok(distance > 1 && distance < 2 && mid.angle > start.angle && end.angle > mid.angle);
  assert.ok(Math.abs(Math.hypot(end.x, end.y) - 1) < 1e-9);
});

test('a crowded well consumes cells even after reaching the flight cap', () => {
  const board = new Uint8Array(17 * 17).fill(1), ages = board.slice(), falling = [];
  capture(board, ages, 17, { x: 101, y: 101, dx: 12, dy: 12, radius: 12, reach: 140 }, 0, falling);
  assert.equal(falling.length, 160);
  assert.ok(!board.some(Boolean) && !ages.some(Boolean));
});

test('infall stops drawing a square and its echoes when it reaches the horizon', () => {
  let draws = 0;
  const ctx = { save() {}, restore() {}, translate() {}, rotate() {}, fillRect() { draws++; } };
  const well = { width: 100, height: 100, radius: 12, dx: 6 };
  const falling = [{ start: 2, angle: 0, time: 3, duration: 2, shade: 1 }];
  drawInfall(ctx, falling, well, 4, []);
  assert.ok(draws > 0);
  draws = 0;
  drawInfall(ctx, falling, well, 5, []);
  assert.equal(draws, 0);
  assert.equal(falling.length, 0);
});

test('Wormhole draws once from the portfolio sections and the Journal', () => {
  const paths = ['/about/', 'https://journal.patrykopilka.me/', '/projects/', '/resume/'];
  for (const [i, path] of paths.entries()) {
    let calls = 0;
    assert.equal(chooseJourney(() => { calls++; return (i + .5) / paths.length; }, paths), path);
    assert.equal(calls, 1);
  }
  assert.equal(chooseJourney(() => 1, paths), paths.at(-1));
  assert.equal(chooseJourney(() => 0, []), null);
});

test('planet links use native navigation and the center controls its own motion', () => {
const ids=new Map(), queue=new Map();let timer=0, raf, now=100, observed=0, layout, navigation, intersection;
class Element {
 constructor(){this.listeners={};this.attrs={};this.dataset={};this.style={setProperty(){}};this.hidden=true;this.clientWidth=900;this.clientHeight=470;this.offsetWidth=80;this.offsetHeight=80;}
 addEventListener(k,v){this.listeners[k]=v;}
 emit(k,v={}){this.listeners[k]?.({button:0,preventDefault(){},...v});}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this.attrs[k];}
 querySelector(){return this;}
 querySelectorAll(){return planets;}
 getBoundingClientRect(){return{width:500,height:400};}
 getContext(){return{setTransform(){},clearRect(){}};}
}
const el=id=>{if(!ids.has(id))ids.set(id,new Element);return ids.get(id);};
const planets=Array.from({length:4},()=>new Element),stage=el('stage'),trigger=el('black-hole-trigger'),pref=new Element;pref.matches=false;
const vmCtx={document:{getElementById:el,querySelectorAll:k=>k==='[data-planet]'?planets:[],addEventListener(){}},window:{matchMedia:()=>pref,addEventListener(){},location:{assign:x=>navigation=x}},devicePixelRatio:1,ResizeObserver:class{observe(){}},IntersectionObserver:class{constructor(cb){intersection=cb}observe(){}},requestAnimationFrame:f=>(raf=f,++timer),cancelAnimationFrame:()=>raf=null,setTimeout:(f,d)=>(queue.set(++timer,f),timer),clearTimeout:id=>queue.delete(id),stepMass,chooseJourney:()=>'https://journal.patrykopilka.me/',enterWormhole:()=>({delay:827,transfer(){},stop(){}}),orbitBounds,orbitClearance:(t)=>(layout=t,{centers:planets.map(()=>({x:0,y:0})),clearance:80}),setupStardust:()=>()=>{},setupOrbitalLife:()=>()=>{},initBlackHole:()=>(_c,_w,_h,_s,_t,o)=>observed=o};
vmCtx.setupDeparture = root => assert.equal(root, stage);
vm.runInNewContext(fs.readFileSync(new URL('../src/scripts/liquid-orbit/app.mjs',import.meta.url),'utf8').split('\n').filter(x=>!x.startsWith('import')).join('\n'),vmCtx);
const tick=(n)=>{for(let i=0;i<n;i++){const f=raf;raf=null;now+=16.667;f?.(now);}};
const mouse={pointerType:'mouse'};
tick(2);
const visiblePosition = layout;
stage.dataset.departing = '';
tick(3);
assert.equal(layout, visiblePosition, 'the captured planet stays in place during navigation');
delete stage.dataset.departing;
intersection([{isIntersecting:false}]);
assert.equal(raf,null);
tick(90);
assert.equal(layout,visiblePosition);
// The browser may batch both observations when jumping to #orbital.
intersection([{isIntersecting:false},{isIntersecting:true}]);
tick(2);
assert(layout>visiblePosition);

for (const planet of planets) {
  const before = layout;
  planet.emit('pointerenter', mouse);
  planet.emit('focus');
  tick(30);
  assert(layout > before);
  assert.equal(observed, 0);
  assert.equal(planet.attrs['aria-expanded'], undefined);
  assert.equal(planet.attrs['aria-controls'], undefined);
  planet.emit('click', { preventDefault: () => assert.fail('link activation must stay native') });
  assert.equal(navigation, undefined);
  planet.emit('pointerleave', mouse);
}
trigger.emit('pointerenter',{pointerType:'touch'});tick(90);assert.equal(observed,0);
trigger.emit('pointerenter',mouse);tick(36);assert(observed>.55&&observed<.8);tick(36);assert(observed>.93);
trigger.emit('pointerleave',mouse);const start=observed;tick(1);assert(observed<start);tick(180);assert(observed<.00001);
trigger.emit('focus');
tick(100);
assert(observed<.00001, 'keyboard focus leaves the center at rest');
queue.clear();
trigger.emit('click',{detail:0});
assert.equal(stage.dataset.journey,'wormhole');
stage.emit('keydown',{key:'Escape'});
assert.equal(stage.dataset.journey,undefined);
assert.equal(queue.size,0);
assert.equal(navigation,undefined);
trigger.emit('click');assert.equal(stage.dataset.journey,'wormhole');tick(36);assert(observed<.00001);for(const f of queue.values())f();assert.equal(navigation,'https://journal.patrykopilka.me/');


});

test('a full orbit keeps planet links clear of each other and the black hole', () => {
  // Stage size, planet half-extents, and center button radius in CSS pixels.
  for (const [width, height, hw, hh, radius] of [
    [280, 407, 36, 37, 37],
    [280, 500, 38, 41, 37],
    // 320px and 390px viewports with a doubled root font.
    [280, 800, 37, 44, 37],
    [350, 800, 42, 44, 37],
    [350, 407, 36, 37, 37],
    [411, 407, 55.5, 44, 37],
    [528, 192, 36, 24, 38.4],
    [595, 430, 65.5, 50, 54],
    [844, 432, 65.5, 57.5, 75],
    [940, 500, 66, 68, 75],
  ]) {
    const bounds = orbitBounds(width, height, Array(4).fill([hw, hh]));
    let previous;
    for (let frame = 0; frame <= 41 * 60; frame++) {
      const { centers, clearance } = orbitClearance(frame / 60, bounds);
      assert(clearance > radius, 'planet link covers the black hole button');
      for (const [i, { x, y }] of centers.entries()) {
        assert(Math.abs(x) + hw <= width / 2 + 20, 'horizontal overflow');
        assert(Math.abs(y) + hh <= height / 2, 'text or control overlap');
        for (const other of centers.slice(i + 1)) {
          assert(Math.abs(x - other.x) >= 2 * hw || Math.abs(y - other.y) >= 2 * hh, 'planet overlap');
        }
        if (previous) assert(Math.hypot(x - previous[i].x, y - previous[i].y) < 2, 'position jumped');
      }
      previous = centers;
    }
  }
});

test('the center accepts internal routes and skips the homepage and external targets', () => {
  const destinations = JSON.stringify([
    '/', '/about/', '/projects/topics/web/', '/projects/example/', 'https://example.com/',
    '//example.com/', '/../../', '/about/?redirect=elsewhere', null,
  ]);
  assert.deepEqual(destinationsFor({ dataset: { destinations } }), [
    '/about/', '/projects/topics/web/', '/projects/example/',
  ]);
  assert.deepEqual(destinationsFor({ dataset: { destinations: 'not-json' } }), []);
});

test('the only external surprise is the configured Journal root, even on previews', () => {
  const journal = 'https://journal.patrykopilka.me';
  const destinations = JSON.stringify([
    '/about/', journal + '/', journal, journal + '/endianness/', journal + '/?q=1',
    journal + '/#main', journal + '.example.org/', 'https://example.org/',
  ]);
  const ownerDocument = { documentElement: { dataset: { journal } } };
  assert.deepEqual(destinationsFor({ ownerDocument, dataset: { destinations } }), ['/about/', journal + '/']);
  assert.deepEqual(destinationsFor({ dataset: { destinations } }), ['/about/']);
});
