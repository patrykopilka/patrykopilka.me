// All distances are CSS pixels. The clock is supplied by the player, so
// every reflection, orbit and glint can be scrubbed backwards.
const {sin,cos,PI,sqrt,max,min,hypot,abs,pow,floor}=Math;
const turn=2*PI;
const mix=(a,b,t)=>a+t*(b-a),sat=x=>min(1,max(0,x));
const ease=(a,b,p)=>{const t=sat((p-a)/(b-a));return t*t*(3-2*t)};
let seed=7413;
const rand=()=> (seed=seed*16807%2147483647)/2147483647;
const motes=Array.from({length:1800},()=>[rand(),rand(),rand(),rand()]);
function ramp(g,stops){
 for(const [k,color] of stops)g.addColorStop(k,color);
 return g;
}
const radial=(c,x,y,r,stops)=>ramp(c.createRadialGradient(x,y,0,x,y,r),stops);
const linear=(c,x,y,a,b,stops)=>ramp(c.createLinearGradient(x,y,a,b),stops);
function circle(c,x,y,r,fill,stroke,weight=1){
 c.beginPath();c.arc(x,y,r,0,turn);
 if(fill){c.fillStyle=fill;c.fill()}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=weight;c.stroke()}
}
function bloom(c,x,y,r,color,amount,aspect=1,angle=0){
 if(r<=0||amount<.001)return;
 c.save();c.translate(x,y);c.rotate(angle);c.scale(1,aspect);c.globalAlpha*=sat(amount);
 c.fillStyle=radial(c,0,0,r,[[0,color],[.13,color+'a3'],[.39,color+'37'],[1,color+'00']]);
 c.fillRect(-r,-r,2*r,2*r);c.restore();
}
function sparkle(c,x,y,r,color,a){
 bloom(c,x,y,r,color,a);
 bloom(c,x,y,r*1.6,'#e5ffff',a,.046);
 bloom(c,x,y,r*.77,'#ffffff',a,.066,PI/2);
}
function field(c,w,h,p,a,ox,oy){
 if(a<=0)return;
 c.save();c.globalAlpha=a;
 c.fillStyle='#01050d';c.fillRect(0,0,w,h);
 c.fillStyle='#deefff';
 const count=min(1740,220+w*h/800);
 for(let i=0;i<count;i++){
   const [u,v,t,m]=motes[i], z=1+(1-p)*(.18+t*t*1.5),size=.45+1.8*m**5;
   const x=ox+(w*u-ox)*z, y=oy+(h*v-oy)*z;
   if(x<0||y<0||x>w||y>h)continue;
   c.globalAlpha=a*(.24+.6*m);c.fillRect(x,y,size,size);
   if(m>.99)bloom(c,x,y,9,'#81b6ff',.62);
 }
 c.restore();
}

