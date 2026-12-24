import {drawPaths,designs} from './designs.mjs';

const byId = id=>document.getElementById(id);
const page=byId('orbital'),stage=byId('stage'),gallery=byId('gallery'),motion=byId('motion');
const url = new URL(location.href);
const params=url.searchParams;
let current=designs.find(({id})=>params.get('design')===id)??designs[0];
export const light=new EventTarget();
light.matches=params.has('theme')?params.get('theme')==='light':window.matchMedia('(prefers-color-scheme: light)').matches;
const paths=document.createElement('canvas');
paths.id='paths';paths.setAttribute('aria-hidden','true');
const routes=paths.getContext('2d');
const globes=[...stage.querySelectorAll('.sphere')].map(node=>{
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=360; canvas.setAttribute('aria-hidden','true');
  node.append(canvas);return canvas.getContext('2d');
});
let redraw,lastPaint=-1,width,height,ratio,playing;
function update(){
  document.body.dataset.study=current.id;
  document.body.dataset.tone=light.matches?'light':'dark';
  byId('counter').textContent=current.no;
  byId('study-name').textContent=current.name;
  gallery.querySelectorAll('.choice').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===current.index)));
  lastPaint=-1;
  params.set('design',current.id);
  params.set('theme',document.body.dataset.tone);
  url.hash=location.hash;
  if(location.protocol!=='file:')history.replaceState(null,'',url);
  redraw?.();
}
function select(idx){
  current=designs[(idx+designs.length)%designs.length];
  if(gallery.open)gallery.close();
  update();
}
function toggleTheme(){
  light.matches=!light.matches;
  light.dispatchEvent(new Event('change'));
  update();
}
function paintGlobe(ctx,paint,i,t,lit){
  const half=ctx.canvas.width/2;
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,half*2,half*2);
  ctx.save();
  ctx.setTransform(half/96,0,0,half/96,half,half);
  paint(ctx,i,t,light.matches,lit);
  ctx.restore();
}
function showGallery(){
  if(gallery.open)return;
  playing=stage.dataset.motion==='running';
  if(playing)motion.click();
  gallery.showModal();
  gallery.querySelectorAll('canvas').forEach((canvas,j)=>{
    const ctx=canvas.getContext('2d'), i=j%4;
    paintGlobe(ctx,designs[Math.floor(j/4)].paint,i,2,[2.4,3.9,.8,-.8][i]);
  });
  gallery.querySelector('[aria-pressed=true]').focus({preventScroll:true});
}
function start(draw){
  stage.prepend(paths);
  const controls=byId('studies');
  page.append(controls);
  controls.hidden=false;
  const grid=gallery.querySelector('.choices');
  designs.forEach(({name,detail,no,index})=>{
    const btn=document.createElement('button');
    btn.className='choice';
    btn.innerHTML='<span class="mini">'+('<canvas width="180" height="180" aria-hidden="true"></canvas>').repeat(4)+'</span><span class="description"><b>'+no+'</b><strong>'+name+'</strong><small>'+detail+'</small></span>';
    btn.addEventListener('click',()=>select(index));grid.append(btn);
  });
  byId('browse').onclick=showGallery;
  byId('previous').onclick=()=>select(current.index-1);
  byId('next').onclick=()=>select(current.index+1);
  byId('tone').onclick=toggleTheme;
  byId('dismiss').onclick=()=>gallery.close();
  gallery.addEventListener('click',e=>{if(e.target===gallery)gallery.close()});
  gallery.addEventListener('close',()=>{if(playing)motion.click()});
  gallery.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});
  function clean(hide){
    document.body.classList.toggle('hide-studies',hide);
    controls.hidden=hide;
  }
  clean(params.has('clean'));
  document.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||scrollY<innerHeight*.55)return;
    const key=e.key.toLowerCase();
    if(key==='arrowleft'||key==='arrowright')select(current.index+(key==='arrowleft'?-1:1));
    else if(/^[0-9]$/.test(key))select(Number(key)-1);
    else if(key==='g')gallery.open?gallery.close():showGallery();
    else if(key==='l'&&!gallery.open)toggleTheme();
    else if(key==='h'&&!gallery.open)clean(!controls.hidden);
    else if(key==='escape'&&controls.hidden)clean(false);
    else return;
    e.preventDefault();
  });
  const openOnLoad=params.has('gallery');
  params.delete('gallery');
  update();
  redraw=draw;
  if(openOnLoad||location.protocol==='file:'){
    requestAnimationFrame(()=>{
      page.scrollIntoView({behavior:'instant'});
      if(openOnLoad)showGallery();
    });
  }
}
function paint(t,centers,{rx,ry},w,h,r){
  const dpr=Math.min(window.devicePixelRatio||1,1.6);
  const resized=w!==width||h!==height||ratio!==dpr;
  if(resized){
    width=w;height=h;ratio=dpr;
    paths.width=Math.round(w*dpr);paths.height=Math.round(h*dpr);
    routes.setTransform(dpr,0,0,dpr,w*dpr/2,h*dpr/2);
  }
  if(!resized&&lastPaint>=0&&t-lastPaint<.033)return;
  lastPaint=t;
  routes.clearRect(-w/2,-h/2,w,h);
  drawPaths(routes,current,centers,rx,ry,r,t,light.matches);
  centers.forEach(({x,y},i)=>paintGlobe(globes[i],current.paint,i,t,Math.atan2(-y,-x)));
}
export const studio={start,paint};
