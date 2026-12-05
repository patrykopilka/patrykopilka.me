import {portalHaze,paintPortal} from "./portal.mjs";
// Irregular clusters and gaps; rotate the pattern differently on each face.
const field=[[-.48,-.25,1.08,.18],[-.38,.38,.64,.14],[-.17,-.42,.49,.105],[-.16,.12,1.23,.21],[.035,.44,.91,.12],[.17,-.22,1.20,.18],[.40,-.34,.56,.11],[.43,.13,1.12,.15],[.31,.45,.44,.105],[.05,-.05,.36,.19]];
const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const rgb=(a,o=1)=>'rgba('+a.map(Math.round).join(',')+','+o+')';
const lerp=(a,b,x)=>a.map((v,i)=>v+(b[i]-v)*x);
const sum=(a,b)=>a.map((x,i)=>x+b[i]);
const mul=(a,s)=>a.map(x=>x*s);
const crossing=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function faceBases(n){
 const u=Math.abs(n[1])>.5?[1,0,0]:[0,1,0];
 return [u,crossing(n,u)];
}
function smoothPolygon(c,v,r=.15){
 c.beginPath();
 for(let i=0;i<v.length;i++){
  const a=v[i],p=v[(i+v.length-1)%v.length],b=v[(i+1)%v.length];
  const i0=lerp(a,p,r),i1=lerp(a,b,r);
  if(i===0)c.moveTo(i0[0],i0[1]);else c.lineTo(i0[0],i0[1]);
  c.quadraticCurveTo(a[0],a[1],i1[0],i1[1]);
 }
 c.closePath();
}
function contour(c,points){
 c.beginPath();
 for(let j=0;j<points.length;j++){
  const prev=points[(j+points.length-1)%points.length],a=points[j],next=points[(j+1)%points.length];
  if(!j)c.moveTo((prev[0]+a[0])/2,(prev[1]+a[1])/2);
  c.quadraticCurveTo(a[0],a[1],(next[0]+a[0])/2,(next[1]+a[1])/2);
 }
 c.closePath();
}
function filmStreak(c,points){
 c.beginPath();c.moveTo(points[0][0],points[0][1]);
 for(let j=1;j<points.length-1;j++){
  const a=points[j], b=points[j+1];
  c.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2);
 }
}
const sphereRadius=.67;
const smooth=u=>{u=Math.max(0,Math.min(1,u));return u*u*u*(10+u*(-15+6*u));};
const hash=(key,lane=0)=>{
 let x=Math.imul((key|0)^0x67ed0479,0x45d9f3b)^Math.imul(lane+1,0x27d4eb2d);
 x=Math.imul(x^(x>>>16),0x7feb352d);
 return ((x^(x>>>15))>>>0)/4294967296;
};
export function morphAmount(t){
 const cycle=Math.floor(t/16), c=t-cycle*16, rise=2.0+hash(cycle,8)*1.2;
 const retreat=9.5+hash(cycle,9)*1.5;
 return smooth((c-rise)/2.8)*(1-smooth((c-retreat)/3.1));
}
export function glitchState(t,m=morphAmount(t),opening=0){
 // Each window has one brief, irregularly timed kick. The steps read like broken frames,
 // but the background never flashes, and the effect fades as the hover portal takes over.
 const slot=Math.floor(t/2.15);
 const start=slot*2.15+.16+hash(slot,0)*1.36, duration=.23+hash(slot,1)*.29;
 const u=(t-start)/duration, phase=Math.min(3,Math.max(0,Math.floor(u*4)));
 const strength=u>0&&u<1?smooth(u/.12)*[1,.29,.80,.22][phase]*(1-smooth((u-.83)/.17))
   *(.54+.46*4*m*(1-m))*(1-smooth(opening)):0;
 const direction=hash(slot,2)<.5?-1:1;
 return {slot,phase,strength,direction,lurch:direction*[1,-.43,.64,-.18][phase]*strength};
}
export function morphGlitch(t){return glitchState(t).strength;}
export function ferroScene(t,opening,state=glitchState(t,morphAmount(t),opening)){
 const morph=morphAmount(t);
 const glitch=state.strength, lurch=state.lurch;
 const y=t*.27+.61+lurch*.57,x=.45+Math.sin(t*.27)*.14+lurch*.13;
 const z=.11+Math.cos(t*.235)*.11-lurch*.31;
 const cy=Math.cos(y),sy=Math.sin(y),cx=Math.cos(x),sx=Math.sin(x),cz=Math.cos(z),sz=Math.sin(z);
 const rotate=([A,B,C])=>{const X=A*cy-C*sy,Z=A*sy+C*cy,Y=B*cx-Z*sx;return[X*cz-Y*sz,X*sz+Y*cz,B*sx+Z*cx];};
 const faces=[];
 normals.forEach((n,i)=>{
  const normal=rotate(n);
  // Extra near-rim patches become visible as the cube's faces round off.
  if(normal[2]<.035-.44*morph*(1-opening))return;
  const [u,v]=faceBases(n),separation=opening*.07;
  const yaw=opening*(i%2?-.10:.10);
  const local=(a,b,d=0)=>{
   const cube=sum(mul(n,.53),sum(mul(u,a),mul(v,b*Math.cos(yaw))));
   const direction=mul(cube,1/Math.hypot(...cube));
   // Halfway through, the liquid briefly stretches before settling into a round silhouette.
   const swell=4*morph*(1-morph)*(1-opening);
   const skinPoint=lerp(cube,mul(direction,sphereRadius),morph)
     .map((value,axis)=>value*(axis===1?1+.17*swell:1-.075*swell));
   const outward=lerp(n,direction,morph);
   const [X,Y,Z]=skinPoint;
   const skin=((Math.sin(X*8+Y*4+t*1.27)+Math.cos(Y*8+Z*5-t*1.05)+Math.sin(Z*8+X*4+t*1.46))/3)*(.048-.020*morph);
   const tear=glitch*.125*(hash(state.slot,14+state.phase*11+Math.floor(Y*7+5))*2-1);
   return rotate(sum(sum(skinPoint,mul(n,separation+b*Math.sin(yaw))),sum(mul(outward,skin+d),[tear+lurch*.12,0,0])));
  };
  const corners=[[-.53,-.53],[.53,-.53],[.53,.53],[-.53,.53]].map(([a,b])=>local(a,b));
  const drops=[];
  const turn=i*1.57+.13*Math.sin(i*2.8), C=Math.cos(turn), S=Math.sin(turn);
  for(let j=0;j<field.length;j++){
   const [px,py,gain,foot]=field[j], phase=i*1.91+j*1.37;
   const gust=Math.sin(t*2.13+px*2.3+py*2.6+i*1.08);
   const pulse=.5+.5*Math.sin(t*2.43+phase+gust*.86);
   const a=px*C-py*S+Math.sin(t*.94+phase)*.043;
   const b=px*S+py*C+Math.cos(t*1.12+phase)*.045;
   const radius=foot*(1.10-pulse*.30);
   const length=(.046+gain*(.095+.39*pulse**1.45+.10*Math.max(0,gust)))*(1-.74*morph);
   const leanA=(.15*Math.sin(phase+t*.96)+a*.12)*pulse;
   const leanB=(.14*Math.cos(phase+t*1.14)+b*.12)*pulse;
   drops.push({
    base:local(a,b,.025),
    left:local(a-radius,b-.024,.022),
    right:local(a+radius,b+.026,.022),
    front:local(a+.014,b+radius*(.79+.31*pulse),.034),
    tip:local(a+leanA,b+leanB,length),
    pulse, body:radius, length
   });
  }
  faces.push({corners,normal,local,drops,i});
 });
 return faces.sort((a,b)=>a.normal[2]-b.normal[2]);
}
function glitchStrips(c,w,h,mx,my,s,state){
 const {slot,phase,strength,direction}=state;
 if(strength<.24||!c.canvas?.width)return;
 const scale=c.canvas.width/w, scaleY=c.canvas.height/h;
 const bands=2+Math.floor(hash(slot,4)*4);
 for(let k=0;k<bands;k++){
  const lane=25+phase*20+k*3;
  const len=s*(1.18+hash(slot,lane)*.76),x=mx-len*.5;
  const y=my+s*(hash(slot,lane+1)*1.53-.765),dy=Math.max(1.2,s*(.020+hash(slot,lane+2)*.057));
  const shift=(k%3===1?-direction:direction)*s*(.09+.26*strength)*(.61+.39*hash(slot,lane));
  if(x<0||y<0||x+len>w||y+dy>h||x+shift<0||x+shift+len>w)continue;
  c.globalAlpha=.30+.42*strength;
  c.drawImage(c.canvas,x*scale,y*scaleY,len*scale,dy*scaleY,x+shift,y,len,dy);
  c.globalAlpha=1;
  c.fillStyle=rgb([114,214,173],strength*.19);
  c.fillRect(x+shift,y,len*.34,Math.max(.65,dy*.15));
 }
}
export function paintFerro(c,w,h,s,t,opening){
 const mx=w/2,my=h/2;
 const pull=smooth(opening), portalY=my-s*.20*pull, portalTime=t*.59;
 // As the vortex opens, different parts of the shell twist at different rates and fall inward.
 const project=([x,y,z])=>{
  const d=3.7/(3.7-z*.60),rad=Math.hypot(x,y);
  const angle=Math.atan2(y,x)+pull*(.88+.84*Math.exp(-rad*2.2))+.35*pull*Math.sin(z*3.4+portalTime);
  const funnel=d*rad*(1-pull*.64);
  const drag=pull*(.14*Math.sin(angle*2+portalTime*.8)+z*.11);
  return [mx+Math.cos(angle)*s*funnel,my+Math.sin(angle)*s*(funnel+drag)-s*.19*pull,z];
 };
 const fog=c.createRadialGradient(mx,my,0,mx,my,s*1.58);
 fog.addColorStop(0,'#66e1a320');fog.addColorStop(.72,'#5cad8820');fog.addColorStop(1,'#66e1a300');
 c.fillStyle=fog;c.fillRect(0,0,w,h);
 c.lineJoin='round';c.lineCap='round';
 const morph=morphAmount(t), state=glitchState(t,morph,opening);
 portalHaze(c,mx,portalY,s,portalTime,opening);
 c.save();c.globalAlpha=1-pull*.92;
 if(morph>.67&&opening<.42){
  // A continuous shaded backing prevents seams between the rounded face patches.
  const span=s*(sphereRadius-.055*(1-morph)), opacity=smooth((morph-.67)/.33)*(1-smooth(opening/.42));
  const [bx,by]=project([state.lurch*.12,0,0]);
  const backing=c.createRadialGradient(bx-span*.31,by-span*.38,span*.03,bx,by,span);
  backing.addColorStop(0,'#74958a');backing.addColorStop(.19,'#334b42');
  backing.addColorStop(.49,'#070d0a');backing.addColorStop(.78,'#101e18');
  backing.addColorStop(.92,'#223a2e');backing.addColorStop(1,'#070e0b');
  c.save();c.globalAlpha=opacity;c.fillStyle=backing;
  c.beginPath();c.arc(bx,by,span,0,Math.PI*2);c.fill();
  c.restore();
 }
 const matte=[9,15,15], lit=[79,108,104], gloss=[225,244,239];
 for(const {corners,normal,local,drops,i} of ferroScene(t,opening,state)){
  const f=corners.map(project), angle=Math.max(0,normal[2]), upper=normal[1]<-.15;
  const g=c.createLinearGradient(f[0][0]-s*.09,f[0][1]-s*.18,f[2][0]+s*.08,f[2][1]+s*.10);
  g.addColorStop(0,upper?'#759589':'#526862');
  g.addColorStop(.13,'#182723');g.addColorStop(.25,'#020505');
  g.addColorStop(.53,'#152320');g.addColorStop(.64,'#020505');
  g.addColorStop(.86,'#273e36');g.addColorStop(1,'#617c70');
  const ring=[],cornersUV=[[-.53,-.53],[.53,-.53],[.53,.53],[-.53,.53]];
  for(let j=0;j<4;j++)for(let n=0;n<9;n++){
   const [a,b]=lerp(cornersUV[j],cornersUV[(j+1)%4],n/9);
   ring.push(project(local(a,b)));
  }
  contour(c,ring);
  c.fillStyle=g;c.fill();
  c.strokeStyle=rgb([194,234,216],(.42+angle*.30)*(1-.80*morph*(1-opening)));c.lineWidth=Math.max(.65,s*.014);c.stroke();
  // The entire face is one wet surface; slow-moving specular ribbons sit inside it.
  c.save();c.clip();
  for(let j=0;j<9;j++){
   const pts=[];
   for(let n=0;n<=14;n++){
    const a=(n/14)*1.29-.645;
    const phase=i*1.24+j*.47+t*(.56+j*.023);
    const b=(j-4)*.139+.071*Math.sin(a*(7.3+j*.12)+phase)+.035*Math.sin(a*13.3-phase*.81);
    pts.push(project(local(a,b,.004)));
   }
   const sheen=.38+.53*(.5+.5*Math.sin(t*.58+i+j*.76))**2;
   const grad=c.createLinearGradient(pts[0][0],pts[0][1],pts.at(-1)[0],pts.at(-1)[1]);
   grad.addColorStop(0,'#e1f8ed00');grad.addColorStop(.22,rgb([77,116,103],sheen*.55));
   grad.addColorStop(.47,rgb(gloss,sheen*.88));grad.addColorStop(.61,rgb([66,105,91],sheen*.77));
   grad.addColorStop(.82,rgb(gloss,sheen*.27));grad.addColorStop(1,'#e1f8ed00');
   filmStreak(c,pts);
   c.lineWidth=s*(.041+.023*Math.sin(j*.89+t*.53));c.strokeStyle=rgb([2,9,7],.92);c.stroke();
   c.lineWidth=s*(.021+.013*Math.sin(j*.87+t*.76));c.strokeStyle=grad;c.stroke();
   c.lineWidth=Math.max(.40,s*.006);c.strokeStyle=rgb(gloss,sheen*.21);c.stroke();
  }
  c.restore();
  drops.sort((a,b)=>a.base[2]-b.base[2]);
  for(const {base,left,right,front,tip,pulse,body} of drops){
   const Q=project(base),L=project(left),R=project(right),F=project(front),T=project(tip);
   const dx=T[0]-Q[0],dy=T[1]-Q[1],length=Math.hypot(dx,dy);
   const shine=.33+.61*pulse;
   const nx=length>0.45?-dy/length:0,ny=length>0.45?dx/length:1;
   const span=Math.max(2,s*body*.94);
   const shade=c.createLinearGradient(Q[0]+nx*span,Q[1]+ny*span,Q[0]-nx*span,Q[1]-ny*span);
   shade.addColorStop(0,'#040809');shade.addColorStop(.14,'#213632');
   shade.addColorStop(.27,rgb(gloss,.92));shade.addColorStop(.39,'#82918b');shade.addColorStop(.49,'#09100f');
   shade.addColorStop(.67,'#020505');shade.addColorStop(.81,'#536d66');shade.addColorStop(.91,rgb(gloss,.98));shade.addColorStop(1,'#0b1413');
   c.beginPath(); c.moveTo(L[0],L[1]);
   c.bezierCurveTo(Q[0]+dx*.29+nx*span*.42,Q[1]+dy*.29+ny*span*.42,T[0]+nx*span*.1,T[1]+ny*span*.1,T[0],T[1]);
   c.bezierCurveTo(T[0]-nx*span*.09,T[1]-ny*span*.09,Q[0]+dx*.27-nx*span*.49,Q[1]+dy*.27-ny*span*.49,R[0],R[1]);
   c.quadraticCurveTo(F[0],F[1],L[0],L[1]);c.closePath();
   c.fillStyle=shade;c.fill();
   c.strokeStyle=rgb(lit,.81);c.lineWidth=.55;c.stroke();
   c.beginPath();c.moveTo(L[0],L[1]);
   c.quadraticCurveTo(Q[0]+dx*.57+nx*span*.18,Q[1]+dy*.57+ny*span*.18,T[0],T[1]);
   c.strokeStyle=rgb(gloss,shine*.86);c.lineWidth=Math.max(.55,s*.011);c.stroke();
   c.beginPath();c.arc(T[0],T[1],Math.max(.35,s*.009),0,2*Math.PI);
   c.fillStyle=rgb(gloss,.42+.48*pulse);c.fill();
  }
 }
 c.restore();
 paintPortal(c,mx,portalY,s,portalTime,opening);
 glitchStrips(c,w,h,mx,my,s,state);
}
