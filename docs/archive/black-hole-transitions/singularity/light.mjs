// A camera ride, a pair of polar jets and an edge-on ring. All positions
// depend on the playhead, including the streaks and the orbiting gas.
const {PI,cos,sin,abs,max,min,sqrt,hypot,log,exp,pow}=Math;
const TAU=2*PI;
const mix=(a,b,t)=>a+(b-a)*t;
const sat=x=>max(0,min(1,x));
const ease=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)};
let seed=837109;
const rand=()=> (seed=seed*16807%2147483647)/2147483647;
const dust=Array.from({length:1640},()=>[rand(),rand(),rand(),rand(),rand()]);
function stops(g,values){
 for(const [x,c] of values)g.addColorStop(x,c);
 return g;
}
const gradient=(c,x,y,X,Y,list)=>stops(c.createLinearGradient(x,y,X,Y),list);
function bloom(c,x,y,w,h,color,a){
 if(w<.2||h<.2||a<.001)return;
 c.save();c.translate(x,y);c.scale(w,h);c.globalAlpha*=sat(a);
 c.fillStyle=stops(c.createRadialGradient(0,0,0,0,0,1),[
   [0,color],[.1,color+'db'],[.28,color+'67'],[.58,color+'19'],[1,color+'00']]);
 c.fillRect(-1,-1,2,2);c.restore();
}
function circle(c,x,y,r){
 c.moveTo(x+r,y);c.arc(x,y,r,0,TAU);
}
function halo(c,x,y,r,line,col,amount){
 if(r<=0||amount<=0)return;
 const width=min(.8,line/r);
 c.save();c.translate(x,y);c.scale(r,r);c.globalAlpha*=sat(amount);
 c.fillStyle=stops(c.createRadialGradient(0,0,1-width,0,0,1+width),[
   [0,col+'00'],[.37,col+'31'],[.48,col+'96'],[.5,'#ffffff'],[.52,col+'bb'],[.67,col+'37'],[1,col+'00']]);
 c.fillRect(-2,-2,4,4);c.restore();
}
function segment(c,x,y,X,Y){
 c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
}
function scatter(c,w,h,x,y,travel,a,col){
 c.save();c.fillStyle=col;
 for(let i=0;i<min(1240,200+w*h/850);i++){
  const [u,v,t,b,m]=dust[i],speed=(t+.25)*travel;
  const X=x+(u*w-x)*(1+speed),Y=y+(v*h-y)*(1+speed);
  const r=.4+1.8*b**6;
  c.globalAlpha=a*(.1+.7*m);c.fillRect(X,Y,r,r);
 }
 c.restore();
}

