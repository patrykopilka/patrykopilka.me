import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {stepMass} from '../src/scripts/liquid-orbit/weight.mjs';
import test from 'node:test';
import { orbitBounds, orbitClearance } from '../src/scripts/liquid-orbit/geometry.mjs';
import { destinationsFor } from '../src/scripts/liquid-orbit/destinations.mjs';

test('center motion, independent planet cards, and click navigation', () => {
const ids=new Map(), queue=new Map();let timer=0, raf, now=100, observed=0, layout, navigation, intersection;
class Element {
 constructor(){this.listeners={};this.attrs={};this.dataset={};this.style={setProperty(){}};this.hidden=true;this.clientWidth=900;this.clientHeight=470;this.offsetWidth=80;this.offsetHeight=80;}
 addEventListener(k,v){this.listeners[k]=v;}
 emit(k,v={}){this.listeners[k]?.({button:0,preventDefault(){},...v});}
 matches(k){return Boolean(this.attrs[k]);}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this.attrs[k];}
 querySelector(){return this;}
 querySelectorAll(){return planets;}
 contains(target){return this===stage && target===card;}
 getBoundingClientRect(){return{width:500,height:400};}
 getContext(){return{setTransform(){},clearRect(){}};}
 focus(){this.emit('focus');}
 scrollIntoView(options){this.scrollRequest=options;}
}
const el=id=>{if(!ids.has(id))ids.set(id,new Element);return ids.get(id);};
const planets=Array.from({length:4},()=>new Element),stage=el('stage'),cube=el('cube-trigger'),card=el('reveal-card'),pref=new Element;pref.matches=false;
const vmCtx={document:{getElementById:el,querySelectorAll:k=>k==='[data-planet]'?planets:[],addEventListener(){}},window:{matchMedia:()=>pref,addEventListener(){},location:{assign:x=>navigation=x}},devicePixelRatio:1,ResizeObserver:class{observe(){}},IntersectionObserver:class{constructor(cb){intersection=cb}observe(){}},requestAnimationFrame:f=>(raf=f,++timer),cancelAnimationFrame:()=>raf=null,setTimeout:(f,d)=>(queue.set(++timer,f),timer),clearTimeout:id=>queue.delete(id),stepMass,chooseJourney:()=>({mode:'fold',url:'/blog/',ms:700}),orbitBounds,orbitClearance:(t)=>(layout=t,{centers:planets.map(()=>({x:0,y:0})),clearance:80}),paintFerro:(_c,_w,_h,_s,_t,o)=>observed=o};
vm.runInNewContext(fs.readFileSync(new URL('../src/scripts/liquid-orbit/app.mjs',import.meta.url),'utf8').split('\n').filter(x=>!x.startsWith('import')).join('\n'),vmCtx);
const tick=(n)=>{for(let i=0;i<n;i++){const f=raf;raf=null;now+=16.667;f?.(now);}};
const mouse={pointerType:'mouse'};
tick(2);
const visiblePosition = layout;
intersection([{isIntersecting:false}]);
assert.equal(raf,null);
tick(90);
assert.equal(layout,visiblePosition);
intersection([{isIntersecting:true}]);
tick(2);
assert(layout>visiblePosition);

for(const p of planets){p.emit('pointerenter',mouse);assert.equal(stage.dataset.cardReady,'true');const before=layout??0;tick(90);assert.equal(observed,0);assert(layout>before);p.emit('pointerleave',mouse);assert.equal(stage.dataset.cardReady,'false');assert.equal(card.inert,true);for(const f of queue.values())f();queue.clear();assert.equal(card.hidden,true);}
const p=planets[0];
p.emit('pointerenter',mouse);
assert.equal(card.scrollRequest,undefined,'hover never scrolls the document');
p.emit('click');
assert.equal(card.scrollRequest.block,'nearest');
assert.equal(card.scrollRequest.inline,'nearest');
assert.equal(card.scrollRequest.behavior,'instant');
assert.equal(el('card-link').scrollRequest,undefined,'pointer pin keeps focus on the planet');
stage.emit('focusout',{relatedTarget:card});
assert.equal(stage.dataset.cardReady,'true','selecting preview text keeps the pin');
assert.equal(cube.inert,true);const orbit=layout;tick(20);assert.equal(layout,orbit);assert.equal(observed,0);el('close').emit('click');assert.equal(cube.inert,false);tick(20);assert(layout>orbit);
p.attrs[':focus-visible']=true;
p.emit('click',{detail:0});
assert.equal(el('card-link').scrollRequest.block,'nearest','show the keyboard target inside a scrollable preview');
el('close').emit('click');
p.attrs[':focus-visible']=false;
cube.emit('pointerenter',{pointerType:'touch'});tick(90);assert.equal(observed,0);
cube.emit('pointerenter',mouse);tick(36);assert(observed>.55&&observed<.8);tick(36);assert(observed>.93);
cube.emit('pointerleave',mouse);p.emit('pointerenter',mouse);const start=observed;tick(1);assert(observed<start);tick(180);assert(observed<.00001);
card.scrollTop=40;
planets[3].emit('pointerenter',mouse);
assert.equal(card.scrollTop,0,'a new preview starts at its heading');
cube.attrs[':focus-visible']=true;
cube.emit('focus');
assert.equal(card.inert,true,'a lingering hover must not cover keyboard focus on the center');
tick(100);
assert(observed<.00001, 'keyboard focus leaves the center at rest');
queue.clear();
cube.emit('click',{detail:0});
assert.equal(stage.dataset.journey,'fold');
stage.emit('keydown',{key:'Escape'});
assert.equal(stage.dataset.journey,undefined);
assert.equal(queue.size,0);
assert.equal(navigation,undefined);
cube.emit('click');assert.equal(stage.dataset.journey,'fold');tick(36);assert(observed<.00001);for(const f of queue.values())f();assert.equal(navigation,'/blog/');


});

