import {worlds,catalog} from './catalog.mjs';
import * as kinetic from './kinetic.mjs';
import * as engineering from './engineering.mjs';
import * as cinema from './cinema.mjs';
import * as optics from './optics.mjs';
const effects={...kinetic,...engineering,...cinema,...optics};
const $=id=>document.getElementById(id);
const stage=$('stage'),home=$('home'),canvas=$('fx'),ctx=canvas.getContext('2d');
const gallery=$('gallery'),bar=$('controls'),play=$('play'),range=$('position');
const pref=matchMedia('(prefers-reduced-motion: reduce)');
const base=new URL(location.href),params=base.searchParams;
const [open,auto,bare]=['gallery','play','clean'].map(k=>params.has(k));
let current=catalog.find(v=>[v.no,v.id].includes(params.get('flight')))??catalog[0];
let world=worlds.find(v=>[v.key,v.folder].includes(params.get('planet')))??worlds[0];
const frames=new Map([['home',home]]);
let light=params.get('theme')==='light', ready=false,p=0,direction=1,rate=1,active=null,raf=0;
let scene=null,frozen=false,destinationVisible=false,queued=0;
const dest=()=>frames.get(world.key);
const orb=()=>home.contentDocument.getElementById('orbital');
const button=()=>home.contentDocument.getElementById('motion');
const link=()=>home.contentDocument.querySelector('[data-planet="'+world.key+'"]');
const moveTop=(frame,y=0)=>frame.contentWindow.scrollTo({top:y,behavior:'instant'});
const clamp=x=>Math.max(0,Math.min(1,x));
function positionHome(){
 if(home.contentDocument.documentElement.hasAttribute('data-starfall')){
   const d=home.contentDocument;
   if(d.activeElement===orb())d.activeElement.blur();
   orb().focus({preventScroll:true});
 }
 const r=orb().getBoundingClientRect();
 if(Math.abs(r.top)>1)moveTop(home,home.contentWindow.scrollY+r.top);
}
function freeze(hold){
 if(hold && !frozen && home.contentDocument.getElementById('stage').dataset.motion==='running'){
   frozen=true;button().click();button().textContent='Pause motion';
 }else if(!hold && frozen){
   frozen=false;
   if(!pref.matches && home.contentDocument.getElementById('stage').dataset.motion==='paused')button().click();
 }
}
function clear(){
 stop();
 if(scene)scene.node.removeAttribute('data-takeoff');
 scene=null;
 home.contentDocument?.body?.removeAttribute('data-leaving');
 for(const frame of frames.values())frame.removeAttribute('style');
}
function appear(frame,show,interactive){
 frame.style.visibility=show?'visible':'hidden';
 frame.inert=!interactive;
 frame.style.pointerEvents=interactive?'auto':'none';
}
function update(){
 range.value=Math.round(p*1000);
 range.style.setProperty('--p',p*100+'%');
 range.setAttribute('aria-valuetext',Math.round(100*p)+' percent to '+world.label);
 const action=active?'pause':direction===1?'play':'reverse';
 if(play.dataset.op!==action){
   const t=action==='pause'?'Pause':action==='play'?'Play':'Return';
   play.dataset.op=action;play.querySelector('span').textContent=t;
   play.title=t+' (Space)';play.setAttribute('aria-label',t+' transition');
 }
}
function describe(){
 $('label').textContent=current.name;
 $('name').querySelector('b').textContent=current.no;
 $('worlds').value=world.key;$('world').style.setProperty('--tone',world.color);
 $('light').setAttribute('aria-pressed',light);
 document.querySelectorAll('.choice').forEach((el,i)=>el.setAttribute('aria-pressed',i===current.i));
 document.querySelectorAll('.route').forEach((el,i)=>el.setAttribute('aria-pressed',worlds[i]===world));
 document.title=current.no+' '+current.name+' · '+world.label+' · Arrivals';
 if(location.protocol!=='file:'){
  const url=new URL(location.href);url.search='';
  url.searchParams.set('flight',current.id);url.searchParams.set('planet',world.key);
  if(light)url.searchParams.set('theme','light');
  if(bar.hidden)url.searchParams.set('clean','1');
  history.replaceState(null,'',url);
 }
}
function measure(){
 const w=stage.clientWidth,h=stage.clientHeight,dpr=Math.min(devicePixelRatio||1,1.75,3000/Math.max(w,h));
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
 const node=link(),sphere=node.querySelector('.sphere'),sprite=sphere.querySelector('canvas');
 const box=el=>{const b=el.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,r:b.width/2,w:b.width,h:b.height}};
 const planet=box(sphere),core=box(home.contentDocument.getElementById('core'));
 core.r=Math.min(51,core.w*.125,core.h*.13,home.contentDocument.getElementById('stage').clientWidth*.09)*1.3;
 const heading=dest().contentDocument.querySelector('h1');
 const target=box(heading.querySelector('svg')??heading);
 function globe(x,y,r,opacity=1,turn=0){
   if(opacity<=0||r<=0)return;
   ctx.save();ctx.translate(x,y);ctx.rotate(turn);ctx.globalAlpha*=clamp(opacity);
   ctx.drawImage(sprite,-1.92*r,-1.92*r,3.84*r,3.84*r);
   ctx.restore();
 }
 scene={w,h,ctx,home,dest:dest(),node,planet,core,heading,target,sprite,globe,cache:{},light,...world};
}
function render(value){
 const before=p,focused=document.activeElement===stage || document.activeElement?.tagName==='IFRAME';
 p=clamp(value);if(p<=0)direction=1;if(p>=1)direction=-1;
 const flying=p>0&&p<1;
 if(flying&&focused&&document.activeElement!==stage){
   stage.tabIndex=-1;stage.focus({preventScroll:true});
 }
 if(p===0 || (p<1&&destinationVisible))moveTop(dest());
 destinationVisible=p===1;
 if(p>0)positionHome();
 freeze(p>0||gallery.open);
 if(!scene&&p>0)measure();
 home.removeAttribute('style');dest().removeAttribute('style');
 appear(home,p<1,p===0);appear(dest(),p>0,p===1);
 const body=home.contentDocument.body;
 body.toggleAttribute('data-leaving',flying);
 if(scene)scene.node.toggleAttribute('data-takeoff',flying);
 canvas.hidden=!flying;
 if(flying){
   body.style.setProperty('--caption',clamp(1-p*4));
   body.style.setProperty('--chosen',clamp(1-p*9));
   const {w,h}=scene;
   ctx.clearRect(0,0,w,h);ctx.save();
   scene.p=p;
   try {effects[current.id](scene)}
   finally{ctx.restore()}
 }else{
   dest().style.opacity=p;
   if(p===0){scene=null;positionHome()}
 }
 if(!flying && (before!==p||p===1) && focused){
   if(p===1){
     const h1=dest().contentDocument.querySelector('h1');
     h1.tabIndex=-1;
     h1.focus({preventScroll:true});
   }else link().focus({preventScroll:true});
 }
 update();
}
function stop(){
 cancelAnimationFrame(raf);raf=0;active=null;
}
function seek(value){stop();render(value)}
function go(to,explicit=true){
 stop();
 if(!ready)return;
 if(pref.matches&&!explicit || Math.abs(to-p)<.002){seek(to);return}
 positionHome();moveTop(dest());
 direction=to>p?1:-1;
 active={from:p,to,elapsed:0,last:performance.now(),duration:Math.max(320,current.ms*Math.abs(to-p)**.8)};
 update();raf=requestAnimationFrame(tick);
}
function tick(now){
 if(!active)return;
 active.elapsed+=Math.max(0,Math.min(now-active.last,100))*rate;active.last=now;
 const t=clamp(active.elapsed/active.duration);
 if(t===1){seek(active.to);return}
 render(active.from+(active.to-active.from)*t);raf=requestAnimationFrame(tick);
}
function toggle(){
 if(active){stop();update();return}
 go(direction>0?1:0);
}
function setView(option,route,at=0){
 if(!ready)return;
 clear();
 world=route;current=option;
 for(const [key,frame] of frames){
   if(key!=='home'&&key!==world.key)appear(frame,false,false);
 }
 positionHome();moveTop(dest());describe();render(at);
}
function pick(i,route=world){
 if(!ready)return;
 const mid=!active&&p>.004&&p<.996;
 if(gallery.open)gallery.close();
 setView(catalog[(i+catalog.length)%catalog.length],route,mid?p:0);
 if(!mid&&!pref.matches)go(1);
}
function depart(route){
 setView(current,route);go(1,false);
}
function showGallery(){
 if(!ready)return;
 if(gallery.open){gallery.close();return}
 stop();update();freeze(true);
 gallery.showModal();
 const chosen=gallery.querySelector('.choice[aria-pressed=true]');
 chosen.focus({preventScroll:true});chosen.scrollIntoView({block:'nearest'});
}
function hide(hidden){bar.hidden=hidden;$('restore').hidden=!hidden;if(ready)describe()}
function reposition(){
 if(!ready)return;
 cancelAnimationFrame(queued);
 queued=requestAnimationFrame(()=>{
   if(p!==1)positionHome();
   if(p>0)measure();
   if(p!==1)render(p);
 });
}
function shortcut(event){
 if(!ready||event.altKey||event.metaKey||event.ctrlKey||event.shiftKey||event.defaultPrevented)return;
 const key=event.key.toLowerCase();
 if(event.target===range&&['arrowleft','arrowright','arrowup','arrowdown','home','end','pageup','pagedown'].includes(key))return;
 if(event.target!==range&&event.target.closest?.('input,textarea,select,[contenteditable=true]')&&key!=='escape')return;
 if(key===' '&&event.target.closest?.('button,a,summary'))return;
 if(key==='escape'){
   if(gallery.open)gallery.close();
   else if(p>0||active)go(0,false);
   else hide(false);
 }else if(key==='g')showGallery();
 else if(/^\d$/.test(key))pick(Number(key)-1);
 else if(key==='arrowleft'||key==='arrowright'){
   if(event.target.closest?.('[data-project-carousel]')&&p===1)return;
   pick(current.i+(key==='arrowleft'?-1:1));
 }else if(gallery.open)return;
 else if(key==='h')hide(!bar.hidden);
 else if(key==='r'){seek(0);go(1)}
 else if(key==='l')swapLight();
 else if(key===' ' && (p!==1 || event.currentTarget===window))toggle();
 else return;
 event.preventDefault();
}
function swapLight(){
 light=!light;
 home.contentWindow.tone(light);describe();
 if(p>0&&p<1){measure();render(p)}
}
function bind(frame,key){
 const d=frame.contentDocument;
 frame.contentWindow.addEventListener('keydown',shortcut);
 d.addEventListener('click',event=>{
   const a=event.target.closest('a[href]');
   if(!a||event.defaultPrevented||event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const path=a.getAttribute('href');
   if(a.matches('.planet-link')){
     event.preventDefault();
     depart(worlds.find(x=>x.key===a.dataset.planet));return;
   }
   if(path==='/'||path==='/#orbital'){
     event.preventDefault();go(0,false);return;
   }
   const next=worlds.find(x=>path==='/'+x.folder+'/');
   if(next){
     event.preventDefault();
     if(key==='home'){positionHome();depart(next)}
     else setView(current,next,1);
     return;
   }
   if(path.startsWith('#')){
     if(window.embedded&&(pref.matches||!a.matches('.orbital-up,.caustic-scroll'))){
       event.preventDefault();const el=d.getElementById(path.slice(1));el?.scrollIntoView();el?.focus({preventScroll:true});
     }
     return;
   }
   if(!path.startsWith('mailto:')){
     event.preventDefault();window.open(new URL(path,'https://patrykopilka.me/').href,'_blank','noopener,noreferrer');
   }
 });
}
function load(frame,key){
 return new Promise(resolve=>{
   frame.onload=async()=>{
     if(!frame.contentDocument?.querySelector('main'))return;
     frame.onload=null;
     if(key==='home')frame.contentWindow.tone(light);
     await frame.contentDocument.fonts.ready;
     bind(frame,key);resolve();
   };
   if(window.embedded)frame.srcdoc=window.embedded.views[key];
   else frame.src=key+'.html'+(key==='home'?'#orbital':'');
 });
}
for(const route of worlds){
 const frame=document.createElement('iframe');
 frame.title=route.label;frame.className='scene';stage.insertBefore(frame,canvas);
 appear(frame,false,false);frames.set(route.key,frame);
 const opt=document.createElement('option');opt.value=route.key;opt.textContent=route.label;
 $('worlds').appendChild(opt);
 const btn=document.createElement('button');btn.className='route';btn.type='button';
 btn.style.setProperty('--tone',route.color);btn.innerHTML='<i></i>'+route.label;
 btn.onclick=()=>{setView(current,route,p>0&&p<1?p:0);freeze(true)};
 $('routes').append(btn);
}
catalog.forEach(row=>{
 const el=document.createElement('button');el.className='choice';el.type='button';
 el.innerHTML='<img alt=""><strong><span class="number">'+row.no+'</span>'+row.name+'</strong><small>'+row.detail+'</small>';
 el.querySelector('img').src=window.embedded?.thumbs[row.i]??'thumbs/'+row.no+'.jpg';
 el.onclick=()=>pick(row.i);$('all').append(el);
});
$('prev').onclick=()=>pick(current.i-1);$('next').onclick=()=>pick(current.i+1);
$('browse').onclick=$('name').onclick=showGallery;$('close').onclick=()=>gallery.close();
gallery.addEventListener('close',()=>freeze(p>0||!!active));
gallery.addEventListener('click',event=>{if(event.target===gallery)gallery.close()});
$('worlds').onchange=e=>pick(current.i,worlds.find(w=>w.key===e.target.value));
$('start').onclick=()=>{if(p===0)positionHome();go(0,false)};
$('speed').onclick=()=>{rate=rate===1?.5:rate===.5?1.5:1;$('speed').textContent=rate+'×'};
play.onclick=toggle;
$('hide').onclick=()=>hide(true);$('restore').onclick=()=>hide(false);$('light').onclick=swapLight;
range.addEventListener('pointerdown',()=>{stop();update()});
range.oninput=()=>{const value=+range.value/1000;direction=value>p?1:-1;seek(value)};
window.addEventListener('keydown',shortcut);
document.addEventListener('visibilitychange',()=>{if(active)active.last=performance.now()});
pref.addEventListener('change',()=>{if(pref.matches&&active)seek(active.to)});
new ResizeObserver(reposition).observe(stage);
hide(bare);bar.inert=true;
await Promise.all([...frames].map(([key,frame])=>load(frame,key)));
await document.fonts.ready;
await new Promise(resolve=>requestAnimationFrame(resolve));
ready=true;bar.inert=false;positionHome();
await new Promise(resolve=>requestAnimationFrame(resolve));
setView(current,world,+(params.get('at')||0));
window.arrivals={
 seek,go,stop,select:(i,key,at=0)=>setView(catalog[i],worlds.find(w=>w.key===key)??world,at),
 get progress(){return p}, get design(){return current.id}, get planet(){return world.key}
};
$('wait').hidden=true;document.body.dataset.ready='';
if(open)showGallery();
else if(auto&&!pref.matches)go(1);