// Orthographic projection of the site's own credited Solar System Scope maps.
// Put the coastline / storm on the sunlit side, not the dark hemisphere.
const maps=new Map();
function globeMap(s){
 const key=s.key, img=s.node?.querySelector('img')??s.home.contentDocument.querySelector('[data-planet="'+key+'"] img');
 if(maps.has(key))return maps.get(key);
 if(!img?.complete||!img.naturalWidth)return null;
 const side=750,out=document.createElement('canvas');
 const w=out.width=img.naturalWidth,h=out.height=img.naturalHeight;
 const c=out.getContext('2d',{willReadFrequently:true});
 c.drawImage(img,0,0);
 const pixels=c.getImageData(0,0,w,h).data;
 out.width=out.height=side;
 const image=c.createImageData(side,side),data=image.data;
 const meridian={earth:.566,saturn:.5,neptune:.542,jupiter:.378}[key];
 for(let j=0;j<side;j++){
   const v=(j+.5)*2/side-1, span=sqrt(1-v*v), lat=Math.acos(-v)/PI;
   const row=floor(lat*h);
   for(let i=0;i<side;i++){
     const u=(i+.5)*2/side-1;
     if(abs(u)>span)continue;
     const lon=meridian+Math.asin(u/span)/turn;
     const at=4*(row*w+floor(lon*w)),ix=4*(j*side+i);
     const n=sqrt(span*span-u*u);
     // Ice-blue thin haze and gradual falloff at the limb.
     const a=.54+.46*sqrt(n);
     for(let k=0;k<3;k++)data[ix+k]=pixels[at+k]*a;
     data[ix+3]=255;
   }
 }
 c.putImageData(image,0,0);
 maps.set(key,out);
 return out;
}
function rings(c,x,y,r,a,front){
 if(a<=0)return;
 c.save();c.translate(x,y);c.rotate(-.38);c.scale(r,r*.27);
 for(let i=0;i<128;i++){
   const [u,v]=motes[i],rr=1.21+.65*i/128;
   if(rr>1.65&&rr<1.71)continue;
   c.globalAlpha=a*(.18+.67*v)*min(1,(rr-1.18)*7);
   c.lineWidth=.005+u*.004;
   c.strokeStyle=i%3===0?'#e8d195':'#faf7d9';
   c.beginPath();c.arc(0,0,rr,front?0:PI,front?PI:turn);c.stroke();
 }
 c.restore();
}
export function daybreak(s){
 const {ctx:c,p,w,h,key,planet:o,home,dest}=s;
 const air={earth:'#6eaaff',neptune:'#37ddff',saturn:'#e9cc94',jupiter:'#ffab6f'}[key];
 const saturn=key==='saturn';
 const enter=ease(0,.262,p), pull=ease(.09,.746,p), returnToOrbit=ease(.57,.98,p);
 const dawn=ease(.04,.44,p), handoff=ease(.6,.863,p);
 const start=max(w*.91,h*.82), scaled=min(w,h)*(saturn?.238:.325);
 const r=mix(mix(start,scaled,pull),o.r*(saturn?.83:1),returnToOrbit);
 const x=mix(mix(.46,.515,pull)*w,o.x,returnToOrbit);
 const y=mix(mix(.625*h+r,.53*h,pull),o.y,returnToOrbit);
 const sunAngle=mix(Math.asin(min(.22,.2*w/start)),-1.17,ease(.09,.69,p));
 const nx=sin(sunAngle),ny=-cos(sunAngle);
 const sx=x+r*nx,sy=y+r*ny;
 const light=enter*(1-handoff);
 home.style.opacity=ease(.575,.845,p);
 dest.style.opacity=1-enter;
 dest.style.transformOrigin=(w*.46)+'px '+(h*.625)+'px';
 dest.style.transform='scale('+(1-.038*enter)+')';
 field(c,w,h,p,enter*(1-ease(.575,.895,p)),w*.5,h*.48);
 if(p>.04&&light>0){
   const map=globeMap(s);
   const aura=min(r*.75,h*.45), thick=min(r*.18,h*.04);
   const shell=r+aura,edge=r/shell;
   c.save();c.globalAlpha=light;
   circle(c,x,y,shell,radial(c,x,y,shell,[[0,'#020915'],[edge,air+'de'],[edge+(1-edge)*.085,air+'51'],[edge+(1-edge)*.37,air+'16'],[1,air+'00']]));
   const ring=ease(.315,.54,p)*light;
   if(saturn)rings(c,x,y,r,ring,false);
   c.save();c.beginPath();c.arc(x,y,r,0,turn);c.clip();
   c.translate(x,y);c.rotate(-.54*dawn+(key==='earth'?0:.125));c.fillStyle=air;c.fillRect(-r,-r,2*r,2*r);
   if(map)c.drawImage(map,-r,-r,2*r,2*r);
   c.restore();
   const fx=x+r*nx*1.83,fy=y+r*ny*1.83;
   circle(c,x,y,r,radial(c,fx,fy,r*2.9,[[0,air+'19'],[.315,air+'33'],[.364,'#030c1b40'],[.44,'#030918db'],[.56,'#01050df9'],[1,'#010208']]));
   circle(c,x,y,r,radial(c,x,y,r,[[.52,air+'00'],[.856,air+'08'],[.962,air+'4a'],[1,air+'aa']]));
   const rim=r+thick;
   circle(c,x,y,rim,ramp(c.createRadialGradient(x,y,r-thick,x,y,rim),[[0,air+'00'],[.334,air+'4f'],[.5,'#f3ffff'],[.574,air+'87'],[1,air+'00']]));
   if(saturn)rings(c,x,y,r,ring,true);
   c.restore();
 }
 s.globe(x,y,r/(saturn?.83:1),handoff,-.16*(1-returnToOrbit));
 const shine=enter*(1-ease(.54,.824,p));
 if(shine>0){
   c.save();c.globalCompositeOperation='screen';c.globalAlpha=shine;
   const d=min(r*1.13,h*.373,w*.37)*(1+.32*sin(p*PI*2));
   bloom(c,sx,sy,d*1.68,air,.8);
   bloom(c,sx,sy,d*.69,'#ffaf59',.89);
   bloom(c,sx,sy,d*.22,'#fffbdf',1);
   bloom(c,sx,sy,d*1.79,'#ffc888',.675,.017);
   bloom(c,sx,sy,d*1.58,'#fff1ce',.56,.013,sunAngle);
   sparkle(c,sx,sy,d*.077,'#ffffed',1);
   // Flare ghosts move through the optical center, opposite the light source.
   for(const t of [.52,.65,1.35,1.47,1.69,1.745,2.2]){
     const xx=sx+(w/2-sx)*t,yy=sy+(h/2-sy)*t;
     const r=d*(.06+.22*(.5+.5*cos(t*14))**2);
     circle(c,xx,yy,r,radial(c,xx,yy,r,[[0,'#73efd408'],[.72,'#73efd405'],[.965,air+'18'],[1,air+'00']]));
   }
   c.restore();
 }
}

