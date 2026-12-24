import {nova,lattice} from './scatter.mjs';
import {warp,prism} from './optical.mjs';
import {unwind,tide} from './weave.mjs';
import {portal,orbits,eclipse,aurora} from './passages.mjs';

const effects={nova,portal,unwind,lattice,orbits,prism,tide,warp,eclipse,aurora};
const one=sel=>document.querySelector(sel),all=sel=>[...document.querySelectorAll(sel)];
const effect=one('#effect'),ctx=effect.getContext('2d');
const s={ctx,hero:one('#hero'),sky:one('#sky'),art:one('.glass-knot'),image:one('.glass-knot img'),
 title:one('#caustic-title'),waves:one('.matrix-waves'),head:one('.caustic-head'),cue:one('.caustic-scroll'),
 life:one('[data-orbital-life]'),stage:one('#stage'),links:all('.planet-link'),labels:all('.planet-link strong'),hole:one('.chamber'),
 paths:one('#paths'),footer:one('.site-footer--home'),pause:one('[data-caustic-motion]'),back:one('.orbital-up'),light:false};
const lens=one('.caustic-lens');
const layers=[s.hero,s.sky,s.art,s.title,s.waves,s.head,s.cue,s.life,s.stage,s.paths,s.hole,s.pause,s.footer,s.back,...s.links,...s.labels];
const clamp=x=>Math.max(0,Math.min(x,1));
function smooth(a,b,p){let t=clamp((p-a)/(b-a));return t*t*(3-2*t)}
const pref=matchMedia('(prefers-reduced-motion: reduce)');
let current='nova',progress=0,trip=null,last=0,raf=0,rate=1,expected=0,geometry=null,active=null,origin='start',coast=0;
let internalPause=false,orbitOn=null;
function setOrbitClock(){
 const running=progress===1 || (progress>0 && !!trip);
 if(orbitOn!==running){orbitOn=running;window.runOrbit?.(running)}
}
const tell=()=>window.dispatchEvent(new CustomEvent('passages-progress',{detail:{progress,playing:!!trip,dir:trip?.dir??0}}));
function clean(){
 for(const el of layers)for(const key of ['opacity','transform','transform-origin','background','mask-image','clip-path','filter','mix-blend-mode','visibility','translate','scale','rotate'])el.style.removeProperty(key);
}
function measure(){
 clean();
 s.w=innerWidth;s.h=innerHeight;s.travel=document.documentElement.scrollHeight-innerHeight;
 const dpr=Math.min(1.65,devicePixelRatio||1);
 effect.width=Math.round(s.w*dpr);effect.height=Math.round(s.h*dpr);
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const k=s.art.getBoundingClientRect(),st=s.stage.getBoundingClientRect();
 s.knot={x:k.left+k.width/2,y:k.top+k.height/2,size:k.width};
 s.core={x:st.left+st.width/2,y:st.top+st.height/2,r:window.orbitFrame?.horizon||Math.min(st.width*.117,66.3)};
 geometry=s.links.map(link=>{const orb=link.querySelector('.sphere');return {r:orb.offsetWidth/2,delta:orb.offsetTop+orb.offsetHeight/2-link.offsetHeight/2}});
}
function background(p){
 const next=p<=0?'hero':p>=1?'sky':'both';
 if(next===active)return;
 active=next;
 s.sky.inert=next!=='sky';s.hero.inert=next!=='hero';
 s.hero.style.visibility=next==='sky'?'hidden':'visible';
 s.sky.style.visibility=next==='hero'?'hidden':'visible';
 effect.hidden=next!=='both';
 if(next==='sky')s.sky.style.opacity=1;

 if(next==='sky'&&s.pause.dataset.motion==='running'){
   internalPause=true;s.pause.click();
 }else if(next!=='sky'&&internalPause){
   if(s.pause.dataset.motion==='paused'&&!pref.matches)s.pause.click();
   internalPause=false;
 }
}
function paint(value,notify=true){
 const p=progress=clamp(value);
 s.p=p;
 if(!geometry)measure();
 if((p===1||p===0)&&active!== (p===1?'sky':'hero')){
   clean();active=null;
 }
 background(p);
 setOrbitClock();
 // Fade the live displacement texture before zooming. Recomputing its SVG
 // filter on a ten-screen image is much costlier than compositing the glass.
 if(current==='portal'||current==='warp'||s.art.hasAttribute('data-zoom')){
   const zoom=(current==='portal'||current==='warp') && p>0 && p<1;
   const close=zoom&&p>.15;
   if(close!==s.art.hasAttribute('data-zoom'))s.art.toggleAttribute('data-zoom',close);
   lens.style.opacity=zoom?String(.24*(1-smooth(.02,.15,p))):'';
 }
 if(p>0&&p<1){
   const {w,h}=s;
   ctx.clearRect(0,0,w,h);
   const data=window.orbitFrame;
   if(data?.horizon)s.core.r=data.horizon;
   s.planets=geometry.map(({r,delta},i)=>{
     const {x,y}=data?.centers[i]||{x:0,y:0};
     return {x:s.core.x+x,y:s.core.y+y+delta,r};
   });
   s.title.style.opacity=1-smooth(.035,.32,p);
   s.head.style.opacity=1-smooth(.018,.24,p);
   s.cue.style.opacity=1-smooth(.008,.14,p);
   s.sky.style.opacity=smooth(.34,.74,p);
   const finish=smooth(.78,.985,p);
   for(const l of s.labels)l.style.opacity=finish;
   ctx.save();
   try{ effects[current](s); }finally{ctx.restore()}
   s.pause.style.opacity=s.cue.style.opacity;
   s.back.style.opacity=smooth(.88,.99,p);
   s.footer.style.opacity=finish;
 }
 if(notify)tell();
}
function sync(p){
 expected=Math.round(p*s.travel);
 window.scrollTo({top:expected,behavior:'instant'});
 paint(p);
}
function stop(){trip=null;cancelAnimationFrame(raf);raf=0;clearTimeout(coast);setOrbitClock();tell()}
function frame(now){
 if(!trip)return;
 const dt=Math.min(64,now-last);last=now;
 trip.time+=dt*rate;
 const q=clamp(trip.time/trip.duration);
 const t=q*q*(3-2*q);
 const v=trip.from+(trip.target-trip.from)*t;
 if(q>=1){const target=trip.target;trip=null;sync(target);return}
 sync(v);raf=requestAnimationFrame(frame);
}
function travel(target,explicit=false){
 clearTimeout(coast);
 if(trip?.target===target)return;
 stop();
 if((pref.matches&&!explicit)||Math.abs(target-progress)<.002){sync(target);return}
 trip={from:progress,target,dir:target>progress?1:-1,time:0,duration:Math.max(480,2350*Math.abs(target-progress)**.72)};
 last=performance.now();raf=requestAnimationFrame(frame);tell();
}
function config(id,light){
 if(!effects[id])return;
 current=id;clean();active=null;
 s.art.removeAttribute('data-zoom');lens.style.opacity='';
 if(s.light!==light){
   s.light=light;
   document.body.toggleAttribute('data-light',light);
   window.orbitTone.matches=light;window.orbitTone.dispatchEvent(new Event('change'));window.orbitStill?.();
 }
 paint(progress);
}
function command(cmd,payload){
 if(cmd==='pick')config(payload.id,payload.light);
 if(cmd==='seek'){stop();sync(payload)}
 if(cmd==='go')travel(payload,true);
 if(cmd==='pause')stop();
 if(cmd==='speed')rate=payload;
}
function forwardKey(e){
 if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.defaultPrevented)return;
 const key=e.key.toLowerCase();
 if(key===' '&&e.target.closest?.('button,a,input'))return;
 if(['pagedown','end','arrowdown'].includes(key))travel(1);
 else if(['pageup','home','arrowup'].includes(key))travel(0);
 else if(key===' '||/^([0-9glhr]|arrowleft|arrowright|escape)$/.test(key))parent.postMessage({kind:'shortcut',key},'*');
 else return;
 e.preventDefault();
}
addEventListener('keydown',forwardKey);
for(const [el,to] of [[s.cue,1],[s.back,0],[one('.skip-link'),1]]){
 el.addEventListener('click',e=>{e.preventDefault();travel(to);});
}
let touch=false,prior=0,delta=0;
function settle(){
 clearTimeout(coast);
 if(progress>0 && progress<1 && !touch&&!trip)coast=setTimeout(()=>travel(progress>.5?1:0),300);
}
addEventListener('touchstart',()=>{touch=true;origin=progress;stop()},{passive:true});
addEventListener('touchend',()=>{touch=false;if(Math.abs(progress-origin)>.06)travel(progress>origin?1:0);else settle()},{passive:true});
addEventListener('touchcancel',()=>{touch=false;settle()},{passive:true});
addEventListener('wheel',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY)||!e.cancelable)return;
 if((visualViewport?.scale??1)!==1)return;
 e.preventDefault();
 const dy=e.deltaY,now=e.timeStamp;
 if(now-prior>170||dy*delta<0)delta=0;
 prior=now;
 delta+=dy;
 if(Math.abs(delta)>8||e.deltaMode)travel(dy>0?1:0);
},{passive:false});
addEventListener('scroll',()=>{
 if(Math.abs(scrollY-expected)<1||trip)return;
 const max=document.documentElement.scrollHeight-innerHeight;
 if(max<1)return;
 expected=scrollY;paint(scrollY/max);
 settle();
},{passive:true});
addEventListener('resize',()=>{measure();window.orbitStill?.();active=null;sync(progress)});
addEventListener('visibilitychange',()=>{last=performance.now()});
pref.addEventListener('change',()=>{internalPause=false;if(pref.matches&&trip)travel(trip.target)});
history.scrollRestoration='manual';
await Promise.all([document.fonts.ready,s.image.decode().catch(()=>{})]);
measure();sync(0);
window.passages={command};
parent.postMessage({kind:'ready'},'*');