// The projected tunnel curves around a moving vanishing point. A lattice of
// ribs passes the camera in depth order, with the nearer rings moving fastest.
export function wormhole(s){
 const {home,dest,ctx:c,w,h,core,p}=s;
 const u=min(w,h),far=hypot(w,h),inward=ease(.035,.38,p),exit=ease(.65,.975,p);
 const energy=ease(0,.14,p)*(1-ease(.87,.986,p));
 const flight=ease(.11,.48,p)*(1-ease(.56,.92,p));
 const x=mix(core.x,w*.5,inward)+u*.084*flight*sin(10*p-3.25);
 const y=mix(core.y,h*.5,inward)-u*.083*flight*cos(10*p-3.25);
 const reach=hypot(max(x,w-x),max(y,h-y));
 const outer=core.r*(1+.4*inward)+(far*.82)*inward**2;
 const aperture=(.029*u+reach*exit**1.7)*ease(.61,.70,p);
 home.style.transformOrigin=core.x+'px '+core.y+'px';
 home.style.transform='scale('+(1+.82*inward)+') rotate('+(-7*inward)+'deg)';
 home.style.opacity=1-ease(.10,.375,p);
 if(aperture>0){
   dest.style.opacity=ease(.63,.7,p);
   dest.style.clipPath='circle('+aperture+'px at '+x+'px '+y+'px)';
 }
 if(energy<=0)return;
 c.save();
 c.beginPath();circle(c,x,y,outer);
 if(aperture>0)circle(c,x,y,aperture);
 c.clip('evenodd');
 c.globalAlpha=energy;
 c.fillStyle=stops(c.createRadialGradient(x,y,0,x,y,far*.62),[
   [0,'#23cacc'],[.047,'#166284'],[.15,'#10235a'],[.36,'#0b1337'],[.7,'#030619'],[1,'#010412']]);
 c.fillRect(0,0,w,h);
 c.globalCompositeOperation='lighter';
 const spin=6.2*p+3.7*p*p;
 // Every cross section is projected into the same ellipse. Measured
 // relative to its radius, the bend stays small enough to keep it open.
 function section(r){
   const a=spin+1.1*log(r/u);
   const m=.38*flight*r;
   return [x+cos(a)*m,y+sin(a)*m,.12*flight*sin(a-.5)];
 }
 function point(q,r,t){
   const [X,Y,k]=q;
   return [X+r*(cos(t)+k*sin(t)),Y+.93*r*sin(t)];
 }
 const radius=u*.033;
 const off=p*3+p*p*31;
 const beam=(spin-1.4)*.85;
 bloom(c,x+cos(beam)*u*.42,y+sin(beam)*u*.42,u*.67,u*.65,'#4032fc',energy*.69);
 bloom(c,x-cos(beam)*u*.33,y-sin(beam)*u*.33,u*.54,u*.57,'#00a6ca',energy*.44);
 const wash=gradient(c,x+cos(beam)*u*.38,y+sin(beam)*u*.38,x-cos(beam)*u*.42,y-sin(beam)*u*.42,[
    [0,'#6e66ff'],[.25,'#4d90ff'],[.62,'#37bfff'],[.87,'#00ffd8'],[1,'#64fbff']]);
 c.strokeStyle=wash;
 const sides=76;
 const length=log(far*1.7/radius);
 const spine=Array.from({length:45},(_,i)=>{
   const r=radius*exp(length*i/44);
   return [section(r),r,spin*.18+1.38*(i/44)**1.2];
 });
 // Fine threads spiral down the length of the tube.
 for(let i=0;i<sides;i++){
   const t=i*TAU/sides;
   c.beginPath();
   for(const [q,r,a] of spine){
    const [X,Y]=point(q,r,t+a);c.lineTo(X,Y);
   }
   c.globalAlpha=energy*(i%4===0?.30:.108);
   c.lineWidth=i%4===0?1:.65;c.stroke();
 }
 for(let i=0;i<46;i++){
   const z=(i+46-off%46)%46;
   const r=radius*46/(z+.38);
   if(r>min(far,outer)*2.1||r<aperture*.6)continue;
   const q=section(r),a=energy*ease(46,34,z);
   c.save();c.translate(q[0],q[1]);c.transform(1,0,q[2],.93,0,0);
   c.beginPath();circle(c,0,0,r);
   c.globalAlpha=a*(i%4?.25:.59);
   c.lineWidth=i%4?.72:1.3;c.stroke();
   const t=spin+i*2.37;
   c.beginPath();c.arc(0,0,r,t,t+.3+(i%3)*.17);
   c.globalAlpha=a*.39;c.lineWidth=max(1,r*.011);c.stroke();
   c.restore();
 }
 // Short depth samples along the same projection give each escaping
 // mote a correctly curved streak that grows as it passes the lens.
 c.lineCap='round';
 const palette=['#33ffdb','#4589ff','#a391ff','#43beff','#b1faff','#4170ff'];
 for(let i=0;i<1350;i++){
   const [a,b,d,m,v]=dust[i],t=TAU*a+spin*.19;
   const z=(b+4-(p*p*1.83+p*.3)*(.65+.7*d))%1;
   const r=radius*exp(length*(1-z));
   if(r>min(far,outer)*2||r<aperture*.6)continue;
   const head=section(r),tail=r*(1-(.02+.28*flight)*m*m);
   const A=t+1.38*(1-z)**1.2;
   const [X,Y]=point(head,r,A);
   const [U,V]=point(section(tail),tail,A-.064*m*m*flight);
   c.strokeStyle=palette[i%6];c.lineWidth=.42+v**5*1.5;
   c.globalAlpha=energy*(.1+.64*m)*ease(1,.85,z)*ease(0,.21,z);
   segment(c,X,Y,U,V);
 }
 c.restore();
 c.save();c.globalCompositeOperation='lighter';
 if(outer<reach+18+u*.07)halo(c,x,y,outer,18+u*.07,'#43ffed',energy);
 const edge=max(aperture,radius);
 halo(c,x,y,edge,8+u*.09,'#79eaff',energy*.93);
 const flare=energy*(.23+ease(.32,.69,p)*(1-ease(.69,.81,p)));
 bloom(c,x,y,u*.24,u*.24,'#b3fcff',flare);
 bloom(c,x,y,w*.62,u*.012,'#dbffff',flare*.83);
 bloom(c,x,y,u*.085,u*.089,'#ffffff',flare);
 c.restore();
}

