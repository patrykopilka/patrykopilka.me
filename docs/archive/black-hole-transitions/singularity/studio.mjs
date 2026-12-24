import {catalog} from './catalog.mjs';
import {backdrop} from './backdrop.mjs';
import * as lightFX from './light.mjs';
import * as graphic from './graphic.mjs';
import * as lens from './lens.mjs';
import * as gravity from './gravity.mjs';
const effects={...lightFX,...graphic,...lens,...gravity};
const $=id=>document.getElementById(id);
const stage=$('stage'),home=$('home'),canvas=$('fx'),ctx=canvas.getContext('2d');
const gallery=$('gallery'),bar=$('controls'),play=$('play'),range=$('position');
const pref=matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
const params=new URL(location.href).searchParams;
const {routes,views,assets,thumbs}=window.lab;
const clamp=x=>Math.max(0,Math.min(1,x));
const pickKey=k=>routes.find(r=>r.key===k||r.path===k);
let current=catalog.find(v=>[v.no,v.id].includes(params.get('jump')))??catalog[0];
let pinned=pickKey(params.get('to'))??null,chosen,frame;
let ready=false,light=params.get('theme')==='light',rate=1,p=0,scene,raf,timer,active,touring=false,token=0,queued,loading=false;
const photos={};
const doc=()=>home.contentDocument;
const orbit=()=>doc().getElementById('stage');
const trigger=()=>doc().getElementById('black-hole-trigger');
const box=el=>{const b=el.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,r:b.width/2,w:b.width,h:b.height}};
const topOf=(f,y=0)=>f.contentWindow.scrollTo({top:y,behavior:'instant'});
const cache=new Map();
// A real click draws from the entire site. The automatic comparison mixes
// page types so a run never consists of ten nearly identical topic pages.
let itinerary=[];
function tourRoutes(){
 const shuffle=items=>{
   for(let i=items.length-1;i>0;i--){
     const j=Math.floor(Math.random()*(i+1));
     [items[i],items[j]]=[items[j],items[i]];
   }
   return items;
 };
 const group=name=>shuffle(routes.filter(r=>r.group===name));
 return shuffle([...group('Portfolio'),...group('Articles').slice(0,3),...group('Topics')].slice(0,10));
}
const choose=()=>pinned??routes[Math.floor(Math.random()*routes.length)];
const materialize=key=>views[key].replace(/@@ASSET\(([^)]+)\)/g,(_,key)=>assets[key]);
function positionHome(){
 const target=doc().getElementById('orbital');
 if(doc().documentElement.hasAttribute('data-starfall')){
   target.blur();target.focus({preventScroll:true});
 }
 const rect=target.getBoundingClientRect();
 if(Math.abs(rect.top)>1)topOf(home,home.contentWindow.scrollY+rect.top);
}
function freeze(on){
 orbit().toggleAttribute('data-departing',on);
 doc().documentElement.toggleAttribute('data-stop',on);
}
function setTheme(){
 home.contentWindow.tone(light);
 $('light').setAttribute('aria-pressed',light);
}
function openSite(path){window.open(new URL(path,'https://patrykopilka.me/').href,'_blank','noopener')}
function bind(f,isHome){
 const d=f.contentDocument;
 f.contentWindow.addEventListener('keydown',shortcut);
 d.addEventListener('click',event=>{
   const hole=event.target.closest?.('#black-hole-trigger');
   if(isHome&&hole){
     event.preventDefault();event.stopImmediatePropagation();if(ready&&!p&&!loading)launch(true);return;
   }
   const a=event.target.closest?.('a[href]');
   if(!a||event.defaultPrevented)return;
   const path=a.getAttribute('href');
   if(path.startsWith('#')){
    if(!isHome||pref.matches||!a.matches('.orbital-up,.caustic-scroll')){
     const target=d.getElementById(decodeURIComponent(path.slice(1)));
     if(target){event.preventDefault();target.scrollIntoView();target.focus({preventScroll:true})}
    }
    return;
   }
   if(path.startsWith('mailto:'))return;
   event.preventDefault();event.stopImmediatePropagation();
   if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return openSite(path);
   if(path==='/'||path==='/#orbital'){reset();return}
   const next=pickKey(path);
   if(next){endTour();select(current.i,next.key,1);return}
   openSite(path);
 },true);
}
function load(f,key){
 return new Promise((resolve,reject)=>{
  f.onload=async()=>{
    if(!f.contentDocument?.querySelector('main'))return;
    f.onload=null;
    try{
     if(key==='home')setTheme();
     await f.contentDocument.fonts.ready;
     bind(f,key==='home');
     resolve(f);
    }catch(error){reject(error)}
  };
  f.srcdoc=materialize(key);
 });
}
function getPage(route){
 const key=route.key;
 if(cache.has(key)){
  const pair=cache.get(key);cache.delete(key);cache.set(key,pair);
  return pair.ready;
 }
 const f=document.createElement('iframe');
 f.title=route.label;f.className='scene';f.inert=true;f.dataset.page=key;
 f.style.visibility='hidden';
 stage.insertBefore(f,canvas);
 const item={f,ready:load(f,key)};
 cache.set(key,item);
 item.ready.then(()=>{
  for(const [k,old] of cache){
   if(cache.size<=4)break;
   if(old.f!==frame&&k!==key&&!old.f.onload){old.f.remove();cache.delete(k)}
  }
 });
 return item.ready;
}
function measure(){
 const w=stage.clientWidth,h=stage.clientHeight,r=Math.min(devicePixelRatio||1,1.75,2800/Math.max(w,h));
 canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);ctx.setTransform(r,0,0,r,0,0);
 const core=box(doc().getElementById('core'));
 core.r=Math.min(51,core.w*.125,core.h*.13,orbit().clientWidth*.09)*1.3;
 const planets=[...doc().querySelectorAll('.planet-link')].map(el=>({
  ...box(el.querySelector('.sphere')),sprite:el.querySelector('canvas'),
  color:({earth:'#68ffab',saturn:'#e6ff72',neptune:'#75f2ff',jupiter:'#a1ffac'})[el.dataset.planet]
 }));
 const heading=frame.contentDocument.querySelector('h1');
 const title=heading.textContent.trim(),target=box(heading.querySelector('svg')||heading);
 return {w,h,ctx,home,dest:frame,core,planets,heading,target,title,photos,light,cache:{},
  backdrop:current.id==='lensing'?backdrop(home):null,...chosen};
}
function update(){
 const op=active?'pause':p===1?'replay':!p?'launch':'resume';
 if(play.dataset.op!==op){
  const t={launch:'Launch',resume:'Resume',replay:'Replay',pause:'Pause'}[op];
  play.dataset.op=op;play.querySelector('span').textContent=t;play.title=t+' (Space)';play.setAttribute('aria-label',t);
 }
 range.value=Math.round(p*1000);
 range.style.setProperty('--p',p*100+'%');
 range.setAttribute('aria-valuetext',Math.round(100*p)+' percent');

 for(const select of [$('worlds'),$('route')]){
   select.value=pinned?.key??'';

 }
 $('world').title=pinned?'Pinned to '+pinned.label:p===1?'Random destination · '+chosen.label:'Pick a page or let the black hole surprise you';
 $('world').style.setProperty('--tone',pinned?.color??(p>.66?chosen.color:'#8effbf'));
 bar.classList.toggle('touring',touring);
}
function describe(){
 $('label').textContent=current.name;
 $('name').querySelector('b').textContent=current.no;
 document.querySelectorAll('.choice').forEach((el,i)=>el.setAttribute('aria-pressed',i===current.i));
 document.title=current.no+' '+current.name+' · Singularity';
 if(location.protocol!=='file:'){
  const url=new URL(location.href);url.search='';
  url.searchParams.set('jump',current.id);
  if(gallery.open)url.searchParams.set('gallery','1');
  if(pinned)url.searchParams.set('to',pinned.key);
  if(light)url.searchParams.set('theme','light');
  if(bar.hidden)url.searchParams.set('clean','1');
  history.replaceState(history.state,'',url);
 }
}
function appear(f,show,enabled,opacity){
 const st=f.style;
 st.cssText='visibility:'+(show?'visible':'hidden')+';pointer-events:'+(enabled?'auto':'none')+';opacity:'+opacity;
 f.inert=!enabled;
}
function render(value){
 const before=p;p=clamp(value);
 const moving=p>0&&p<1;
 if(moving&&document.activeElement?.tagName==='IFRAME'){stage.tabIndex=-1;stage.focus({preventScroll:true})}
 appear(home,p!==1,p===0,1);appear(frame,p!==0,p===1,p===1?1:0);
 freeze(p>0||gallery.open);
 canvas.hidden=!moving;stage.toggleAttribute('data-playing',moving);
 if(moving){
   if(!scene){positionHome();topOf(frame);scene=measure()}
   scene.p=p;
   ctx.clearRect(0,0,scene.w,scene.h);ctx.save();
   try{effects[current.id](scene)}finally{ctx.restore()}
 }else{
   scene=null;
   if(!p&&before)positionHome();
 }
 update();
}
function stop(){cancelAnimationFrame(raf);raf=0;active=null}
function endTour(){clearTimeout(timer);touring=false;bar.classList.remove('touring')}
function seek(value){endTour();stop();render(value)}
async function select(i,key,at=0){
 const n=++token,next=pickKey(key)??choose();
 stop();loading=true;
 const f=await getPage(next);
 if(n!==token)return false;
 if(frame&&frame!==f)appear(frame,false,false,0);
 frame=f;chosen=next;current=catalog[(i+catalog.length)%catalog.length];scene=null;
 positionHome();topOf(frame);describe();render(at);loading=false;
 return true;
}
function animate(){
 if(!ready||loading)return;
 stop();positionHome();topOf(frame);
 if(p===1)render(0);
 active={from:p,elapsed:0,last:performance.now(),duration:current.ms*(1-p)};
 update();raf=requestAnimationFrame(tick);
}
function tick(now){
 if(!active)return;
 active.elapsed+=Math.max(0,Math.min(now-active.last,100))*rate;
 active.last=now;
 const t=clamp(active.elapsed/active.duration);
 if(t<1){render(active.from+(1-active.from)*t);raf=requestAnimationFrame(tick);return}
 stop();render(1);
 if(!touring)return;
 if(current.i===9){endTour();showGallery();return}
 timer=setTimeout(()=>tourStep(current.i+1),900/rate);
}
async function tourStep(i){
 if(!touring)return;
 if(await select(i,(pinned??itinerary[i]??choose()).key)&&touring)timer=setTimeout(animate,340/rate);
}
function reset(){
 token++;loading=false;endTour();stop();render(0);positionHome();
 trigger().focus({preventScroll:true});
}
async function launch(natural=false){
 endTour();
 const route=choose();
 if(natural&&location.protocol!=='file:'){
   history.replaceState({orbit:true},'',location.href);history.pushState({trip:route.key},'',location.href);
 }
 if(await select(current.i,route.key)){
   if(natural&&(pref.matches||orbit().dataset.motion==='paused'))render(1);
   else animate();
 }
}
function toggle(){
 if(!ready||loading)return;
 endTour();
 if(active){stop();update();return}
 if(p===0)launch();else animate();
}
function replay(){endTour();stop();render(0);animate()}
async function pick(i){
 const mid=!active&&p>0&&p<1&&!gallery.open;
 endTour();
 if(gallery.open)gallery.close();
 const next=pinned??(mid?chosen:choose());
 if(!await select(i,next.key,mid?p:0))return;
 if(!mid&&!pref.matches)animate();
}
async function changeRoute(e){
 pinned=pickKey(e.target.value)??null;
 const mid=!active&&p>0&&p<1;
 endTour();
 if(await select(current.i,choose().key,gallery.open?0:mid?p:0)){
   if(!gallery.open&&!mid&&!pref.matches)animate();
 }
}
function showGallery(){
 endTour();stop();update();
 if(gallery.open){gallery.close();return}
 freeze(true);gallery.showModal();describe();
 const button=gallery.querySelector('[aria-pressed=true]');
 button?.focus({preventScroll:true});button?.scrollIntoView({block:'nearest'});
}
function hide(hidden){bar.hidden=hidden;$('restore').hidden=!hidden;if(ready)describe()}
function swapLight(){
 light=!light;
 freeze(false);setTheme();describe();
 if(p>0&&p<1){
  const mode=orbit().dataset.motion;
  if(mode==='running'){$('home').contentDocument.getElementById('motion').click();$('home').contentDocument.getElementById('motion').click()}
  scene=null;
 }
 render(p);
}
function shortcut(event){
 if(event.defaultPrevented||!ready||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
 const key=event.key.toLowerCase(),target=event.target;
 if(event.target===range&&['arrowleft','arrowright','arrowup','arrowdown','home','end','pageup','pagedown'].includes(key))return;
 if(key!=='escape'&&target.closest?.('input:not([type=range]),textarea,select,[contenteditable=true]'))return;
 if(key===' '&&target.closest?.('a,button,summary'))return;
 if(key==='escape'){
   if(gallery.open)gallery.close();else if(bar.hidden)hide(false);else reset();
 }else if(key==='g')showGallery();
 else if(/^\d$/.test(key))pick(Number(key)-1);
 else if(key==='arrowleft'||key==='arrowright'){
   if(target.closest?.('[data-project-carousel]')&&p===1)return;
   pick(current.i+(key==='arrowleft'?-1:1));
 }else if(gallery.open)return;
 else if(key==='h')hide(!bar.hidden);
 else if(key==='l')swapLight();
 else if(key==='r')replay();
 else if(key===' '&&(p!==1||event.currentTarget===window))toggle();
 else return;
 event.preventDefault();
}
for(const id of ['route','worlds']){
 const select=$(id);
 select.add(new Option(id==='worlds'?'Random':'Random page',''));
 let prev,group;
 for(const route of routes){
  if(prev!==route.group){prev=route.group;group=document.createElement('optgroup');group.label=prev;select.append(group)}
  group.append(new Option(route.label,route.key));
 }
 select.onchange=changeRoute;
}
catalog.forEach(row=>{
 const el=document.createElement('button');el.className='choice';el.type='button';
 el.innerHTML='<img alt=""><strong><span class="number">'+row.no+'</span>'+row.name+'</strong><small>'+row.detail+'</small>';
 if(thumbs[row.i])el.firstChild.src=thumbs[row.i];
 el.onclick=()=>pick(row.i);$('all').append(el);
});
$('prev').onclick=()=>pick(current.i-1);$('next').onclick=()=>pick(current.i+1);
$('browse').onclick=$('name').onclick=showGallery;
$('close').onclick=()=>gallery.close();
gallery.addEventListener('close',()=>{freeze(p>0);describe()});
gallery.addEventListener('click',e=>{if(e.target===gallery)gallery.close()});
$('tour').onclick=()=>{endTour();gallery.close();touring=true;itinerary=tourRoutes();tourStep(0)};
$('start').onclick=reset;
$('speed').onclick=()=>{rate=rate===1?.5:rate===.5?1.5:1;$('speed').textContent=rate+'×'};
play.onclick=canvas.onclick=toggle;
$('hide').onclick=()=>hide(true);$('restore').onclick=()=>hide(false);$('light').onclick=swapLight;
range.addEventListener('pointerdown',()=>{stop();endTour();update()});
range.oninput=()=>seek(+range.value/1000);
window.addEventListener('keydown',shortcut);
window.addEventListener('popstate',e=>{
 if(!ready)return;
 if(gallery.open)gallery.close();
 if(e.state?.trip)select(current.i,e.state.trip,1);else reset();
});
document.addEventListener('visibilitychange',()=>{if(active)active.last=performance.now()});
pref.addEventListener('change',()=>{if(pref.matches&&active)seek(1)});
new ResizeObserver(()=>{
 if(!ready)return;
 cancelAnimationFrame(queued);
 queued=requestAnimationFrame(()=>{if(p!==1)positionHome();if(p>0&&p<1){scene=null;render(p)}});
}).observe(stage);
hide(params.has('clean'));bar.inert=true;
window.openPage=path=>{const route=pickKey(path);if(route)select(current.i,route.key,1)};
chosen=choose();
await Promise.all([load(home,'home'),getPage(chosen),document.fonts.ready,...Object.entries(window.lab.photos).map(([k,url])=>{
 if(!url)return;const img=photos[k]=new Image();img.src=url;return img.decode();
})]);
await new Promise(requestAnimationFrame);positionHome();await new Promise(requestAnimationFrame);
ready=true;bar.inert=false;await select(current.i,chosen.key,+params.get('at')||0);
window.singularity={select,seek,go:animate,reset,swapLight,catalog,routes,
 get progress(){return p},get design(){return current.id},get page(){return chosen.key},get playing(){return !!active},get touring(){return touring}};
$('wait').hidden=true;document.body.dataset.ready='';
if(params.has('gallery')||!params.size)showGallery();else if(params.has('play')&&!pref.matches)animate();
