import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {stepMass} from '../src/scripts/liquid-orbit/weight.mjs';
import test from 'node:test';
test('center motion, independent planet cards, and click navigation', () => {
const ids=new Map(), queue=new Map();let timer=0, raf, now=100, observed=0, layout, navigation;
class Element {
 constructor(){this.listeners={};this.attrs={};this.dataset={};this.style={setProperty(){}};this.hidden=true;this.clientWidth=900;this.clientHeight=470;this.offsetWidth=80;this.offsetHeight=80;}
 addEventListener(k,v){this.listeners[k]=v;}
 emit(k,v={}){this.listeners[k]?.({button:0,preventDefault(){},...v});}
 matches(k){return Boolean(this.attrs[k]);}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this.attrs[k];}
 querySelector(){return this;}
 querySelectorAll(){return planets;}
 contains(){return false;}
 getBoundingClientRect(){return{width:500,height:400};}
 getContext(){return{setTransform(){},clearRect(){}};}
 focus(){this.emit('focus');}
}
const el=id=>{if(!ids.has(id))ids.set(id,new Element);return ids.get(id);};
const planets=Array.from({length:4},()=>new Element),stage=el('stage'),cube=el('cube-trigger'),card=el('reveal-card'),pref=new Element;pref.matches=false;
const vmCtx={document:{getElementById:el,querySelectorAll:k=>k==='[data-planet]'?planets:[],addEventListener(){}},window:{matchMedia:()=>pref,addEventListener(){},location:{assign:x=>navigation=x}},devicePixelRatio:1,ResizeObserver:class{observe(){}},requestAnimationFrame:f=>(raf=f,++timer),cancelAnimationFrame:()=>raf=null,setTimeout:(f,d)=>(queue.set(++timer,f),timer),clearTimeout:id=>queue.delete(id),stepMass,chooseJourney:()=>({mode:'fold',url:'/blog/',ms:700}),orbitClearance:(_w,_h,t)=>(layout=t,{centers:planets.map(()=>({x:0,y:0})),clearance:80}),paintFerro:(_c,_w,_h,_s,_t,o)=>observed=o};
vm.runInNewContext(fs.readFileSync(new URL('../src/scripts/liquid-orbit/app.mjs',import.meta.url),'utf8').split('\n').filter(x=>!x.startsWith('import')).join('\n'),vmCtx);
const tick=(n)=>{for(let i=0;i<n;i++){const f=raf;raf=null;now+=16.667;f?.(now);}};
const mouse={pointerType:'mouse'};
for(const p of planets){p.emit('pointerenter',mouse);assert.equal(stage.dataset.cardReady,'true');const before=layout??0;tick(90);assert.equal(observed,0);assert(layout>before);p.emit('pointerleave',mouse);assert.equal(stage.dataset.cardReady,'false');assert.equal(card.inert,true);for(const f of queue.values())f();queue.clear();assert.equal(card.hidden,true);}
const p=planets[0];p.emit('pointerenter',mouse);p.emit('click');const orbit=layout;tick(20);assert.equal(layout,orbit);assert.equal(observed,0);el('close').emit('click');tick(20);assert(layout>orbit);
cube.emit('pointerenter',{pointerType:'touch'});tick(90);assert.equal(observed,0);
cube.emit('pointerenter',mouse);tick(36);assert(observed>.55&&observed<.8);tick(36);assert(observed>.93);
cube.emit('pointerleave',mouse);p.emit('pointerenter',mouse);const start=observed;tick(1);assert(observed<start);tick(180);assert(observed<.00001);
p.emit('pointerleave',mouse);cube.emit('focus');tick(120);assert(observed<.00001);cube.attrs[':focus-visible']=true;cube.emit('focus');tick(100);assert(observed>.98);cube.emit('blur');tick(180);assert(observed<.00001);
queue.clear();
cube.emit('click');
assert.equal(stage.dataset.journey,'fold');
stage.emit('keydown',{key:'Escape'});
assert.equal(stage.dataset.journey,undefined);
assert.equal(queue.size,0);
assert.equal(navigation,undefined);
cube.emit('click');assert.equal(stage.dataset.journey,'fold');tick(36);assert(observed<.00001);for(const f of queue.values())f();assert.equal(navigation,'/blog/');


});