test('a full orbit keeps previews, labels and the center clear without jumps', () => {
  // Stage, largest planet target and preview slot dimensions in CSS pixels.
  for (const [width, height, hw, hh, sw, sh] of [
    [280, 407, 36, 37, 74, 92],
    [280, 500, 38, 41, 74, 115],
    // 320px and 390px viewports with a doubled root font.
    [280, 800, 37, 44, 74, 224],
    [350, 800, 37, 44, 109, 224],
    [350, 407, 36, 37, 102, 77],
    [411, 407, 55.5, 44, 97.5, 77],
    [595, 430, 65.5, 50, 142.5, 82],
    [844, 432, 65.5, 57.5, 142.5, 82],
    [940, 500, 66, 68, 142.5, 82],
  ]) {
    const bounds = orbitBounds(width, height, Array(4).fill([hw, hh]), [sw, sh]);
    let previous;
    for (let frame = 0; frame <= 41 * 60; frame++) {
      const { centers } = orbitClearance(frame / 60, bounds);
      for (const [i, { x, y }] of centers.entries()) {
        assert(Math.abs(x) + hw <= width / 2 + 20, 'horizontal overflow');
        assert(Math.abs(y) + hh <= height / 2, 'text or control overlap');
        assert(Math.abs(x) >= hw + sw + 5 || Math.abs(y) >= hh + sh + 5, 'card overlap');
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
    '/', '/about/', '/blog/topics/ibm-z/', '/blog/hello-world/', 'https://example.com/',
    '//example.com/', '/../../', '/about/?redirect=elsewhere', null,
  ]);
  assert.deepEqual(destinationsFor({ dataset: { destinations } }), [
    '/about/', '/blog/topics/ibm-z/', '/blog/hello-world/',
  ]);
  assert.deepEqual(destinationsFor({ dataset: { destinations: 'not-json' } }), []);
});