// Model the disk as tilted concentric orbits. Its back half is occulted
// by the central shadow. The nearer arcs pass in front of the lower rim.
function gas(c,r,p,energy,front){
 c.save();
 c.globalCompositeOperation='lighter';
 const heat=['#ffa053','#ff541c','#ffa652','#ffdb94','#ff7a41','#ff5e32'];
 const tilt=.13+.12*(1-ease(.18,.6,p));
 c.scale(r,r*tilt);
 for(let i=front?1:0;i<1600;i+=2){
   const [a,b,t,m,k]=dust[i],radius=1.045+4.8*a*a;
   const phase=(b*TAU+22*p/(radius**1.5))%TAU;
   const angle=phase*.5+(front?0:PI);
   const span=min(.018+t*t*.48, (front?PI:TAU)-angle);
   c.strokeStyle=heat[i%heat.length];
   c.globalAlpha=energy*(.07+m*.54)*(1-a*.85);
   c.lineWidth=(1+k*k*5)/r;
   c.beginPath();c.arc(0,(m-.5)*.43,radius,angle,angle+span);c.stroke();
 }
 c.restore();
}
function jet(c,d,r,p,energy,sign){
 c.save();
 c.scale(1,sign);
 c.globalCompositeOperation='lighter';
 const end=d*ease(.23,.56,p),width=r*.12+d*.029;
 if(end<1){c.restore();return}
 const twist=p*9+sign;
 c.fillStyle=gradient(c,0,0,0,end,[[0,'#ffe0b0'],[.3,'#ffa63d'],[.71,'#ff5421'],[1,'#ec482300']]);
 c.globalAlpha=energy*.33;
 c.beginPath();c.moveTo(0,0);
 c.bezierCurveTo(width*1.4,end*.12,width*.28,end*.36,width*2.05,end);
 c.lineTo(-2.2*width,end);
 c.bezierCurveTo(-width*.42,end*.32,-width*1.6,end*.07,0,0);c.fill();
 bloom(c,0,end*.28,width*6,end*.72,'#ff4b13',.67);
 bloom(c,0,end*.21,width*1.6,end*.95,'#ffb945',1);
 c.lineCap='round';
 for(let i=0;i<75;i++){
   const [t,b,k,m]=dust[i];
   c.strokeStyle=i%2?'#ff6428':'#ffc677';
   c.globalAlpha=energy*(.08+.24*m);
   c.lineWidth=.44+k*1.3;
   c.beginPath();
   for(let j=0;j<=23;j++){
     const q=j/23*(.6+.4*t);
     const x=(.2+q*1.25)*cos(twist+q*6+TAU*b)*k*k*width;
     c.lineTo(x,q*end);
   }
   c.stroke();
 }
 c.globalAlpha=energy;
 c.strokeStyle=gradient(c,0,0,0,end,[[0,'#fffffb'],[.41,'#fff9dc'],[1,'#fffac400']]);
 c.lineWidth=max(1.5,width*.24);
 segment(c,0,0,0,end);
 for(let i=0;i<435;i++){
   const [t,b,k,m]=dust[i],q=(b+3.8*p*(.43+.55*k))%1;
   const dx=(t-.5)*width*(1+q*8);
   c.globalAlpha=energy*sin(q*PI)*(.2+.7*m);
   c.lineWidth=.5+.86*k;
   segment(c,dx,q*end,dx*.916,q*end-end*.067*m);
 }
 c.restore();
}

