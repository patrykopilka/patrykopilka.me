import {headingPlane,sampleInk} from './signature-ink.mjs';
const {PI,cos,sin,atan2,hypot,min,max,abs}=Math,TAU=PI*2;
const clamp=x=>min(1,max(0,x));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const rng=(seed=7219)=>()=> (seed=seed*16807%2147483647)/2147483647;
function glow(c,x,y,rx,ry,ink,energy){
 if(energy<=0||rx<=0||ry<=0)return;
 c.save();c.translate(x,y);c.scale(rx,ry);c.globalAlpha*=clamp(energy);
 const g=c.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,ink);g.addColorStop(.12,ink+'cc');g.addColorStop(.45,ink+'37');g.addColorStop(1,ink+'00');
 c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function flare(c,x,y,r,hue,f){
 glow(c,x,y,r,r*.032,hue,f*.87);
 glow(c,x,y,r*.04,r*.19,hue,f*.6);
 glow(c,x,y,r*.17,r*.17,hue,f*.9);
 glow(c,x,y,r*.085,r*.085,'#ffffff',f);
}
function heading(s){
 let title=sampleInk(headingPlane(s.heading));
 if(title)return title;
 const plane=document.createElement('canvas');plane.width=1360;plane.height=160;
 const c=plane.getContext('2d');c.font='500 110px "DM Sans",sans-serif';c.fillStyle='#fff';c.textBaseline='middle';c.textAlign='center';
 c.fillText(s.title,680,80,1280);
 const width=s.w*.78,height=width*160/1360;
 return sampleInk({plane,x:(s.w-width)/2,y:s.h*.4-height/2,width,height,scale:1360/width});
}
function sample(s){
 const text=heading(s),random=rng(),unit=min(s.w,s.h);
 const {ink,center,wide,tall}=text;
 const points=[];
 // Sample the actual Firefly board and the lit pixels on all four rotating bodies.
 const board=s.home.contentDocument.querySelector('[data-orbital-life]');
 const pixels=board.getContext('2d').getImageData(0,0,board.width,board.height).data;
 const box=board.getBoundingClientRect();
 for(let y=1;y<board.height;y+=6)for(let x=1;x<board.width;x+=6){
  const i=(x+y*board.width)*4;
  if(pixels[i+3]>45)points.push([box.x+(x+1.5)/board.width*box.width,box.y+(y+1.5)/board.height*box.height,2+random()*4]);
 }
 const bodies=s.planets.map(body=>{
  const spr=body.sprite,n=spr.width;
  const v=spr.getContext('2d').getImageData(0,0,n,n).data,cells=[];
  for(let i=0;i<v.length;i+=8)if(v[i+3]>115&&v[i+1]>62)cells.push(i/4);
  return {...body,n,cells};
 });
 const palette=['#6dfdb3','#54ffce','#d3ff8b','#81f9ff','#f7fff6',s.color,'#b0fcde'];
 const total=min(5800,max(3400,unit*6.7));
 const grains=Array.from({length:total},(_,i)=>{
   const body=bodies[i%4],{n,cells,r}=body;
   const j=cells[~~(random()*cells.length)]??(n*n/2+n/2),boardCell=i%5===0&&points.length;
   const [sx,sy,size]=boardCell?points[~~(random()*points.length)]:[body.x+(j%n/n-.5)*3.84*r,body.y+((~~(j/n))/n-.5)*3.84*r,1.3];
   const [x,y]=ink[~~(random()*ink.length)];
   const seed=random(),delay=random()*.135;
   return {a:atan2(sy-s.core.y,sx-s.core.x),r:hypot(sx-s.core.x,sy-s.core.y),x:x-center.x,y:y-center.y,
     size,delay,turn:(.82+seed*.52)*TAU,seed,phase:random()*TAU,spread:unit*(.034+.18*random()),start:.426+random()*.11+.104*(x-center.x)/wide,
     ink:boardCell?'#aaff76':palette[i%palette.length]};
 });
 return {text,grains,unit,scale:min(2.18,max(1,s.w*.72/wide),s.h*.43/tall)};
}

