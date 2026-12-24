// The four planets, printed contours and projected vertices all follow
// the same scrub clock. There is no frame history or random re-seeding.
const {PI,cos,sin,hypot,atan2,min,max,abs,round}=Math, tau=2*PI;
const mix=(a,b,t)=>a+(b-a)*t;
const list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const ease=(a,b,p)=>{const t=min(1,max(0,(p-a)/(b-a)));return t*t*(3-2*t)};
let seed=337329;
const rand=()=>(seed=seed*16807%2147483647)/2147483647;
const stars=list(980,()=>[rand(),rand(),rand(),rand()]);
const polar=(x,y,r,a)=>[x+r*cos(a),y+r*sin(a)];
function ramp(c,x,y,X,Y,...cols) {
  const g=c.createLinearGradient(x,y,X,Y);
  cols.forEach((col,i)=>g.addColorStop(i/(cols.length-1),col));
  return g;
}
function line(c,points,ink,width=1,closed=false){
  c.beginPath();for(const point of points)c.lineTo(...point);
  if(closed)c.closePath();
  c.strokeStyle=ink;c.lineWidth=width;c.stroke();
}
function circle(c,x,y,r,fill,stroke,weight=1){
  c.beginPath();c.arc(x,y,max(0,r),0,tau);
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=weight;c.stroke()}
}
function bloom(c,x,y,r,color,alpha,aspect=1,turn=0) {
  if(alpha<=0||r<=0)return;
  c.save();c.globalAlpha*=alpha;c.translate(x,y);c.rotate(turn);c.scale(r,r*aspect);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color);g.addColorStop(.13,color+'ba');g.addColorStop(.39,color+'3a');g.addColorStop(1,color+'00');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function gleam(c,x,y,r,ink,turn=0){
  bloom(c,x,y,r,ink,.67);
  bloom(c,x,y,r*1.65,'#fcffff',.95,.036,turn);
  bloom(c,x,y,r*.85,'#fcffff',.95,.058,turn+PI/2);
  circle(c,x,y,r*.048,'#ffffff');
}
function reach(s){return hypot(max(s.core.x,s.w-s.core.x),max(s.core.y,s.h-s.core.y))}
function depart(s,a,b,zoom){
  const {p,home,core:o}=s,t=ease(a,b,p);
  home.style.opacity=1-t;
  home.style.transformOrigin=o.x+'px '+o.y+'px';
  home.style.transform='scale('+mix(1,zoom,t)+')';
}

