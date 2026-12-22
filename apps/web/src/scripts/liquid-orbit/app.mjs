import {stepMass} from "./weight.mjs";
import {chooseJourney} from "./journeys.mjs";
import {orbitBounds,orbitClearance} from "./geometry.mjs";
import {paintFerro} from "./ferro.mjs";
const cube=document.getElementById("cube-trigger"), journeyStatus=document.getElementById("journey-status");
let cubeHover=false,journey=null,navTimer=0;
const stage=document.getElementById("stage"), canvas=document.getElementById("core"), c=canvas.getContext("2d");
const slot=document.getElementById("preview-slot");
const reveal=document.getElementById("reveal-card"), link=document.getElementById("card-link"), closeBtn=document.getElementById("close");
const planetButtons=[...stage.querySelectorAll("[data-planet]")];
const planets=[
 ["01 / FIELD NOTES","Writing","Notes on byte order and Linux on IBM\u00a0Z.","Open journal","/blog/"],
 ["02 / EXPERIENCE","Résumé","IBM\u00a0Z I/O enablement and Linux on s390x.","View résumé","/resume/"],
 ["03 / BACKGROUND","About","Computer engineering at NJIT.","Read about me","/about/"],
 ["04 / WORKBENCH","Projects","Explore SimpleJim, an offline Android lift log.","Browse projects","/projects/"]
];
const pref=window.matchMedia("(prefers-reduced-motion: reduce)"), motion=document.getElementById("motion");
let stageWidth=0,stageHeight=0,bounds,inView=true;
let fadeTimer=0,openingVelocity=0;
const fadeMs=240;
let active=-1, pinned=-1, objectTime=0, orbitTime=0, opening=0, w=0,h=0,frame=0,last=0,paused=pref.matches,suppressFocus=false;
function setCard(i){
 if(active===i||journey) return;
 clearTimeout(fadeTimer);fadeTimer=0;
 active=i;
 planetButtons.forEach((x,k)=>x.setAttribute("aria-expanded",String(k===i)));
 stage.dataset.reveal=i<0?"closed":"open";
 updateCardVisibility();
 if(i>=0){
  reveal.hidden=false;
  const [num,title,copy,label,url]=planets[i];
  document.getElementById("card-index").textContent=num;
  document.getElementById("card-title").textContent=title;
  document.getElementById("card-copy").textContent=copy;
  link.textContent=label;link.href=url;
  reveal.scrollTop=0;
 }else if(paused||pref.matches){
  reveal.hidden=true;
 }else{
  fadeTimer=setTimeout(()=>{if(active<0){reveal.hidden=true;}fadeTimer=0;},fadeMs);
 }
 refresh();
}
function dismiss(focus=false){
 const lastPlanet=active;pinned=-1;cube.inert=false;setCard(-1);
 if(focus && lastPlanet>=0){suppressFocus=true;planetButtons[lastPlanet].focus();suppressFocus=false;}
}
planetButtons.forEach((btn,i)=>{
 btn.setAttribute("aria-controls","reveal-card");
 btn.setAttribute("aria-expanded","false");
 btn.addEventListener("pointerenter",e=>{if(e.pointerType!=="touch"&&pinned<0)setCard(i);});
 btn.addEventListener("pointerleave",e=>{if(e.pointerType!=="touch"&&pinned<0&&active===i&&!btn.matches(":focus-visible"))dismiss();});
 btn.addEventListener("pointercancel",()=>{if(pinned<0&&active===i&&!btn.matches(":focus-visible"))dismiss();});
 btn.addEventListener("focus",()=>{if(!suppressFocus&&pinned<0&&btn.matches(":focus-visible"))setCard(i);});
 btn.addEventListener("blur",()=>{if(pinned<0&&active===i&&!btn.matches(":hover"))dismiss();});
 btn.addEventListener("click",e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
  e.preventDefault();if(journey)return;
  if(pinned===i){dismiss();return;}
  pinned=i;
  cube.inert=true;
  setCard(i);
  // Only a pin may move the page. Large text can also scroll inside the card.
  const nearest={block:"nearest",inline:"nearest",behavior:"instant"};
  reveal.scrollIntoView(nearest);
  if(btn.matches(":focus-visible")){
   link.focus({preventScroll:true});
   link.scrollIntoView(nearest);
  }
 });
 btn.addEventListener("keydown",e=>{if(e.key===" "){e.preventDefault();btn.click();}});
});
stage.addEventListener("pointerleave",()=>{if(pinned<0&&!planetButtons[active]?.matches(":focus-visible"))dismiss();});
stage.addEventListener("focusout",e=>{if(!stage.contains(e.relatedTarget))dismiss();});
stage.addEventListener("keydown",e=>{
 if(e.key!=="Escape")return;
 if(journey){e.preventDefault();cancelJourney();return;}
 if(active>=0){e.preventDefault();dismiss(true);}
});
cube.addEventListener("pointerenter",e=>{if(e.pointerType!=="touch"){cubeHover=true;refresh();}});
cube.addEventListener("pointerleave",()=>{cubeHover=false;refresh();});
cube.addEventListener("pointercancel",()=>{cubeHover=false;refresh();});
// Tabbing past a hovered planet must expose the focused center control.
cube.addEventListener("focus",()=>{if(active>=0&&pinned<0)dismiss();});
cube.addEventListener("click",()=>{
 if(journey)return;
 const pick=chooseJourney();if(!pick)return;
 dismiss();
 if(paused||pref.matches){window.location.assign(pick.url);return;}
 journey=pick;
 stage.dataset.journey=pick.mode;
 stage.style.setProperty("--trip-time",pick.ms+"ms");
 cube.setAttribute("aria-disabled","true");
 journeyStatus.textContent="Opening a surprise page on patrykopilka.me.";
 refresh();
 navTimer=setTimeout(()=>window.location.assign(pick.url),pick.ms);
});
function cancelJourney(){
 clearTimeout(navTimer);navTimer=0;journey=null;
 delete stage.dataset.journey;cube.removeAttribute("aria-disabled");
 journeyStatus.textContent="Surprise navigation canceled.";
 refresh();
}
window.addEventListener("pageshow",e=>{if(e.persisted&&journey)cancelJourney();});
// Keyboard focus gets a visible ring. Only hovering the center opens the vortex.
function isOpening(){return active<0&&!journey&&cubeHover;}
closeBtn.addEventListener("click",()=>dismiss(true));
function setMotion(p){
 paused=p;stage.dataset.motion=p?"paused":"running";
 motion.textContent=p?"Resume motion":"Pause motion";refresh();
}
motion.addEventListener("click",()=>setMotion(!paused));pref.addEventListener("change",e=>setMotion(e.matches));
function updateCardVisibility(){
 const ready=active>=0;
 if((stage.dataset.cardReady==="true")!==ready)stage.dataset.cardReady=String(ready);
 reveal.inert=!ready;
}
function size(){
 const box=canvas.getBoundingClientRect(), pixel=Math.min(devicePixelRatio||1,1.75);
 w=box.width;h=box.height;
 stageWidth=stage.clientWidth;stageHeight=stage.clientHeight;
 const nodeBounds=planetButtons.map(btn=>[Math.max(btn.offsetWidth/2,btn.querySelector(".sphere").offsetWidth*(btn.dataset.planet==="saturn"?.75:.5)),btn.offsetHeight/2]);
 bounds=orbitBounds(stageWidth,stageHeight,nodeBounds,[slot.offsetWidth/2,slot.offsetHeight/2]);
 canvas.width=Math.max(1,Math.round(w*pixel));canvas.height=Math.max(1,Math.round(h*pixel));
 c?.setTransform(pixel,0,0,pixel,0,0);refresh();
}
function draw(){
 if(!w||!h||!stageWidth||!stageHeight)return;
 const {centers,clearance}=orbitClearance(orbitTime,bounds);
 planetButtons.forEach((x,i)=>{const pos=centers[i];x.style.setProperty("--x",(50+100*pos.x/stageWidth)+"%");x.style.setProperty("--y",(50+100*pos.y/stageHeight)+"%");});
 if(!c)return;
 const scale=Math.max(0,Math.min(w*.25,h*.29,78,stageWidth*.145,(clearance-12)/2.8));
 c.clearRect(0,0,w,h);
 if(scale>=1){paintFerro(c,w,h,scale,objectTime,opening);if(!stage.dataset.coreRendered)stage.dataset.coreRendered="true";}
}
function tick(now){
 frame=0;if(paused||document.hidden||!inView){last=0;return;}
 const dt=last?Math.min(.045,(now-last)/1000):.016;last=now;
 objectTime+=dt;if(pinned<0)orbitTime+=dt;const target=Number(isOpening());
 [opening,openingVelocity]=stepMass(opening,target?openingVelocity:Math.min(0,openingVelocity),target,dt);
 draw();frame=requestAnimationFrame(tick);
}
function refresh(){
 if(paused||document.hidden||!inView){
  if(frame)cancelAnimationFrame(frame);frame=0;last=0;
  if(paused&&inView&&!document.hidden){opening=Number(isOpening());openingVelocity=0;draw();}
 }else if(!frame){last=0;frame=requestAnimationFrame(tick);}
}
document.addEventListener("visibilitychange",refresh);
new IntersectionObserver(([entry])=>{
 inView=entry.isIntersecting;
 refresh();
}).observe(stage);
const resizeObserver=new ResizeObserver(size);
resizeObserver.observe(canvas);
resizeObserver.observe(stage);
resizeObserver.observe(slot);
size();setMotion(paused);
motion.hidden=false;cube.hidden=false;