export function quasar(s){
 const {home,dest,ctx:c,w,h,core,p}=s;
 const u=min(w,h),d=hypot(w,h),flash=ease(.38,.61,p)*(1-ease(.61,.76,p));
 const heat=ease(.02,.29,p)*(1-ease(.79,.995,p));
 const growth=ease(.08,.5,p);
 const x=mix(core.x,w*.5,growth),y=mix(core.y,h*.5,growth);
 const full=mix(core.r,.158*u,growth),r=full*(1-ease(.47,.621,p));
 const tilt=.09+.25*ease(.08,.56,p);
 const cs=cos(tilt),sn=sin(tilt);
 home.style.transformOrigin=core.x+'px '+core.y+'px';
 home.style.transform='scale('+(1+growth*.27)+')';
 home.style.opacity=1-ease(.045,.38,p);
 if(!heat){if(p>.5)dest.style.opacity=1;return;}
 // The two sides part along the polar axis. The right edge leads.
 const reach=w*.5*cs+h*.5*sn;
 const right=(reach+2)*ease(.58,.914,p),left=(reach+2)*ease(.62,.98,p);
 const corners=[[-left,-d],[right,-d],[right,d],[-left,d]].map(([X,Y])=>[x+cs*X-sn*Y,y+cs*Y+sn*X]);
 c.save();
 if(right>0){
   dest.style.opacity=ease(.58,.635,p);
   dest.style.clipPath='polygon('+corners.map(([X,Y])=>X+'px '+Y+'px').join(',')+')';
   c.beginPath();c.rect(0,0,w,h);
   corners.forEach(([X,Y],i)=>i===0?c.moveTo(X,Y):c.lineTo(X,Y));
   c.closePath();c.clip('evenodd');
 }
 scatter(c,w,h,x,y,.31*growth,.82*heat,'#ffd2aa');
 c.translate(x,y);c.rotate(tilt);
 bloom(c,0,0,u*1.2,u*.75,'#6f1808',heat*.74);
 if(r>1){
   bloom(c,0,0,r*6.7,r*1.02,'#f75a1b',heat*.64);
   bloom(c,0,0,r*5,r*.22,'#ffcf6b',heat*.68);
   gas(c,r,p,heat,false);
 }
 jet(c,d*.97,full,p,heat,1);
 jet(c,d*.97,full,p,heat,-1);
 if(r>1){
   c.globalAlpha=heat;c.fillStyle='#020101';
   c.beginPath();circle(c,0,0,r);c.fill();
   c.globalCompositeOperation='lighter';
   halo(c,0,0,r,r*.36,'#ff6c22',heat);
   halo(c,0,0,r*.98,r*.078,'#ffda9f',heat);
   // Layer the lensing arcs closer together as they approach the shadow.
   for(let i=0;i<96;i++){
     const [a,b,k,t]=dust[i],radius=r*(1+.05*a+.3*a**5);
     c.lineWidth=.5+1.4*b;c.strokeStyle=i%3?'#ff5e22':'#ffdf88';
     const start=TAU*t+p*2.1+k*3;
     c.globalAlpha=heat*(.21+.35*k)*(1-a*.75);
     c.beginPath();c.arc(0,0,radius,start,start+1.1*k);c.stroke();
   }
   gas(c,r,p,heat,true);
   const a=heat*(.48+.4*growth);
   bloom(c,0,r*.22,r*5.1,r*.38,'#ff4312',a);
   bloom(c,0,r*.205,r*4.5,r*.095,'#fff599',a);
   bloom(c,-r*.83,r*.16,r*.67,r*.22,'#fffdda',a);
 }
 c.restore();
 c.save();c.globalCompositeOperation='lighter';
 // Streaks across the lens stay horizontal as the disk tips.
 bloom(c,x,y,w*.85,u*.017,'#ffd2a3',flash*.97);
 bloom(c,x,y,u*.65,u*.68,'#ff5622',flash);
 bloom(c,x,y,u*.27,u*.29,'#fffad1',flash);
 for(let i=0;i<6;i++){
   const offset=(i-2.4)*u*.18;
   bloom(c,x+offset,y,u*(.12+.035*i),u*.021,i%2?'#ff8e3b':'#d63512',flash*.52);
 }
 if(right>0){
   c.translate(x,y);c.rotate(tilt);
   for(const X of [-left,right]){
     const a=heat*ease(.58,.665,p);
     bloom(c,X,0,u*.26,d*1.35,'#ff6e15',a*.97);
     bloom(c,X,0,u*.025,d*1.35,'#fff2a5',a);
     c.globalAlpha=a;c.strokeStyle='#fff7c7';c.lineWidth=1.75;
     segment(c,X,-d,X,d);
   }
 }
 c.restore();
}