export function accretion(s){
 const {core:o,w,h,ctx:c,p,home,dest,color}=s;
 const {text,grains,unit,scale}=s.cache.arc??=sample(s);
 const {plane,wide,center}=text;
 const land=ease(.684,.952,p),fade=1-ease(.783,.968,p);
 const cx=mix(w*.5,center.x,land),cy=mix(h*.477,center.y,land),k=mix(scale,1,land);
 home.style.opacity=1-ease(.03,.295,p);
 dest.style.opacity=ease(.753,.975,p);
 dest.style.transformOrigin=center.x+'px '+center.y+'px';
 dest.style.transform='translate('+(cx-center.x)+'px,'+(cy-center.y)+'px) scale('+k+')';
 const bend=ease(.02,.39,p),collapse=ease(.39,.583,p);
 const x=mix(o.x,w/2,bend),y=mix(o.y,h*.477,bend),r=mix(o.r,unit*.177,bend)*(1-collapse);
 const energy=ease(0,.174,p)*(1-ease(.48,.64,p));
 c.save();c.globalCompositeOperation='lighter';
 glow(c,x,y,min(w,unit*.85),unit*.54,'#00664a',energy*.49);
 glow(c,cx,cy,wide*k*.89,unit*.36,color,.114*ease(.43,.7,p)*fade);
 c.lineWidth=.84;
 if(p<.54){
  for(let arm=0;arm<12;arm++){
   c.beginPath();
   for(let j=0;j<90;j++){
     const u=j/89,angle=p*7+arm*PI*.5-u*4.8+arm*.032;
     const d=r*(1+2.65*u*u+.08*sin(arm)),fx=x+d*cos(angle),fy=y+d*sin(angle)*(.575+.425*(1-u)**1.8);
     c.lineTo(fx,fy-(fx-x)*.19*u);
   }
   c.strokeStyle=arm%2?'#76ffc1':'#61dff6';c.globalAlpha=energy*.135*(1-ease(.415,.54,p));c.stroke();
  }
 }
 c.restore();
 for(let i=0;i<grains.length&&fade>0;i++){
  const g=grains[i];
  const f=ease(g.delay,.407+g.delay*.73,p),a=g.a+g.turn*f**1.63;
  const d=mix(g.r,r*(1.01+g.seed*.139),f);
  const flatten=1-.38*sin(f*PI);
  const px=x+cos(a)*d,py=y+sin(a)*d*flatten-(px-x)*(1-flatten)*.66;
  const u=ease(g.start,g.start+.22+.055*g.seed,p),j=sin(u*PI);
  const lead=g.phase+u*3.4;
  const X=mix(px,cx+g.x*k,u)+j*g.spread*cos(lead),Y=mix(py,cy+g.y*k,u)+j*g.spread*sin(lead);
  const l=mix(g.size,.82+1.22*g.seed,ease(.03,.295,p));
  c.fillStyle=g.ink;
  c.globalAlpha=ease(.01,.145,p)*(.42+.54*g.seed)*fade;
  if(i%5===0&&u<1&&f>0){
    const tail=.102*sin(PI*f);
    c.strokeStyle=g.ink+'88';c.beginPath();c.moveTo(X,Y);
    c.lineTo(X+(sin(a)*tail*d*(1-u)+j*(px-X)*.09),Y-(cos(a)*tail*d*flatten*(1-u)+j*(Y-py)*.09));c.stroke();
  }
  c.fillRect(X-l*.5,Y-l*.5,l,l);
 }
 c.globalAlpha=1;
 if(r>.1){
  c.save();c.globalAlpha=ease(0,.139,p)*(1-ease(.512,.578,p));
  const g=c.createRadialGradient(x,y,0,x,y,r*1.55);
  for(const [i,k] of [[0,'#000203'],[.52,'#000607'],[.614,'#02312d'],[.642,'#a7ffe2'],[.646,'#faffff'],[.667,'#32fbbba1'],[.73,'#3cfac535'],[1,'#73ffe000']])g.addColorStop(i,k);
  c.fillStyle=g;c.fillRect(x-r*1.55,y-r*1.55,r*3.1,r*3.1);
  const a=-1.57+p*9.9;
  flare(c,x+r*cos(a),y+r*sin(a),r*1.65,'#8affcf',.93);
  c.restore();
 }
 flare(c,x,y,unit*.54,color,Math.exp(-((p-.539)**2)/.00135));
 if(p>.52&&fade){
  c.save();c.translate(cx,cy);c.scale(k,k);c.globalAlpha=.8*ease(.535,.731,p)*fade;
  c.drawImage(plane,text.x-center.x,text.y-center.y,text.width,text.height);c.restore();
  const sweep=ease(.52,.795,p);
  flare(c,cx+wide*k*(sweep-.5),cy,unit*.235,'#b8fedd',sin(PI*sweep));
 }
}

