import {worlds,catalog} from './catalog.mjs';
import * as film from './film.mjs';
import * as paper from './paper.mjs';
import * as machines from './machines.mjs';
import * as core from './core.mjs';
const effects={...film,...paper,...machines,...core};
const $=id=>document.getElementById(id);
const stage=$('stage'),home=$('home'),canvas=$('fx'),ctx=canvas.getContext('2d');
const gallery=$('gallery'),bar=$('controls'),play=$('play'),range=$('position');
const pref=matchMedia('(prefers-reduced-motion: reduce)');
const params=new URL(location.href).searchParams;
const [open,auto,bare]=['gallery','play','clean'].map(k=>params.has(k));
let current=catalog.find(v=>[v.no,v.id].includes(params.get('return')))??catalog[0];
let world=worlds.find(v=>[v.key,v.folder].includes(params.get('planet')))??worlds[0];
const frames=new Map([['home',home]]);
let light=params.get('theme')==='light',ready=false,p=0,rate=1,active=null,raf=0,scene=null,frozen=false,queued=0;
let incoming=false,tour=false,wait=0,pan=0,pausedByUser=false;
const dest=()=>frames.get(world.key);
const orb=()=>home.contentDocument.getElementById('orbital');
const button=()=>home.contentDocument.getElementById('motion');
const link=()=>home.contentDocument.querySelector('[data-planet="'+world.key+'"]');
const moveTop=(frame,y=0)=>frame.contentWindow.scrollTo({top:y,behavior:'instant'});
const clamp=x=>Math.max(0,Math.min(1,x));
function positionHome(){
 const d=home.contentDocument;
 if(d.documentElement.hasAttribute('data-starfall')){
   if(d.activeElement===orb())d.activeElement.blur();
   orb().focus({preventScroll:true});
 }
 const r=orb().getBoundingClientRect();
 if(Math.abs(r.top)>1)moveTop(home,home.contentWindow.scrollY+r.top);
}
function freeze(hold){
 const stage=home.contentDocument.getElementById('stage');
 if(hold && !frozen && stage.dataset.motion==='running'){
   frozen=true;button().click();button().textContent='Pause motion';
 }else if(!hold && frozen){
   frozen=false;
   if(!pref.matches && !pausedByUser && stage.dataset.motion==='paused')button().click();
 }
}
function appear(frame,show,interactive){
 frame.removeAttribute('style');
 frame.style.visibility=show?'visible':'hidden';
 frame.inert=!interactive;
 frame.style.pointerEvents=interactive?'auto':'none';
}
function update(){
 range.value=Math.round(p*1000);
 range.style.setProperty('--p',p*100+'%');
 range.setAttribute('aria-valuetext',Math.round(100*p)+' percent home to '+world.name);
 const action=active?'pause':p===1?'replay':p===0?'home':'resume';
 if(play.dataset.op!==action){
   const t={pause:'Pause',resume:'Resume',home:'Go home',replay:'Replay'}[action];
   play.dataset.op=action;play.querySelector('span').textContent=t;
   play.title=t+' (Space)';play.setAttribute('aria-label',t);
 }
 const heading=incoming?'Signature':current.name;
 if($('label').textContent!==heading){
   $('label').textContent=heading;
   $('name').querySelector('.counter').innerHTML=incoming?'TO '+world.label.toUpperCase():'<b>'+current.no+'</b> / 10';
 }
 bar.classList.toggle('touring',tour);
}
function describe(){
 $('worlds').value=world.key;
 $('world').style.setProperty('--tone',world.color);
 $('light').setAttribute('aria-pressed',light);
 document.querySelectorAll('.choice').forEach((el,i)=>{
   el.setAttribute('aria-pressed',i===current.i);
   const img=el.querySelector('img');
   if(img.dataset.world!==world.key){
     img.dataset.world=world.key;
     img.src=window.embedded?.thumbs[world.key][i]??'thumbs/'+world.key+'-'+catalog[i].no+'.jpg';
   }
 });
 document.querySelectorAll('.route').forEach((el,i)=>el.setAttribute('aria-pressed',worlds[i]===world));
 document.title=current.no+' '+current.name+' · '+world.label+' → '+world.name+' · Homeward';
 if(location.protocol!=='file:'){
   const url=new URL(location.href);url.search='';
   url.searchParams.set('return',current.id);url.searchParams.set('planet',world.key);
   if(light)url.searchParams.set('theme','light');
   if(bar.hidden)url.searchParams.set('clean','1');
   history.replaceState(history.state,'',url);
 }
}
const box=el=>{const b=el.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,r:b.width/2,w:b.width,h:b.height}};
function measure(){
 const w=stage.clientWidth,h=stage.clientHeight,dpr=Math.min(devicePixelRatio||1,1.75,3000/Math.max(w,h));
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
 const node=link(),sphere=node.querySelector('.sphere'),sprite=sphere.querySelector('canvas');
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
 scene={w,h,ctx,home,dest:dest(),node,sphere,planet,core,heading,target,sprite,globe,cache:{},light,...world};
}
function render(value){
 const before=p,focused=document.activeElement===stage || document.activeElement?.tagName==='IFRAME';
 p=clamp(value);
 const flying=p>0&&p<1;
 if(flying&&focused&&document.activeElement!==stage){stage.tabIndex=-1;stage.focus({preventScroll:true})}
 if(flying && !scene){moveTop(dest());positionHome()}
 freeze(gallery.open||(!active&&p!==1));
 appear(home,p>0,p===1);appear(dest(),p<1,p===0);
 dest().style.opacity=1;
 const body=home.contentDocument.body;
 body.toggleAttribute('data-leaving',flying);
 canvas.hidden=!flying;
 if(flying){
   if(!scene)measure();
   scene.node.setAttribute('data-takeoff','');
   Object.assign(scene.planet,box(scene.sphere));
   body.style.setProperty('--caption',clamp(1-(1-p)*4));
   body.style.setProperty('--chosen',clamp(1-(1-p)*9));
   ctx.clearRect(0,0,scene.w,scene.h);ctx.save();
   scene.p=p;
   try {effects[incoming?'reprise':current.id](scene);if(!incoming)core.landing(scene)}
   finally{ctx.restore()}
 }else{
   scene?.node.removeAttribute('data-takeoff');scene=null;
   if(p===1&&before!==1)positionHome();
   if(before!==p&&focused){
     const el=p?link():dest().contentDocument.querySelector('h1');
     if(!p)el.tabIndex=-1;
     el.focus({preventScroll:true});
   }
 }
 update();
}
function stop(){cancelAnimationFrame(raf);cancelAnimationFrame(pan);pan=raf=0;active=null}
function endTour(){clearTimeout(wait);tour=false;bar.classList.remove('touring')}
function seek(value){endTour();stop();incoming=false;render(value)}
function go(to,explicit=true){
 stop();
 if(!ready)return;
 if(pref.matches&&!explicit || Math.abs(to-p)<.001){seek(to);return}
 positionHome();
 const y=dest().contentWindow.scrollY;
 if(y>1 && p===0 && !pref.matches){
    const begin=performance.now();
    function step(now){
      const t=clamp((now-begin)/350);
      moveTop(dest(),y*(1-t)**3);
      if(t<1)pan=requestAnimationFrame(step);else start();
    }
    pan=requestAnimationFrame(step);
 }else start();
 function start(){
   moveTop(dest());freeze(false);
   active={from:p,to,elapsed:0,last:performance.now(),duration:Math.max(320,(incoming?1990:current.ms)*Math.abs(to-p)**.8)};
   update();raf=requestAnimationFrame(tick);
 }
}
function tick(now){
 if(!active)return;
 active.elapsed+=Math.max(0,Math.min(now-active.last,100))*rate;active.last=now;
 const t=clamp(active.elapsed/active.duration);
 if(t===1){
   const end=active.to;
   stop();incoming=false;render(end);
   if(tour&&current.i===9)endTour();
   if(tour)wait=setTimeout(()=>{
     setView(catalog[current.i+1],world,0);
     wait=setTimeout(()=>go(1),420/rate);
   },750/rate);
   return;
 }
 render(active.from+(active.to-active.from)*t);raf=requestAnimationFrame(tick);
}
function replay(){endTour();setView(current,world);go(1)}
function toggle(){
 endTour();
 if(active){stop();freeze(true);update();return}
 if(p===1)replay();else go(incoming?0:1);
}
function setView(option,route,at=0){
 if(!ready)return;
 stop();
 scene?.node.removeAttribute('data-takeoff');
 scene=null;incoming=false;
 world=route;current=option;
 for(const [key,frame] of frames)if(key!=='home'&&key!==world.key)appear(frame,false,false);
 positionHome();moveTop(dest());describe();render(at);
}
function pick(i,route=world){
 if(!ready)return;
 const mid=!active&&p>.004&&p<.996;
 endTour();
 if(gallery.open)gallery.close();
 setView(catalog[(i+catalog.length)%catalog.length],route,mid?p:0);
 if(!mid&&!pref.matches)go(1);
}
function depart(route,entry=true){
 endTour();setView(current,route,1);
 if(entry&&location.protocol!=='file:'){
   history.replaceState({orbit:true},'',location.href);
   history.pushState({page:route.key},'',location.href);
 }
 incoming=true;go(0,false);
}
function returnHome(){
 endTour();incoming=false;
 if(p===1)positionHome();else go(1,false);
}
function showGallery(){
 if(!ready)return;
 if(gallery.open){gallery.close();return}
 endTour();stop();update();freeze(true);gallery.showModal();
 const chosen=gallery.querySelector('.choice[aria-pressed=true]');
 chosen.focus({preventScroll:true});chosen.scrollIntoView({block:'nearest'});
}
function hide(hidden){bar.hidden=hidden;$('restore').hidden=!hidden;if(ready)describe()}
function reposition(){
 if(!ready)return;
 cancelAnimationFrame(queued);
 queued=requestAnimationFrame(()=>{
   if(p!==1)positionHome();
   if(p>0&&p<1){scene=null;render(p)}
 });
}
function shortcut(event){
 if(!ready||event.altKey||event.metaKey||event.ctrlKey||event.shiftKey||event.defaultPrevented)return;
 const key=event.key.toLowerCase();
 if(event.target===range&&['arrowleft','arrowright','arrowup','arrowdown','home','end','pageup','pagedown'].includes(key))return;
 if(event.target!==range&&event.target.closest?.('input,textarea,select,[contenteditable=true]')&&key!=='escape')return;
 if(key===' '&&event.target.closest?.('button,a,summary'))return;
 if(key==='escape'){
   if(gallery.open)gallery.close();else if(bar.hidden)hide(false);else seek(0);
 }else if(key==='g')showGallery();
 else if(/^\d$/.test(key))pick(Number(key)-1);
 else if(key==='arrowleft'||key==='arrowright'){
   if(event.target.closest?.('[data-project-carousel]')&&p===0)return;
   pick(current.i+(key==='arrowleft'?-1:1));
 }else if(gallery.open)return;
 else if(key==='h')hide(!bar.hidden);
 else if(key==='r')replay();
 else if(key==='l')swapLight();
 else if(key===' ' && (p!==1 || event.currentTarget===window))toggle();
 else return;
 event.preventDefault();
}
function swapLight(){
 light=!light;home.contentWindow.tone(light);describe();
 if(p>0&&p<1){scene=null;render(p)}
}
function bind(frame,key){
 const d=frame.contentDocument;
 frame.contentWindow.addEventListener('keydown',shortcut);
 if(key==='earth'){
   const back=d.createElement('a');
   back.href='/#orbital';back.className='orbit-return';
   back.textContent='← Home';back.setAttribute('aria-label','Return home to Earth');
   d.querySelector('.horizon').append(back);
 }
 if(key==='home')button().addEventListener('click',e=>{
   if(e.isTrusted)pausedByUser=d.getElementById('stage').dataset.motion==='paused';
 });
 d.addEventListener('click',event=>{
   const a=event.target.closest('a[href]');
   if(!a||event.defaultPrevented||event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const path=a.getAttribute('href');
   if(a.matches('.planet-link')){
     event.preventDefault();depart(worlds.find(x=>x.key===a.dataset.planet));return;
   }
   if(path==='/'||path==='/#orbital'){event.preventDefault();returnHome();return}
   const next=worlds.find(x=>path==='/'+x.folder+'/');
   if(next){
     event.preventDefault();
     if(key==='home')depart(next);else{endTour();setView(current,next)}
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
 },true);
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
 btn.style.setProperty('--tone',route.color);btn.innerHTML='<i></i>'+route.label+'<em>→ '+route.name+'</em>';
 btn.onclick=()=>{setView(current,route);freeze(true)};
 $('routes').append(btn);
}
catalog.forEach(row=>{
 const el=document.createElement('button');el.className='choice';el.type='button';
 el.innerHTML='<img alt=""><strong><span class="number">'+row.no+'</span>'+row.name+'</strong><small>'+row.detail+'</small>';
 el.onclick=()=>pick(row.i);$('all').append(el);
});
$('prev').onclick=()=>pick(current.i-1);$('next').onclick=()=>pick(current.i+1);
$('browse').onclick=$('name').onclick=showGallery;
$('close').onclick=()=>gallery.close();
gallery.addEventListener('close',()=>freeze(!active&&p!==1));
gallery.addEventListener('click',e=>{if(e.target===gallery)gallery.close()});
$('tour').onclick=()=>{
 endTour();gallery.close();tour=true;setView(catalog[0],world);wait=setTimeout(()=>go(1),390);
};
$('worlds').onchange=e=>pick(current.i,worlds.find(w=>w.key===e.target.value));
$('start').onclick=()=>{endTour();setView(current,world)};
$('speed').onclick=()=>{rate=rate===1?.5:rate===.5?1.5:1;$('speed').textContent=rate+'×'};
play.onclick=toggle;
$('hide').onclick=()=>hide(true);$('restore').onclick=()=>hide(false);$('light').onclick=swapLight;
range.addEventListener('pointerdown',()=>{stop();endTour();freeze(true);update()});
range.oninput=()=>seek(+range.value/1000);
window.addEventListener('keydown',shortcut);
window.addEventListener('popstate',e=>{
 if(!ready)return;
 if(gallery.open)gallery.close();
 if(e.state?.orbit)returnHome();
 else if(e.state?.page)depart(worlds.find(w=>w.key===e.state.page)??world,false);
});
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
window.homeward={
 seek,go,stop,select:(i,key,at=0)=>setView(catalog[i],worlds.find(w=>w.key===key)??world,at),
 get progress(){return p}, get design(){return current.id}, get planet(){return world.key}
};
$('wait').hidden=true;document.body.dataset.ready='';
if(open||!params.size)showGallery();else if(auto&&!pref.matches)go(1);