// Watch the halo turn edge-on. The near and far rims meet in a bright
// horizontal line, then carry the two edges of the incoming page apart.
export function horizon(s){
 const {ctx:c,home,dest,w,h,p,core}=s;
 const u=min(w,h),tilt=ease(.065,.54,p),opening=ease(.55,.968,p);
 const energy=ease(0,.21,p)*(1-ease(.81,.98,p));
 const x=mix(core.x,.5*w,tilt),y=mix(core.y,.5*h,tilt);
 const travel=w*.65*ease(.21,.53,p);
 const rx=mix(core.r,u*.30,ease(.07,.37,p))+travel;
 const ry=max(.62,mix(core.r,u*.18,ease(.06,.315,p))*cos(tilt*PI/2));
 const pulse=sin(tilt*PI);
 const top=y*(1-opening),bottom=y+(h-y)*opening;
 home.style.opacity=1-ease(.035,.34,p);
 home.style.transformOrigin=core.x+'px '+core.y+'px';
 home.style.transform='scale('+(1+.26*tilt)+','+(1-.75*tilt)+')';
 if(opening>0){
  dest.style.opacity=ease(.55,.65,p);
  dest.style.clipPath='inset('+top+'px 0 '+(h-bottom)+'px 0)';
 }
 if(!energy)return;
 c.save();
 scatter(c,w,h,x,y,-tilt*.04,.45*energy,'#96ffdf');
 c.globalCompositeOperation='lighter';
 const length=max(rx*1.6,w*.61);
 const focus=energy*(.62+.38*sin(p*PI));
 const wave=ease(.1,.31,p)*(1-ease(.55,.94,p));
 const ray=gradient(c,x-length,0,x+length,0,[
   [0,'#3beaad00'],[.24,'#2ca998'],[.39,'#78ffdf'],[.5,'#e3ffff'],[.65,'#a4ffe7'],[.89,'#399992'],[1,'#56fcba00']]);
 const thread=gradient(c,x-length,0,x+length,0,[
   [0,'#66ffc300'],[.31,'#49cfbe'],[.5,'#66ffe9'],[.74,'#c1ffe9'],[1,'#63ffbe00']]);
 // Broader, slower wavelengths are furthest from the crease.
 for(const sign of [-1,1]){
   c.save();c.translate(x,sign>0?bottom:top);c.scale(1,sign);
   c.beginPath();c.rect(-w,0,w*2,h);c.clip();
   bloom(c,0,0,length*1.6,u*.68,'#006e61',focus*.43);
   bloom(c,0,0,length,u*(.36-.29*tilt),'#1ccaae',focus*.27);
   if(wave>0){
     c.translate(-x,0);
     c.strokeStyle=thread;
     for(let i=0;i<=40;i++){
       const z=i/40,span=max(.41*w,u*.72);
       c.beginPath();
       for(let j=0;j<=150;j++){
         const f=(j/150-.5)*2*max(w*.55,u*.55)/span;
         const phase=f*6-9*p+z*3;
         const a=.44+.27*sin(phase*1.35)+.16*sin(-phase*2.08+4.6*z+14*p);
         const envelope=exp(-1.04*f*f);
         const yOff=(z**1.9*.25+(a+.16)*(.2+.8*z)*.21)*envelope;
         const lobe=u*wave*(.45+.55*pulse)*yOff;
         c.lineTo(x+span*f,lobe);
       }
       c.globalAlpha=wave*(.165+.44*(1-z)**2);
       c.lineWidth=i%8===0?1:.84;c.stroke();
     }
   }
   c.restore();
 }
 if(p<.55){
   c.save();c.translate(x,y);
   c.strokeStyle='#69ffdd';
   for(let i=20;i>0;i--){
     const q=i/20;
     const spread=.48*q**1.3*pulse;
     c.lineWidth=i%5?.63:1.1;
     c.globalAlpha=energy*(1-.75*q)*.32;
     c.beginPath();c.ellipse(0,0,rx*(1+spread),ry*(1+spread),0,0,TAU);c.stroke();
   }
   c.restore();
   c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
   c.globalCompositeOperation='source-over';
   c.fillStyle='#01090a';c.globalAlpha=focus*.94;c.fill();
   c.globalCompositeOperation='lighter';
   for(const [thick,a] of [[22,.03],[9,.07],[4,.21],[1.5,1]]){
     c.globalAlpha=energy*a;c.strokeStyle=ray;c.lineWidth=thick;c.stroke();
   }
   // A few slowly precessing points track the actual near and far limbs.
   for(let i=0;i<425;i++){
     const [q,r,k,b]=dust[i],angle=q*TAU+4*p;
     const f=1+.22*r*r*pulse;
     const X=x+cos(angle)*rx*f,Y=y+sin(angle)*ry*f;
     c.globalAlpha=energy*(.2+.8*b);c.fillStyle='#defef4';
     c.fillRect(X,Y,1+k,1+k);
     if(i<5)bloom(c,X,Y,u*.04,u*.023,'#aaffe9',.6);
   }
 }
 const seam=energy*ease(.36,.51,p);
 for(const Y of [top,bottom]){
   bloom(c,x,Y,w,u*.055,'#24ffc1',seam*.81);
   bloom(c,x,Y,w,u*.011,'#e4ffff',seam*.91);
   c.strokeStyle=ray;c.globalAlpha=seam;c.lineWidth=1.38;
   segment(c,0,Y,w,Y);
 }
 c.globalAlpha=1;
 const spark=energy*sin(ease(.39,.68,p)*PI);
 bloom(c,x,y,u*.15,u*.15,'#b5fff2',spark*.66);
 bloom(c,x,y,u*.006,u*.26,'#affffd',spark*.83);
 c.restore();
}