// INKWELL — distorted contours of a drop spreading across warm rag paper.
// Twist the coordinate system with distance so each crest curls over itself.
const samples=list(440,i=>{
  const a=i*tau/440;
  const wave=.18*sin(2*a-1)+.08*cos(3*a+1)+.075*sin(5*a)+.036*cos(9*a-1)+.017*sin(14*a);
  const edge=.005*sin(24*a)+.003*cos(49*a)+.002*sin(83*a)+.002*(rand()-.5);
  return [cos(a),sin(a),wave,edge,.08*cos(2*a+1)+.06*sin(4*a-.2)+.02*sin(7*a),.032*sin(6*a)+.023*cos(11*a+2)];
});
function tide(i,r,k,swirl,rough=1) {
  const [x,y,w,e,u,v]=samples[i];
  const d=1+k*(w+e*rough+u*cos(swirl*1.7)+v*sin(swirl*3.5));
  const a=swirl+(d-1)*k*1.73,S=sin(a),C=cos(a);
  return [r*d*(x*C-y*S),r*d*(x*S+y*C)];
}
function contour(r,k,swirl,rough=1,path=new Path2D()){
  for(let i=0;i<samples.length;i++){
    const [x,y]=tide(i,r,k,swirl,rough);
    if(i)path.lineTo(x,y);else path.moveTo(x,y);
  }
  path.closePath();return path;
}
function pulp(cache) {
  if(cache.pulp)return cache.pulp;
  const tile=document.createElement('canvas'),size=tile.width=tile.height=180;
  const c=tile.getContext('2d'),data=c.createImageData(size,size);
  let fiber=17281;
  for(let i=0;i<data.data.length;i+=4){
    fiber=fiber*16807%2147483647;
    const v=fiber/2147483647*22-11;
    data.data.set([238+v,225+v,199+v,255],i);
  }
  c.putImageData(data,0,0);
  for(const [x,y,a,b] of stars.slice(0,230))line(c,[[x*size,y*size],[x*size+a*3,y*size+b*2]],'#67462528',.35);
  return cache.pulp=tile;
}
function spray(c,r,k,t,ink,alpha,size,count){
  if(alpha<=0)return;
  c.save();c.globalAlpha*=alpha;c.fillStyle=ink;
  for(let i=0;i<count;i++){
    const [u,v,q,j]=stars[i],f=1+(.07+.48*q*q)*v;
    const [x,y]=tide(round(u*(samples.length-1)),r*f,k,t+.3*v*v,1.5);
    const d=size*(.38+j**8*4.6)*(.46+q*.9);
    c.beginPath();c.ellipse(x,y,d*(1+v*v),d,atan2(y,x)+q,0,tau);c.fill();
  }
  c.restore();
}
export function inkwell(s){
  const {p,w,h,core:o,ctx:c,dest}=s,unit=min(w,h),R=reach(s),d=unit*.52;
  const t=ease(.01,.58,p),f=ease(.28,.76,p),turn=1.35*t+.8*f;
  const r=o.r*.94+(d-o.r*.94)*t+(R*1.72-d)*ease(.54,.85,p);
  const paper=o.r*.94+(R*1.78-o.r*.94)*ease(.02,.51,p);
  const edge=ease(0,.16,p),k=.95*edge,open=ease(.52,.986,p);
  const ink='#0a1012',gold='#cf9e50',cream='#eedfc0';
  if(p===0)return;
  depart(s,.26,.51,.92);
  dest.style.opacity=ease(.5,.57,p);
  dest.style.transform='scale('+mix(1.045,1,open)+')';
  if(p>=.986)return;
  c.save();c.translate(o.x,o.y);c.globalAlpha=ease(0,.055,p);
  c.lineJoin='round';
  const metal=ramp(c,-d,-d*.4,d,d*.3,'#9e6a2b','#edc078','#fff2bd','#ac6522','#f6d495','#9f662e');
  if(open){
    const mask=new Path2D();
    mask.rect(-R,-R,2*R,2*R);
    const a=R*1.79*open,b=turn+open;
    contour(a,k*.9,b,1.85,mask);
    c.clip(mask,'evenodd');
  }
  if(paper>0){
    c.fillStyle=c.createPattern(pulp(s.cache),'repeat');
    if(p>.435)c.fillRect(-R,-R,2*R,2*R);
    else c.fill(contour(paper,k*.68,.82*turn,2.5));
  }
  // Dry edges split into isolated splashes before merging with the wet pool.
  const weight=max(.72,unit/690);
  const fringe=turn-1.63;
  spray(c,r,k,fringe,ink,edge,weight,435);
  for(let j=0;j<5;j++){
    const z=1.025+j*.021;
    const path=contour(r*z,k,fringe-j*.023,2);
    c.strokeStyle=j%2?'#ae783b':'#473529';c.lineWidth=j===0?1.15:.48;
    c.stroke(path);
  }
  const field=contour(r,k,fringe,1.4);
  c.fillStyle=ink;c.fill(field);
  c.save();c.clip(field);
  const heart=o.r*.61+unit*.089*t;
  for(let i=0;i<49;i++){
    const a=1-i/50,q=a*a*(3-2*a);
    const swirl=turn-1.63*q;
    const rad=mix(heart,r,q);
    const path=contour(rad,k*(.62+.4*a)*ease(0,.36,q),swirl,.7);
    if(i===1||i===4||i===6||i===19||i===26||i===28||i===40||i===42){
      c.fillStyle=({1:'#192b2a',4:metal,6:ink,19:'#212d29',26:cream,28:ink,40:metal,42:ink})[i];
      c.fill(path);
    }
    c.strokeStyle=i%6===0?metal:i%3===1?'#c7964c9e':'#eee5c183';
    c.lineWidth=i%6===0?1.45:.54;c.stroke(path);
  }
  spray(c,heart*1.04,.22,turn,metal,.78*edge,weight*.42,195);
  c.restore();
  // The rim of the original hole survives as a foil crescent.
  const eclipse=heart*(1-ease(.49,.63,p));
  if(eclipse>.3){
    circle(c,0,0,eclipse,metal,cream,1);
    circle(c,eclipse*.075,-eclipse*.059,eclipse*.946,ink);
    circle(c,0,0,eclipse*1.07,null,metal,.8);
    const [x,y]=polar(0,0,eclipse,turn-1);
    gleam(c,x,y,unit*.046*edge,'#edb854');
  }
  if(open){
    const a=R*1.79*open,b=turn+open;
    for(let j=0;j<7;j++) {
      const path=contour(a+unit*(j===0?.004:.009+j*.004),k*.9,b-j*.007,1.72);
      c.strokeStyle=j%2?cream:metal;c.lineWidth=j===0?5:.85;c.stroke(path);
    }
    spray(c,a,.88*k,b,metal,ease(.53,.65,p),weight*.8,245);
  }
  c.restore();
}