export function roulette(s){
 const {w,h,p,ctx:c,home,dest,core:o}=s,u=min(w,h),cx=w*.5,cy=h*.5;
 const fan=ease(.05,.388,p),land=ease(.54,.805,p),enter=ease(.705,.992,p);
 const x=mix(o.x,cx,fan),y=mix(o.y,cy,fan);
 const cardW=min(w*.42,h*.59),cardH=cardW/1.6;
 const go=ease(.14,.63,p);
 const wash=fan*(1-enter);
 home.style.opacity=1-ease(.06,.4,p);
 home.style.transformOrigin=o.x+'px '+o.y+'px';
 home.style.transform='rotate('+(-18*fan)+'deg) scale('+(1-.55*fan)+')';
 glow(c,x,y,w*.83,h*.82,'#084f43',wash*.83);
 const random=rng(414);
 c.save();c.translate(x,y);c.rotate(-.22);c.globalAlpha=wash;
 for(let i=0;i<560;i++){
   const a=random()*TAU+go*(.25+random()*.75),rho=(.12+random()*.71)*fan;
   c.fillStyle=i%7===0?'#b9ff90':'#93ffe9';c.globalAlpha=wash*(.13+random()*.75);
   c.fillRect(w*rho*cos(a),h*rho*sin(a),1.15,1.15);
 }
 for(let i=0;i<6;i++){
   c.beginPath();c.ellipse(0,0,w*(.418+.018*i)*fan,h*(.23+.014*i)*fan,0,-PI,PI);
   c.globalAlpha=wash*(i%3===0?.54:.16);c.lineWidth=.75;c.strokeStyle='#8bfad2';c.stroke();
 }
 c.restore();
 const radius=o.r*(1+.5*fan);
 if(p<.68){
   c.save();c.translate(x,y);c.globalAlpha=ease(.01,.2,p)*(1-land);
   const g=c.createRadialGradient(0,0,0,0,0,radius*1.31);
   for(const [t,col] of [[0,'#000302'],[.74,'#010c07'],[.76,'#cffff2'],[.77,'#2fffb2'],[.79,'#2fffb242'],[1,'#2fffb200']])g.addColorStop(t,col);
   c.fillStyle=g;c.fillRect(-radius*1.35,-radius*1.35,radius*2.7,radius*2.7);c.restore();
 }
 const keys=Object.keys(s.photos).filter(key=>key!==s.key);
 const stack=[s.key,...keys.slice(0,7)].map((key,i)=>{
  const a=(1-go)*TAU*1.05+i*TAU/8;
  return {key,i,a,z:cos(a)};
 }).sort((a,b)=>a.z-b.z);
 for(const {a,z,key,i} of stack){
  const page=s.photos[key],chosen=i===0;
  if(!page?.naturalWidth)continue;
  const t=chosen?land:ease(.605,.89,p);
  const dx=sin(a)*w*.402*fan,dy=z*h*.287*fan-dx*.219;
  const X=x+dx*(1-t),Y=y+dy*(1-t);
  const turn=(sin(a)*.27-.153+(1-fan)*.87)*(1-t);
  const scale=fan*(.74+z*.284)*(chosen?1:1-.55*t);
  if(!scale)continue;
  const W=mix(cardW*scale,w,chosen?enter:0),H=mix(cardH*scale,h,chosen?enter:0);
  const opacity=ease(.035,.24,p)*(chosen?1-ease(.746,.95,p):1-t);
  c.save();c.translate(X,Y);c.rotate(turn);c.globalAlpha=opacity;
  const rad=u*.011*(1-enter);
  c.beginPath();c.roundRect(-W/2,-H/2,W,H,rad);
  c.fillStyle='#041b16';c.shadowColor='#000b';c.shadowBlur=u*.024;c.shadowOffsetY=u*.011;c.fill();c.shadowBlur=0;c.shadowOffsetY=0;
  c.save();c.clip();c.drawImage(page,-W/2,-H/2,W,H);
  c.fillStyle='#000e0a';c.globalAlpha*=max(0,.255*(1-z));c.fillRect(-W/2,-H/2,W,H);c.restore();
  c.strokeStyle=chosen&&go>.95?'#aefcbb':'#b6f8dbbb';c.lineWidth=chosen?1.75:.8;c.stroke();
  if(chosen)flare(c,-W*.27,-H*.5,u*.27,'#acffc2',land*(1-enter));
  c.restore();
 }
 const f=ease(.689,.842,p);
 dest.style.opacity=f;
 dest.style.transform='scale('+mix(cardW*1.024/w,1,enter)+','+mix(cardH*1.024/h,1,enter)+')';
}
