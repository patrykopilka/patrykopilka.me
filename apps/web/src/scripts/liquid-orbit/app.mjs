import {stepMass} from "./weight.mjs";
import {chooseJourney} from "./journeys.mjs";
import {orbitBounds,orbitClearance} from "./geometry.mjs";
import {initBlackHole} from "./black-hole.mjs";
import {setupOrbitalLife} from "../orbital-life.mjs";
const trigger=document.getElementById("black-hole-trigger"), journeyStatus=document.getElementById("journey-status");
let holeHover=false,journey=null,navTimer=0;
const stage=document.getElementById("stage"), canvas=document.getElementById("core"), c=canvas.getContext("2d");
const paintBlackHole=c && initBlackHole();
const pauseLife=setupOrbitalLife();
const planetLinks=[...stage.querySelectorAll("[data-planet]")];
const pref=window.matchMedia("(prefers-reduced-motion: reduce)"), motion=document.getElementById("motion");
let stageWidth=0,stageHeight=0,bounds,inView=true;
let time=0,opening=0,openingVelocity=0,w=0,h=0,frame=0,last=0,paused=pref.matches;
stage.addEventListener("keydown",e=>{
 if(e.key==="Escape"&&journey){e.preventDefault();cancelJourney();}
});
trigger.addEventListener("pointerenter",e=>{if(e.pointerType!=="touch"){holeHover=true;refresh();}});
trigger.addEventListener("pointerleave",()=>{holeHover=false;refresh();});
trigger.addEventListener("pointercancel",()=>{holeHover=false;refresh();});
trigger.addEventListener("click",()=>{
 if(journey)return;
 const pick=chooseJourney();if(!pick)return;
 if(paused||pref.matches){window.location.assign(pick.url);return;}
 journey=pick;
 stage.dataset.journey=pick.mode;
 stage.style.setProperty("--trip-time",pick.ms+"ms");
 trigger.setAttribute("aria-disabled","true");
 journeyStatus.textContent="Opening a surprise page on patrykopilka.me.";
 refresh();
 navTimer=setTimeout(()=>window.location.assign(pick.url),pick.ms);
});
function cancelJourney(){
 clearTimeout(navTimer);navTimer=0;journey=null;
 delete stage.dataset.journey;trigger.removeAttribute("aria-disabled");
 journeyStatus.textContent="Surprise navigation canceled.";
 refresh();
}
window.addEventListener("pageshow",e=>{if(e.persisted&&journey)cancelJourney();});
// Keyboard focus gets a visible ring. Only hovering the center opens the vortex.
function isOpening(){return !journey&&holeHover;}
function setMotion(p){
 paused=p;pauseLife(p);stage.dataset.motion=p?"paused":"running";
 motion.textContent=p?"Resume motion":"Pause motion";refresh();
}
motion.addEventListener("click",()=>setMotion(!paused));pref.addEventListener("change",e=>setMotion(e.matches));
function size(){
 const box=canvas.getBoundingClientRect(), pixel=Math.min(devicePixelRatio||1,1.75);
 w=box.width;h=box.height;
 stageWidth=stage.clientWidth;stageHeight=stage.clientHeight;
 const nodeBounds=planetLinks.map(btn=>[Math.max(btn.offsetWidth/2,btn.querySelector(".sphere").offsetWidth*(btn.dataset.planet==="saturn"?.75:.5)),btn.offsetHeight/2]);
 bounds=orbitBounds(stageWidth,stageHeight,nodeBounds);
 canvas.width=Math.max(1,Math.round(w*pixel));canvas.height=Math.max(1,Math.round(h*pixel));
 c?.setTransform(pixel,0,0,pixel,0,0);refresh();
}
function draw(){
 if(!w||!h||!stageWidth||!stageHeight)return;
 const {centers,clearance}=orbitClearance(time,bounds);
 planetLinks.forEach((x,i)=>{const pos=centers[i];x.style.setProperty("--x",(50+100*pos.x/stageWidth)+"%");x.style.setProperty("--y",(50+100*pos.y/stageHeight)+"%");});
 if(!c)return;
 // Keep the bright ring inside the planets, with room for the fainter outer dust.
 const radius=Math.min(51,w*.125,h*.13,stageWidth*.09,(clearance-6)/1.8);
 c.clearRect(0,0,w,h);
 if(radius>=1){
  paintBlackHole(c,w,h,radius,time,opening);
  if(!stage.dataset.coreRendered)stage.dataset.coreRendered="true";
 }
}
function tick(now){
 frame=0;if(paused||document.hidden||!inView){last=0;return;}
 const dt=last?Math.min(.045,(now-last)/1000):.016;last=now;
 time+=dt;const target=Number(isOpening());
 [opening,openingVelocity]=stepMass(opening,target?openingVelocity:Math.min(0,openingVelocity),target,dt);
 draw();frame=requestAnimationFrame(tick);
}
function refresh(){
 if(paused||document.hidden||!inView){
  if(frame)cancelAnimationFrame(frame);frame=0;last=0;
  if(paused&&inView&&!document.hidden){opening=Number(isOpening());openingVelocity=0;draw();}
 }else if(!frame){last=0;frame=requestAnimationFrame(tick);}
}
window.matchMedia("(prefers-color-scheme: light)").addEventListener("change",refresh);
document.addEventListener("visibilitychange",refresh);
new IntersectionObserver(([entry])=>{
 inView=entry.isIntersecting;
 refresh();
}).observe(stage);
const resizeObserver=new ResizeObserver(size);
resizeObserver.observe(canvas);
resizeObserver.observe(stage);
for(const link of planetLinks)resizeObserver.observe(link);
size();setMotion(paused);
motion.hidden=false;trigger.hidden=false;