// ORRERY — engraved planisphere, four moving fiducials and a sweeping alidade.
function ringTicks(c,r,count,length,ink,width,labels){
  c.save();c.fillStyle=ink;c.strokeStyle=ink;c.lineWidth=width;c.beginPath();
  c.font='500 '+max(8,min(13,r*.044))+'px ui-monospace,monospace';
  c.textAlign='center';c.textBaseline='middle';
  for(let i=0;i<count;i++){
    const a=i*tau/count-PI/2,x=cos(a),y=sin(a);
    const inner=r-length*(i%15===0?1:i%5===0?.63:.29);
    c.moveTo(x*inner,y*inner);c.lineTo(x*r,y*r);
    if(labels&&i%(count/12)===0)c.fillText(String(round(i*360/count)).padStart(3,'0'),r*1.09*x,r*1.09*y);
  }
  c.stroke();c.restore();
}
function globe(c,r) {
  c.save();c.rotate(-.35);
  c.beginPath();c.arc(0,0,r,0,tau);c.clip();
  c.strokeStyle='#97fddd5c';c.lineWidth=.72;
  // Orthographic meridians and parallels of a tilted celestial sphere.
  for(let i=-5;i<=5;i++){
    c.beginPath();c.ellipse(0,0,max(.1,abs(sin(i*PI/12))*r),r,0,0,tau);c.stroke();
    const a=i*PI/12;
    c.beginPath();c.ellipse(0,r*sin(a),r*cos(a),r*.15*cos(a),0,0,PI);
    c.stroke();
  }
  c.restore();
}
function compass(c,r,spin,ink) {
  c.save();c.rotate(spin);
  for(let i=0;i<16;i++){
    const len=i%4===0?r:i%2===0?r*.62:r*.34;
    const d=r*(i%4===0?.088:.044);
    c.beginPath();c.moveTo(-d,-d);c.lineTo(0,-len);c.lineTo(d,-d);
    c.fillStyle='#0d342d';c.fill();c.strokeStyle=ink;c.lineWidth=.7;c.stroke();
    c.beginPath();c.moveTo(-d,-d);c.lineTo(0,-len);c.lineTo(0,0);
    c.fillStyle=ink;c.fill();c.rotate(PI/8);
  }
  circle(c,0,0,.2*r,'#09251f',ink);
  circle(c,0,0,.12*r,ink);
  c.restore();
}
export function orrery(s){
  const {ctx:c,core:o,home,dest,p,w,h,planets}=s,d=min(w,h),R=reach(s)*1.04;
  const grow=ease(.02,.43,p),show=ease(.04,.29,p),align=ease(.12,.55,p);
  const open=ease(.56,.97,p),fade=1-ease(.89,.98,p),swing=ease(.29,.56,p);
  const x=mix(o.x,w*.5,grow),y=mix(o.y,h*.5,grow);
  const r=mix(o.r,d*.408,grow)*(1+.22*open),sw= -PI/2+open*tau;
  const green='#89efcf',gold='#fbdb91';
  if(!p)return;
  home.style.opacity=1-ease(.12,.38,p);
  dest.style.opacity=ease(.45,.54,p);
  if(!fade)return;
  c.save();c.globalAlpha=fade;c.translate(x,y);
  if(open>0){
    const mask=new Path2D();
    mask.moveTo(0,0);mask.arc(0,0,R,sw,1.5*PI);mask.closePath();c.clip(mask);
  }
  c.save();c.globalAlpha*=ease(.06,.37,p);
  c.fillStyle='#000f10';c.fillRect(-R,-R,2*R,2*R);
  bloom(c,0,0,r*1.9,'#02785d',.51);
  for(const [u,v,j,k] of stars){
    const X=(u-.5)*w,Y=(v-.5)*h;
    circle(c,X,Y,.23+.76*j*j,k>.74?'#edcd87a6':'#acfbe998');
  }
  c.restore();
  const metal=ramp(c,-r*.85,-r,r*.77,r,'#935422','#fff5ad','#c78736','#fff7c3','#c59153');
  c.save();c.globalAlpha*=show;
  for(let i=0;i<12;i++){
    const a=i*PI/6;
    line(c,[[0,0],polar(0,0,R,a)],i%3?'#83e8c32e':'#d8b77052',.74);
    const [X,Y]=polar(0,0,r,a);
    line(c,[polar(X,Y,r*1.17,a+PI*.5),polar(X,Y,r*1.17,a-PI*.5)],'#a5dfc12d',.6);
  }
  // A thin golden ecliptic can extend off a landscape or portrait edge.
  c.save();
  c.rotate(w>=h?-.4:PI*.57);
  for(const scale of [1,1.017,.99]){
    c.beginPath();c.ellipse(0,0,r*1.76*scale,r*.45*scale,0,0,tau);
    c.lineWidth=scale===1?1:.58;c.strokeStyle=scale===1?metal:'#9beda281';c.stroke();
  }
  c.restore();
  for(const [q,ink,b] of [[1.37,'#c0f7db4b',.6],[1.19,'#dfb8649e',.7],[1.15,metal,1],[1.019,metal,1],[1,metal,1.1],[.927,'#93fac5ae',.6],[.76,'#afe4bc61',.7],[.59,green,.8],[.56,metal,.67],[.34,metal,.7]]){
    circle(c,0,0,r*q,null,ink,b);
  }
  c.save();c.rotate(-.87*(1-align)-.42*open);
  ringTicks(c,r,180,.072*r,gold,.95,r>94);c.restore();
  c.save();c.rotate(.4+align*.5);ringTicks(c,r*.56,120,r*.041,green,.7,false);c.restore();
  globe(c,r*.55);
  c.save();c.rotate(.9*grow+.3*open);c.setLineDash([1,5]);
  circle(c,0,0,r*1.24,null,gold,1.4);
  circle(c,0,0,r*.84,null,green,1.2);c.restore();
  c.restore();
  // Preserve the angular order even when two planets start in one quadrant.
  const bearings=s.cache.bearings??=planets.map((pl,i)=>({i,a:atan2(pl.y-o.y,pl.x-o.x)})).sort((a,b)=>a.a-b.a);
  const points=planets.map((pl,i)=>{
    const slot=bearings.findIndex(b=>b.i===i);
    const a=bearings[slot].a,delta=atan2(pl.y-o.y,pl.x-o.x)-a;
    const angle=mix(a+atan2(sin(delta),cos(delta)),PI*(slot*.5-.25),align)+open*.8;
    const length=mix(hypot(pl.x-o.x,pl.y-o.y),r*.765,align);
    return [...polar(0,0,length,angle),mix(pl.r,r*.093,align)];
  });
  c.save();c.globalAlpha*=ease(.14,.34,p);
  const sorted=points.slice().sort((a,b)=>atan2(a[1],a[0])-atan2(b[1],b[0]));
  line(c,sorted.map(([X,Y])=>[X,Y]),'#cae3a4b8',.87,true);
  for(const [X,Y] of points){
    line(c,[[0,0],[X,Y]],'#f3da9d95',1);
    circle(c,X,Y,r*.76,null,'#81efd33b',.81);
  }
  c.restore();
  for(const [i,[X,Y,pr]] of points.entries()){
    c.save();c.translate(X,Y);c.globalAlpha*=ease(.11,.31,p);
    circle(c,0,0,pr*1.41,'#001718',metal,1.07);
    circle(c,0,0,pr*1.58,null,'#a4e8b385',.65);
    c.drawImage(planets[i].sprite,-1.92*pr,-1.92*pr,pr*3.84,pr*3.84);
    c.restore();
  }
  c.save();c.globalAlpha*=show;
  circle(c,0,0,r*.234,'#051c1b',gold,.9);compass(c,r*.32,.52*(1-align),metal);
  c.restore();c.restore();
  if(!swing)return;
  // One revolution exposes the real document underneath the instrument.
  c.save();c.globalAlpha*=swing*fade;c.translate(x,y);c.rotate(sw);
  const length=mix(r*1.105,R,ease(0,.15,open));
  const g=c.createLinearGradient(0,0,0,r*.18);
  g.addColorStop(0,'#ffedad77');g.addColorStop(1,'#93ffd400');
  c.fillStyle=g;c.fillRect(0,0,length,r*.18);
  line(c,[[0,0],[length,0]],gold,1.75);
  circle(c,0,0,r*.055,'#071818',metal,1.6);
  gleam(c,0,0,r*.14,gold);
  gleam(c,r*.91,0,r*.16,'#ffde8b');
  c.restore();
}