// Work along the long axis of the screen, weaving three gauzy bands from
// the retreating paper edge. The last turn winds tightly around the globe.
export function helix(s){
 const {ctx:c,p,w,h,key,planet:o,home,dest}=s;
 const tall=h>w,D=tall?h:w,B=tall?w:h;
 const sign=s.cache.helixSign??=((tall?o.y:o.x)<D/2?-1:1);
 const u=sign>0?(tall?o.y:o.x):D-(tall?o.y:o.x);
 const v=tall?o.x:o.y;
 const flow=ease(.045,.65,p),emerge=ease(.19,.64,p),close=ease(.58,.974,p);
 const spin=p*4.4,trail=ease(.245,.755,p);
 const anchor=mix(.78*D,u,close), center=mix(.48*B,v,close);
 const radius=mix(.113*B,o.r,close);
 const r=radius*emerge;
 const x=tall?center:sign>0?anchor:D-anchor,y=tall?(sign>0?anchor:D-anchor):center;
 const offset=.055*D*flow;
 const slash=i=>D*(1.11-flow*1.28)+B*ease(.05,.18,p)*(.094*sin(2*PI*i+spin)+.04*sin(3*PI*i+spin));
 const clip=[];
 const at=(a,b)=>{const j=sign>0?a:D-a;return tall?b+'px '+j+'px':j+'px '+b+'px'};
 clip.push(at(0,0));
 for(let i=0;i<=40;i++)clip.push(at(slash(i/40),B*i/40));
 clip.push(at(0,B));
 dest.style.clipPath='polygon('+clip.join(',')+')';
 dest.style.transform='translate('+(tall?0:-sign*offset)+'px,'+(tall?-sign*offset:0)+'px)';
 dest.style.opacity=1-ease(.05,.635,p);
 home.style.opacity=ease(.465,.854,p);
 const alpha=ease(.052,.273,p)*(1-ease(.77,.985,p));
 if(alpha<=0){if(p>.5)s.globe(o.x,o.y,o.r);return}
 c.save();c.translate(tall?0:sign>0?0:w,tall&&sign<0?h:0);
 if(tall)c.transform(0,sign,1,0,0,0);else c.scale(sign,1);
 const gold=key==='saturn'?'#ff9d52':key==='jupiter'?'#ffbe50':key==='earth'?'#6379ff':'#cd78ff';
 const colors=[['#34ffc0','#aeffe3','#62ff9e'],[gold,'#fff1bf','#cdffab'],['#2187ff','#57d6ff','#6dffe9']];
 const coils=1.26+.37*close, width=B*min(1.09,D/B*.778);
 const phase=(t,k)=>t*coils*turn-spin+k*turn/3;
 const start=max(-.2*D,(1-flow*1.34)*D-offset);
 const tail=ease(.42,.958,p);
 // Blend the distributed page edge into a helical path. Its endpoint
 // approaches the globe tangentially, with front and back passes.
 function onRibbon(t,k,z,l){
   const a=phase(t,k),envelope=sin(t*PI);
   const drift=width*(.153*sin(turn*t-.53*spin)+.044*cos(2*turn*t+.3*spin));
   const b=.5+.27*cos(k*turn/3+spin*.48)+.15*z;
   const edge=slash(b)-offset;
   const feed=ease(0,.36,t);
   const distance=width*(.109+.064*envelope+.081*z+.01*l*sin(15*t+spin));
   const amplitude=mix(distance,r*(1.25+.17*z),ease(.68,1,t));
   const pathX=mix(mix(edge,start,flow),anchor,t);
   const pathY=mix(B*b,center,feed)+drift*envelope;
   const angle=a+z*.21+l*.026;
   return [
     pathX+cos(angle)*amplitude*(.35+.65*ease(.61,.93,t)),
     pathY+sin(angle)*amplitude*feed
   ];
 }
 c.globalCompositeOperation='screen';
 for(let k=0;k<3;k++){
   const [x1,y1]=onRibbon(.427,k,0,0);
   bloom(c,x1,y1,width*.41,colors[k][0],.18*alpha*(1-tail),.53);
 }
 c.restore();
 if(emerge>0)s.globe(x,y,r,emerge,-.55*(1-close));
 c.save();c.translate(tall?0:sign>0?0:w,tall&&sign<0?h:0);
 if(tall)c.transform(0,sign,1,0,0,0);else c.scale(sign,1);
 c.globalCompositeOperation='screen';
 const end=min(1,.13+emerge*1.22);
 c.lineCap='round';
 for(let k=0;k<3;k++){
   const [base,bright,edge]=colors[k];
   const shade=linear(c,start,0,anchor,0,[[0,bright+'ac'],[.18,base],[.53,base],[.85,edge],[1,bright]]);
   const n=51;
   for(let i=0;i<n;i++){
     const [l,m,t,d]=motes[83*k+i],z=2*i/n-1;
     const lo=sat(tail+(.04+.12*d)*sin(PI*tail));
     const hi=end*(.93+.07*t);
     if(lo>=hi)continue;
     const strong=i%9===0||i===n-1;
     const points=max(26,floor(97*(hi-lo)));
     c.beginPath();
     for(let j=0;j<=points;j++){
       const u=mix(lo,hi,j/points),[x,y]=onRibbon(u,k,z,(l-.5)*2);
       c.lineTo(x,y);
     }
     c.globalAlpha=alpha*(strong?.55:.175+.128*m);
     c.lineWidth=strong?1.27:.46+.8*m;
     c.strokeStyle=strong?shade:base;
     c.stroke();
     if(strong){
       c.globalAlpha=.126*alpha;
       c.lineWidth=.014*width;c.strokeStyle=shade;c.stroke();
     }
   }
   for(let i=0;i<380;i++){
      const [l,m,u,b]=motes[380*k+i];
      const t=(u+trail*1.26)%1;if(t<tail||t>end)continue;
      const [x,y]=onRibbon(t,k,(l-.5)*2.69,m-.5);
      const size=(.5+1.7*b**4)*min(1.15,width/380);
      c.globalAlpha=alpha*m*ease(tail,tail+.09,t)*ease(end,end-.1,t);
      c.fillStyle=i%2?bright:edge;c.fillRect(x,y,size,size);
      if(i%47===0)sparkle(c,x,y,14,base,.69);
   }
 }
 c.globalAlpha=alpha*emerge;
 bloom(c,anchor,center,max(.01,r*2.2),s.color,.37);
 c.restore();
}

