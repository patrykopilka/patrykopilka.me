import assert from "node:assert/strict";
import test from "node:test";
import { evolve, plant, pointToCell, seedField } from "../src/scripts/life-rules.mjs";
import { setupHeaderLife } from "../src/scripts/header-life.mjs";
import { updateAges } from "../src/scripts/life-colors.mjs";

test("all 512 neighborhoods obey B3/S23 without mutating the previous generation", () => {
  for (let mask = 0; mask < 512; mask++) {
    const a = new Uint8Array(25);
    for (let i = 0; i < 9; i++) a[(Math.floor(i/3)+1)*5+i%3+1] = (mask >> i) & 1;
    const alive = a[12], n = a.reduce((p,v) => p+v) - alive, before = a.slice();
    assert.equal(evolve(a,5,5)[12], Number(n===3 || n===2 && alive));
    assert.deepEqual(a,before);
  }
});

test("the planted center is live, the cluster wraps, and the next generation evolves", () => {
  for (let variant = 0; variant < 4; variant++) {
    const a = new Uint8Array(63), cells = plant(a,9,7,0,0,variant);
    assert.equal(new Set(cells).size,5);
    assert.equal(a[0],1);
    assert.equal(a.reduce((p,v) => p+v),5);
    assert.notDeepEqual(evolve(a,9,7),a);
  }
  assert.equal(pointToCell(0,102,9,11),0);
  assert.equal(pointToCell(50,102,9,11),5);
  assert.equal(pointToCell(101,102,9,11),10);
});

test("the full field starts populated and resizing preserves existing cells", () => {
  const board = seedField(160, 100);
  assert.ok(board.some(Boolean));
  assert.ok(board.slice(160 * 33, 160 * 67).some(Boolean));
  plant(board, 160, 100, 85, 50);
  const wider = seedField(180, 120, board, 160);
  assert.deepEqual(seedField(160, 100, wider, 180), board);
});

test("Orbital colors cap at four generations, leave one trace and reset on rebirth", () => {
  let board = new Uint8Array(25);
  board.set([1, 1, 1], 11); // A blinker has one stable center and alternating arms.
  const ages = board.slice();
  for (let step = 1; step <= 6; step++) {
    const next = evolve(board, 5, 5);
    updateAges(ages, board, next);
    assert.equal(ages[12], Math.min(step + 1, 4));
    assert.equal(ages[11], step % 2 ? 5 : 1);
    assert.equal(ages[7], step % 2 ? 1 : 5);
    board = next;
  }
  const empty = new Uint8Array(25);
  updateAges(ages, board, empty);
  assert.equal(ages[12], 5);
  updateAges(ages, empty, empty);
  assert.ok(!ages.some(Boolean));
});

test("reduced motion, logo fallback, and header-only planting use the production controller", () => {
  class El {
    handlers = new Map(); attrs = new Map(); hidden = true;
    addEventListener(k,v){this.handlers.set(k,v);}
    setAttribute(k,v){this.attrs.set(k,v);}
    getAttribute(k){return this.attrs.get(k);}
    toggleAttribute(k,v){if(v)this.attrs.set(k,"");else this.attrs.delete(k);}
    closest(){return this.interactive ? this : null;}
  }
  const rect={left:0,top:0,width:375,height:90};
  let draws=0, loops=0;
  const ctx={setTransform(){},clearRect(){draws++;},fillRect(){}};
  const canvas=Object.assign(new El(),{clientWidth:375,clientHeight:90,getContext:()=>ctx,getBoundingClientRect:()=>rect});
  const logo=new El(), motion=new El(), keyboard=new El(), header=new El();
  logo.setAttribute("src","/images/trefoil-knot.png");
  Object.defineProperty(logo,"src",{set(v){logo.setAttribute("src",v);}});
  const selectors={"[data-header-life]":canvas,"[data-header-trefoil]":logo,"[data-header-seed]":keyboard};
  header.querySelector=q=>selectors[q];
  const saved=new Map();
  const globals={Element:El,localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},matchMedia:()=>Object.assign(new El(),{matches:true}),document:Object.assign(new El(),{hidden:false}),devicePixelRatio:2,ResizeObserver:class{observe(){}},IntersectionObserver:class{observe(){}},setInterval:()=>++loops,clearInterval:()=>{}};
  for(const [k,v] of Object.entries(globals))Object.defineProperty(globalThis,k,{value:v,configurable:true});
  setupHeaderLife(header,motion);
  assert.equal(loops,0);
  assert.equal(logo.getAttribute("src"),"/images/trefoil-knot.png");
  assert.equal(motion.getAttribute("aria-label"),"Play header motion");
  assert.equal(canvas.width,750);
  const before=draws;
  const nav=Object.assign(new El(),{interactive:true});
  header.handlers.get("click")({target:nav,clientX:185,clientY:6});
  assert.equal(draws,before);
  header.handlers.get("click")({target:new El(),clientX:185,clientY:6});
  assert.equal(draws,before+1);
  keyboard.handlers.get("click")();
  assert.equal(draws,before+2);
  motion.handlers.get("click")();
  assert.equal(logo.getAttribute("src"),"/images/trefoil-knot.webp");
  assert.equal(loops,1);
  motion.handlers.get("click")();
  assert.equal(logo.getAttribute("src"),"/images/trefoil-knot.png");
  assert.equal(saved.get("portfolio-header-motion-paused"),"1");
});