// TESSERACT — two perspective divides, first W into space and then Z
// onto the screen. The final portal is an actual face of the polytope.
const edges=[],faces=[];
for(let v=0;v<16;v++)for(let a=1;a<=8;a*=2)if(!(v&a)){
  edges.push([v,v+a]);
  for(let b=2*a;b<=8;b*=2)if(!(v&b))faces.push([v,v+a,v+a+b,v+b]);
}
function spin(v,i,j,a){
  const u=v[i],w=v[j],C=cos(a),S=sin(a);
  v[i]=C*u-S*w;v[j]=S*u+C*w;
}
function vertices(s,p) {
  const {w,h,core:o}=s,d=min(w,h);
  const turn=ease(0,.69,p),settle=ease(.405,.683,p),arrive=ease(.622,.974,p);
  const scale=mix(o.r*.33,d*.138,ease(.015,.466,p));
  const mx=mix(o.x,w/2,turn),my=mix(o.y,h/2,turn);
  return list(16,i=>{
    const v=[i&1?1:-1,i&2?1:-1,i&4?1:-1,i&8?1:-1];
    spin(v,0,3,(-1.04+turn*1.83)*(1-settle));
    spin(v,1,3,(-.88+turn*.77)*(1-settle));
    spin(v,2,3,.21*sin(PI*turn));
    const k=3.48/(3.48-v[3]);
    spin(v,0,2,(.83+turn*1.39-PI*.81)*(1-settle));
    spin(v,1,2,(-.22+turn*.93)*(1-settle));
    spin(v,0,1,(-1.85+turn*2.14)*(1-settle));
    const z=k*v[2],f=k*4.18/(4.18-z);
    const [x,y]=[v[0]*f*scale,v[1]*f*scale];
    const front=3.48/(3.48-1),zoom=front*4.18/(4.18-front);
    const X=mix(x,x*w*.5/(scale*zoom),arrive);
    const Y=mix(y,y*h*.5/(scale*zoom),arrive);
    return [mx+X,my+Y,z+v[3]*.56];
  });
}
function perspective(dest,w,h,[A,B,C,D]){
  const dx=B[0]-C[0],dy=B[1]-C[1],ex=D[0]-C[0],ey=D[1]-C[1];
  const u=A[0]-B[0]+C[0]-D[0],v=A[1]-B[1]+C[1]-D[1];
  const det=dx*ey-dy*ex;
  if(abs(det)<.001)return;
  const g=(u*ey-v*ex)/det,f=(v*dx-u*dy)/det;
  dest.style.transformOrigin='0 0';
  dest.style.transform='matrix3d('+[
    ((1+g)*B[0]-A[0])/w,((1+g)*B[1]-A[1])/w,0,g/w,
    ((1+f)*D[0]-A[0])/h,((1+f)*D[1]-A[1])/h,0,f/h,
    0,0,1,0,A[0],A[1],0,1].join(',')+')';
}
function coords(points,ids){return ids.map(i=>[points[i][0],points[i][1]])}
export function tesseract(s){
  const {ctx:c,w,h,core:o,p,dest}=s,d=min(w,h),R=reach(s);
  const birth=ease(.015,.28,p),cut=ease(.492,.656,p),wash=ease(.56,.71,p);
  const end=ease(.82,.978,p),fade=1-end;
  if(!p)return;
  depart(s,.035,.358,1.36);
  const points=vertices(s,p),gate=coords(points,[12,13,15,14]);
  if(cut>0){
    dest.style.opacity=1;
    if(p<.974)perspective(dest,w,h,gate);
  }
  if(!fade)return;
  const x=mix(o.x,w/2,birth),y=mix(o.y,h/2,birth);
  c.save();c.globalAlpha*=fade;
  c.save();c.globalAlpha*=ease(.06,.362,p);
  c.fillStyle='#010311';c.fillRect(0,0,w,h);
  bloom(c,x,y,d*.83,'#1269d7',.36);
  bloom(c,x,y,d*.46,'#0cf9ff',.28);
  const zoom=ease(.19,.99,p);
  for(const [a,b,v,u] of stars){
    const f=.85+(.29+v*v)*zoom,X=x+(a*w-x)*f,Y=y+(b*h-y)*f;
    if(X<0||Y<0||X>w||Y>h)continue;
    const stretch=.0012+u*u*.067*ease(.22,.9,p);
    line(c,[[X,Y],[X+(X-x)*stretch,Y+(Y-y)*stretch]],u>.81?'#a8fbffb4':'#559dfe81',.55+v*v);
  }
  c.restore();
  c.save();c.globalAlpha*=birth;
  // Long construction rays continue the perspective of the edges.
  for(const [xx,yy] of points){
    const a=atan2(yy-y,xx-x);
    const v=polar(xx,yy,R,a);
    const g=ramp(c,xx,yy,...v,'#a2f8ff86','#48a4ff29','#3673ff00');
    line(c,[[xx,yy],v],g,.87);
  }
  const visible=1-ease(.57,.74,p);
  c.save();c.globalAlpha*=visible;
  // Use additive cyan and cobalt glazing on the 24 quadrilateral faces.
  c.globalCompositeOperation='lighter';
  for(const ids of faces){
    const corners=coords(points,ids);
    const [A,B,C]=corners;
    if(abs((A[0]-B[0])*(A[1]-C[1])-(A[1]-B[1])*(A[0]-C[0]))<.4)continue;
    c.beginPath();for(const P of corners)c.lineTo(...P);c.closePath();
    c.fillStyle=ramp(c,...A,...C,'#289afe22','#00409408','#6efadc12');
    c.fill();
  }
  for(const [i,j] of edges){
    const A=points[i],B=points[j],bright=(A[2]+B[2])/2;
    const seg=coords(points,[i,j]);
    const stroke=bright<-.6?'#60a6ff':bright>.5?'#a0fff1':'#80dbff';
    for(const [sw,alpha] of [[11,'0d'],[4.5,'1c'],[1,'b3']]){
      line(c,seg,stroke+alpha,sw*(.92+.13*bright));
    }
    const u=(p*2.4+i*.34+j*.872)%1;
    const X=mix(A[0],B[0],u),Y=mix(A[1],B[1],u);
    const a=atan2(B[1]-A[1],B[0]-A[0]);
    bloom(c,X,Y,d*.036,'#85deff',.86,.084,a);
    circle(c,X,Y,1.15,'#d4ffff');
  }
  c.restore();
  for(const [a,b,z] of points){
    const radius=d*(.031+max(0,z)*.017);
    gleam(c,a,b,radius,z<0?'#5584ff':'#62ffe2',.25-.38*wash);
  }
  c.restore();c.restore();
  if(cut>0){
    c.save();c.globalCompositeOperation='destination-out';c.globalAlpha=cut;
    c.beginPath();for(const point of gate)c.lineTo(...point);
    c.closePath();c.fillStyle='#fff';c.fill();c.restore();
  }
  if(p>.439){
    c.save();c.globalAlpha*=ease(.439,.6,p)*fade;
    line(c,gate,'#6fffd438',15,true);
    line(c,gate,'#48fbf456',6,true);
    line(c,gate,'#e9fff7',1.62,true);
    for(const [xx,yy] of gate)gleam(c,xx,yy,d*.096,'#47eef9');
    c.restore();
  }
}