function metal(c,x,y,r,rotation,colors){
 const g=c.createConicGradient(rotation,x,y);
 for(let i=0;i<=colors.length;i++)g.addColorStop(i/colors.length,colors[i%colors.length]);
 return g;
}
function iris(c,r,hole,theta,side){
 // Each blade meets the next along the same quadratic arc. The free edge
 // swings through a smaller angle as the diaphragm closes.
 const n=10,delta=turn/n;
 const twist=.28+.68*(1-hole/r);
 const ir=hole/cos(delta/2);
 function polar(d,a){return [d*cos(a),d*sin(a)]}
 const m=(r+ir)*.5;
 c.save();c.rotate(theta);
 for(let i=0;i<n;i++){
   c.save();c.rotate(delta*i);
   const shade=.52+.47*cos(theta+delta*i+.7);
   const blade=new Path2D();
   const outer=polar(r*1.01,twist),inner=polar(ir,0),shoulder=polar(ir,delta);
   blade.moveTo(...inner);
   blade.quadraticCurveTo(...polar(m,.068*twist),...outer);
   blade.arc(0,0,1.01*r,twist,twist+delta);
   blade.quadraticCurveTo(...polar(m,.068*twist+delta),...shoulder);
   blade.quadraticCurveTo(...polar(hole*.977,delta/2),...inner);
   blade.closePath();
   c.save();c.clip(blade);
   c.fillStyle=linear(c,...polar(m,-.27),...polar(m,.66),[
     [0,'#040b0d'],[.38,'#253631'],[.54,'#435a56'],[.81,'#263737'],[1,'#0e1c1e']]);
   c.fillRect(-r,-r,r*2,r*2);
   c.fillStyle=radial(c,0,0,r,[[0,'#001016ba'],[min(.84,hole/r),'#01231b90'],[.93,'#02080aa2'],[1,'#01060bf9']]);
   c.fillRect(-r,-r,r*2,r*2);
   c.fillStyle='rgba(2,8,12,'+(.59-.58*shade)+')';c.fillRect(-r,-r,r*2,r*2);
   c.lineWidth=max(.34,side*.00085);
   for(let j=1;j<58;j++){
     const a=j*delta/58;
     c.strokeStyle=j%4===2?'#adfff50c':'#00000018';
     c.beginPath();c.moveTo(...polar(ir,a));
     c.quadraticCurveTo(...polar(m,.068*twist+a),...polar(r,twist+a));
     c.stroke();
   }
   c.restore();
   c.lineWidth=side*.0047;c.strokeStyle='#0106099c';c.stroke(blade);
   c.beginPath();c.moveTo(...inner);
   c.quadraticCurveTo(...polar(m,.068*twist),...outer);
   c.lineWidth=max(.65,side*.0018);c.strokeStyle='#c3ebdd9c';c.stroke();
   c.beginPath();c.moveTo(...inner);c.quadraticCurveTo(...polar(hole*.977,delta/2),...shoulder);
   c.lineWidth=max(1.15,side*.0032);c.strokeStyle='#abffdf';c.stroke();
   c.restore();
 }
 c.restore();
}
function lens(c,R,hole,p,side,color){
 const ring=metal(c,0,0,R,p*.64,['#314841','#070d0d','#53635d','#a5b9ae','#21372d','#536863','#03090c','#182522','#859a94','#0f191a']);
 const brass=metal(c,0,0,R,.5-p*.59,['#412806','#bb9765','#fff9b6','#9d6722','#5d410a','#fff8be','#af894d','#fffcc6','#704c33']);
 iris(c,.781*R,hole,1.33*p,side);
 for(const [radius,thickness,material] of [[.779,.021,ring],[.798,.023,'#070909'],[.817,.017,brass],[.865,.086,'#101a1a'],[.908,.009,brass],[.932,.047,ring],[.958,.008,'#020504'],[.979,.038,ring],[1,.009,'#44534d']]){
   circle(c,0,0,radius*R,null,material,thickness*R+.72);
 }
 c.save();c.rotate(-.83*p);
 for(let i=0;i<180;i++){
    c.rotate(turn/180);
    const bold=i%15===0,med=i%5===0;
    c.fillStyle=bold?'#eff9d8':med?'#b3c9b9':'#798982';
    const w=bold?.008:med?.004:.0025;
    c.fillRect(-.5*R*w,-.89*R,w*R,R*(bold?.048:med?.029:.016));
    c.fillStyle='#020a0a6b';c.fillRect(-.002*R,-.991*R,.004*R,.026*R);
    if(bold)circle(c,0,-.826*R,.0054*R,brass);
 }
 c.restore();
 // The front element: a pair of off-axis reflective crescents and speckled coating.
 c.save();c.beginPath();c.arc(0,0,.773*R,0,turn);c.clip();
 c.globalCompositeOperation='screen';c.globalAlpha*=ease(.002,.26,p);
 const halo=radial(c,0,0,R,[[0,'#00100d08'],[.56,'#0b674924'],[.735,'#08c29343'],[.78,'#16846203'],[1,'#00000000']]);
 c.fillStyle=halo;c.fillRect(-R,-R,2*R,2*R);
 for(const sign of [1,-1]){
   c.rotate(PI);c.rotate(.26*p);
   const g=radial(c,.18*R,.23*R,1.23*R,[[0,'#0e9ebd00'],[.655,'#0b94ac04'],[.749,sign===1?'#8fffea41':'#35a9ff2a'],[.77,'#eeffdf74'],[.774,'#a5efdd00'],[1,'#01080800']]);
   c.fillStyle=g;c.fillRect(-R,-R,2*R,2*R);
 }
 for(let i=0;i<140;i++){
   const [u,v,m,d]=motes[i], b=(.001+.003*u)*R;
   c.fillStyle=i%2?'#bdfffa39':'#dcfff516';
   c.fillRect(R*(2*u-1),R*(2*v-1),b,b);
 }
 c.restore();
}
export function aperture(s){
 const {ctx:c,p,w,h,planet:o,home,dest,color}=s;
 const unit=min(w,h),start=hypot(w,h)*.506;
 const snap=ease(.012,.54,p),open=ease(.52,.786,p),seat=ease(.599,.984,p);
 const x=mix(w*.5,o.x,seat), y=mix(h*.5,o.y,seat);
 const R=mix(mix(start*1.49,.453*unit,ease(0,.481,p)),o.r*1.48,seat);
 const hole=min(.703*R,mix(mix(start,.001*unit,snap),.565*R,open));
 const portal=ease(.453,.54,p);
 const radius=mix(unit*.17,o.r,seat);
 dest.style.opacity=1-portal;
 const zoom=1-.47*ease(.009,.515,p);
 dest.style.transform='scale('+zoom+')';
 dest.style.clipPath='circle('+(hole*1.1/zoom)+'px at 50% 50%)';
 home.style.opacity=ease(.2,.651,p);
 const fade=1-ease(.779,.997,p);
 const side=min(unit,2*R);
 if(open>0)s.globe(x,y,radius,ease(.527,.613,p),-.59*(1-seat));
 if(!fade)return;
 c.save();c.translate(x,y);
 if(portal>=1){
   const k=1-ease(.785,.98,p);
   c.globalAlpha=k;
   circle(c,0,0,hole,radial(c,0,0,hole,[[.14,'#02432900'],[.88,'#0f80615c'],[1,'#c4ffe7a8']]));
 }
 if(fade<1){
   const canvas=s.cache.lensPlate??=document.createElement('canvas');
   const n=max(8,Math.ceil(2.04*R));
   canvas.width=canvas.height=n;
   const d=canvas.getContext('2d');d.translate(.5*n,.5*n);
   lens(d,R,hole,p,side,color);
   c.globalAlpha=fade;c.drawImage(canvas,-.5*n,-.5*n);
 }else lens(c,R,hole,p,side,color);
 c.globalAlpha=fade*ease(.002,.27,p);
 c.globalCompositeOperation='screen';
 bloom(c,0,0,R*.74,color,.22);
 sparkle(c,0,0,unit*.22,color,ease(.432,.532,p)*(1-ease(.532,.67,p)));
 const theta=2*p+3.39;
 sparkle(c,R*.81*cos(theta),R*.81*sin(theta),.095*R,'#fff8b8',.94);
 c.restore();
}
