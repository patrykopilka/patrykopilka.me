// Time here is normalized, so the same camera move can also be scrubbed backwards.
const {sin, cos, min, max, PI, abs, hypot, sqrt, atan2, floor, pow} = Math;
const turn=2*PI, mix=(a,b,t)=>a+(b-a)*t, clamp=x=>max(0,min(x,1));
const ease=(a,b,t)=>{const q=clamp((t-a)/(b-a));return q*q*(3-2*q)};
let seed=317;
const rand=()=> (seed=seed*16807%2147483647)/2147483647;
const stars=Array.from({length:2400},()=>[rand(),rand(),rand(),rand(),rand()]);

function gradient(c,x,y,r,stops,inner=0) {
  const g=c.createRadialGradient(x,y,inner,x,y,r);
  for(const [p,col] of stops)g.addColorStop(p,col);
  return g;
}
function halo(c,x,y,r,color,opacity=1,aspect=1,tilt=0) {
  if(opacity<.001||r<.2)return;
  c.save();
  c.translate(x,y);c.rotate(tilt);c.scale(1,aspect);c.globalAlpha*=clamp(opacity);
  c.fillStyle=gradient(c,0,0,r,[[0,color],[.165,color+'9a'],[.44,color+'38'],[1,color+'00']]);
  c.fillRect(-r,-r,r*2,r*2);
  c.restore();
}
function band(c,x,y,r,thickness,stops,opacity=1){
  if(opacity<=0||r<.1)return;
  const t=min(r,thickness), box=r+t;
  c.save();
  c.globalAlpha*=clamp(opacity);
  c.fillStyle=gradient(c,x,y,box,stops,r-t);
  c.fillRect(x-box,y-box,box*2,box*2);c.restore();
}
function arc(c,x,y,r,start,sweep,color,opacity,width=1){
  if(opacity<.003||r<.1)return;
  c.strokeStyle=color;c.lineWidth=width;c.globalAlpha=clamp(opacity);
  c.beginPath();c.arc(x,y,r,start,start+sweep);c.stroke();
}

// A single procedural cloud layer. Change the viewing latitude with the
// sphere normal to compress the distant clouds close to the horizon.
let clouds, preparing=false;
function weather(){
  if(clouds)return clouds;
  const n=544, a=new Float32Array(256*256);
  let v=441;
  for(let i=0;i<a.length;i++)a[i]=(v=v*16807%2147483647)/2147483647;
  const noise=(x,y)=>{
    const i=floor(x),j=floor(y),fx=x-i,fy=y-j;
    const u=fx*fx*(3-2*fx),s=fy*fy*(3-2*fy);
    const x1=i&255,x2=(i+1)&255,y1=(j&255)*256,y2=((j+1)&255)*256;
    return mix(mix(a[x1+y1],a[x2+y1],u),mix(a[x1+y2],a[x2+y2],u),s);
  };
  clouds=document.createElement('canvas');
  clouds.width=clouds.height=n;
  const c=clouds.getContext('2d'),img=c.createImageData(n,n),out=img.data;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=i*2/n-1,v=j*2/n-1,q=u*u+v*v;
    if(q>1)continue;
    const z=sqrt(1-q);
    const x=u*4/(z+.45)+4, y=v*8/(z+.45)+8;
    const wind=noise(1.3*x,1.1*y)-.5;
    const t=y+.72*wind+.65*sin(x*.9+y*.38)+.11*noise(x*4,y*5);
    const value=.37*noise(x,t)+.25*noise(x*2.2,t*2.3)+.17*noise(x*5,t*5.4)+
      .11*noise(x*11,t*12)+.065*noise(x*24,t*23)+.035*noise(x*45,t*49);
    const k=4*(j*n+i);
    out[k]=191;out[k+1]=249;out[k+2]=255;
    out[k+3]=255*clamp((value-.36)*2.65)**1.55*(1-z*.72);
  }
  c.putImageData(img,0,0);return clouds;
}

function orbitalSky(c,w,h,p,x,y,a) {
  if(!a)return;
  c.save();c.globalAlpha=a;
  c.fillStyle='#02050c';c.fillRect(0,0,w,h);
  const count=min(1280,160+floor(w*h/1300));
  for(let i=0;i<count;i++){
    const [u,v,z,j,k]=stars[i],d=1+p*(.33+z**3*1.2);
    const px=x+(u*w-x)*d,py=y+(v*h-y)*d;
    const b=.42+j**4*1.85;
    c.fillStyle=k>.67?'#b5d9ff':'#f8fffe';c.globalAlpha=a*(.27+.62*j);
    c.fillRect(px,py,b,b);
  }
  c.restore();
}
function saturnRing(c,x,y,r,p,a,front){
  if(a<=0)return;
  c.save();c.translate(x,y);c.rotate(-.38+.26*p);c.scale(r,r*.28);
  const angle=front?0:PI;
  for(let i=0;i<48;i++){
    const [u,v,z]=stars[i];
    arc(c,0,0,u<.76?1.31+u*.33:1.65+.59*(u-.76),angle,PI,
      z<.6?'#dfff76':'#fff5c3',(.09+.35*v)*a,(.002+.017*z));
  }
  c.restore();
}

// A close pass above the limb. The Earth flight intercepts the exact
// horizon, including the sun position, painted by about-horizon.ts.
export function atmosphere(s) {
  const {ctx:c,planet:orb,p,w,h,key,home,dest,color}=s;
  const earth=key==='earth', saturn=key==='saturn';
  const air=earth?'#67a6ff':key==='jupiter'?'#fcb869':color;
  if(!clouds&&!preparing&&typeof requestIdleCallback==='function'){
    preparing=true;requestIdleCallback(weather);
  }
  const approach=ease(.015,.48,p), lift=earth?ease(.427,.703,p):ease(.47,.965,p);
  const camera=ease(.005,earth?.715:.765,p), altitude=camera*camera;
  const x=mix(orb.x,.46*w,approach);
  const horizon=max(w*.91,h*.82);
  const r=mix(orb.r*(saturn?.83:1),horizon,altitude);
  const sag=horizon-sqrt(horizon*horizon-(.54*w)**2);
  const firstTop=orb.y-orb.r*(saturn?.83:1);
  const top=mix(firstTop,.286*h,approach)+lift*(earth?.339*h:-.34*h-sag);
  const y=top+r;
  const night=ease(.055,.42,p), day=earth?ease(.567,.855,p):ease(.392,.70,p);
  const fade=1-ease(.71,.96,p);
  home.style.opacity=1-night;
  home.style.transformOrigin=orb.x+'px '+orb.y+'px';
  home.style.transform='scale('+(1+.37*night)+')';
  dest.style.opacity=day;
  if(!earth)dest.style.clipPath='circle('+r+'px at '+x+'px '+y+'px)';
  // Except where the rising new page opens, keep an uninterrupted sky.
  c.save();
  if(!earth&&day>0) {
    c.beginPath();c.rect(0,0,w,h);c.moveTo(x+r,y);c.arc(x,y,r,0,turn);c.clip('evenodd');
  }
  orbitalSky(c,w,h,p,x,top,night*(earth?1-day:fade));
  c.restore();
  const material=ease(.145,.405,p);
  const surface=material*(earth?1-ease(.69,.875,p):1-day);
  const ring=material*(1-ease(.39,.57,p));
  if(saturn)saturnRing(c,x,y,r,p,ring,false);
  if(p<.405)s.globe(x,y,r/(saturn?.83:1),1-material,-.12*p);
  if(surface>0){
    c.save();c.globalAlpha=surface;
    c.beginPath();c.arc(x,y,r,0,turn);c.clip();
    const base=earth?'#0d3667':saturn?'#615124':key==='jupiter'?'#713632':'#084661';
    c.fillStyle=gradient(c,x,y,r,[[0,'#01060e'],[.32,'#020914'],[.72,'#030d1b'],[.919,base],[1,air]]);
    c.fillRect(0,0,w,h);
    c.save();c.translate(x,y);c.rotate(.12*p-.14);
    c.globalAlpha=surface*.8;
    c.drawImage(weather(),-r,-r,2*r,2*r);
    c.restore();
    // A thin shell of illuminated Stardust rotates in front of the clouds.
    for(let i=0;i<stars.length;i++){
      const [u,v,t,f,j]=stars[i],lon=turn*u+p*.52,lat=PI*(v-.5);
      const z=cos(lon)*cos(lat);
      if(z<0)continue;
      const px=x+r*sin(lon)*cos(lat),py=y+r*sin(lat);
      if(px<0||px>w||py<0||py>h)continue;
      const size=.55+1.78*t;
      c.globalAlpha=surface*(.23+.7*f)*(1-.86*z);
      c.fillStyle=j<.73?color:'#f9ffff';
      c.fillRect(px,py,size,size);
    }
    const shade=c.createLinearGradient(0,top,0,top+min(.59*h,r*1.7));
    shade.addColorStop(0,'#00071000');shade.addColorStop(1,'#020612d0');
    c.fillStyle=shade;c.globalAlpha=surface;c.fillRect(0,0,w,h);
    c.restore();
  }
  if(saturn)saturnRing(c,x,y,r,p,ring,true);
  const glow=ease(.095,.305,p)*fade;
  const depth=min(r*.51,h*.355);
  band(c,x,y,r,depth,[[0,air+'00'],[.445,air+'18'],[.50,air+'c9'],[.57,air+'57'],[.77,air+'15'],[1,air+'00']],glow);
  band(c,x,y,r,min(r*.2,26),[[0,air+'00'],[.34,air+'5e'],[.50,'#ffffff'],[.56,air+'b5'],[1,air+'00']],glow);
  arc(c,x,y,r,0,turn,'#ebffff',glow,1.6);
  if(glow<=0)return;
  // Sun moves laterally as the camera skims the surface.
  const dx=min(r*.22,w*.2)*mix(-.35,1,ease(.15,.70,p));
  const sy=y-sqrt(r*r-dx*dx),sx=x+dx,a=atan2(dx,y-sy);
  const sun=min(.39*r,.265*h);
  c.globalAlpha=glow;
  c.globalCompositeOperation='screen';
  halo(c,sx,sy,sun*1.3,air,.58);
  halo(c,sx,sy,sun*.52,'#ffcb87',.79);
  halo(c,sx,sy,sun*.20,'#fffaeb',1);
  halo(c,sx,sy,sun*1.92,'#ffdfb8',.53,.013,a);
  halo(c,sx,sy,sun*.085,'#ffffff',1);
}

// Recover the actual bright grains of the linked sphere, including Saturn's
// outer rings, and wind those grains around the approaching event horizon.
function unbind(sprite){
  const n=156,source=document.createElement('canvas');
  source.width=source.height=n;
  const c=source.getContext('2d');
  c.drawImage(sprite,0,0,n,n);
  const image=c.getImageData(0,0,n,n).data,list=[];
  for(let i=0;i<n*n;i++){
    const energy=(image[i*4]*.21+image[i*4+1]*.66+image[i*4+2]*.13)*image[i*4+3]/65025;
    if(energy<.155)continue;
    list.push([((i%n+.5)/n-.5)*3.84,((floor(i/n)+.5)/n-.5)*3.84,energy]);
  }
  return list;
}
function spiral(s,x,y,r) {
  const {ctx:c,planet:o,core,p,cache,sprite,color,w,h}=s;
  if(p>.565)return;
  const dust=cache.tidalGrains??=unbind(sprite);
  const vertical=min(1.6,max(.53,1.6*h/w)),dx=o.x-core.x,dy=(o.y-core.y)/vertical;
  const a=atan2(dy,dx), d=hypot(dx,dy);
  const sweep=ease(0,.473,p),curl=sweep*sweep*6.7+sweep*.46;
  const bind=ease(.126,.36,p);
  const lean=(1-sweep)*vertical+sweep;
  const range=mix(d,r*1.036,sweep);
  const rx=min(range,w*.44-r*.12),ry=min(range*lean,h*.43);
  const tx=mix(o.x,x+rx*cos(a+curl),ease(0,.14,p));
  const ty=mix(o.y,y+ry*sin(a+curl),ease(0,.14,p));
  const glow=ease(.065,.24,p)*(1-ease(.32,.5,p));
  halo(c,tx,ty,o.r*2.5,color,glow*.6);
  if(bind<1)s.globe(tx,ty,o.r*(1-.92*bind),1-bind,curl*.9);
  const alive=ease(.055,.219,p)*(1-ease(.398,.565,p));
  if(!alive)return;
  c.save();
  const separation=ease(.05,.50,p);
  for(let i=0;i<dust.length;i++){
    const [sx,sy,energy]=dust[i], [f,g,k]=stars[i%stars.length];
    const u=sx*cos(a)+sy*sin(a), v=sy*cos(a)-sx*sin(a);
    const angle=a+curl+separation*(v*.66+(f-.5)*.44)+(separation**3)*(-5.9*f+u*.86);
    const rr=(u*.75+(k-.5)*.5)*o.r*(1-sweep)+sweep*(1.1+g*.26)*(r*.044);
    const xx=mix(tx+sx*o.r,x+(rx+rr)*cos(angle),ease(.105,.258,p));
    const yy=mix(ty+sy*o.r,y+(ry+rr)*sin(angle),ease(.105,.258,p));
    const b=(.44+energy*1.68)*(.65+g*.75);
    c.fillStyle=energy>.58?'#f5fff7':energy>.29?color:'#1cd394';
    c.globalAlpha=alive*(.33+energy*.65);
    c.fillRect(xx,yy,b,b);
  }
  c.restore();
}

// Fine logarithmic streamlines and spiraling motes have a common velocity
// field. Perspective brings more distant material through the outer edges.
function vortex(s,x,y,r,opacity) {
  const {ctx:c,p,color,w,h}=s;
  if(opacity<=0)return;
  const pull=ease(.15,.91,p);
  c.save();c.translate(x,y);
  const maxR=hypot(w,h)*.72;
  c.lineCap='round';c.globalCompositeOperation='screen';
  for(let i=0;i<94;i++){
    const [u,v,f,g,t]=stars[i];
    const a=u*turn-p*(1+v*.56)+pull*5;
    const b=1.024+2.7*f*f, len=.038+.38*t;
    c.lineWidth=.55+g**3*2.8;
    c.globalAlpha=opacity*(.14+v*.45)/b;
    c.strokeStyle=i%4===0?color:i%4===1?'#e1ffee':i%2?'#25de95':'#09a58c';
    c.beginPath();
    for(let j=0;j<=26;j++){
      const k=j/26,rr=r*(b+(k-.5)*len*min(b-1,1));
      const theta=a+len*(1+k*3.6)-1.68*Math.log(rr/r);
      c.lineTo(rr*cos(theta),rr*sin(theta));
    }
    c.stroke();
  }
  // Material seen almost edge-on. The farther side of the disc bends
  // over the photon sphere, the near side wraps in a tighter arc below.
  const angle=-.34+pull*.41;
  c.rotate(angle);
  const sx=min(1,ease(.16,.36,p))*(1-ease(.50,.745,p));
  if(sx>.003){
    const film=c.createLinearGradient(-r*4.8,0,r*4.8,0);
    for(const [t,alpha] of [[0,'00'],[.2,'48'],[.36,'d0'],[.58,'ff'],[.71,'ca'],[.94,'1b'],[1,'00']])
      film.addColorStop(t,color+alpha);
    for(let i=0;i<54;i++){
      const [u,v,f,g,t]=stars[252+i];
      const z=.21+u*.22;
      c.strokeStyle=film;
      c.lineWidth=(.78+v*v*4.1)*r/135;
      c.globalAlpha=sx*opacity*(.08+.29*f);
      c.beginPath();
      for(let j=-62;j<=62;j++){
        const xx=j/13,yy=z*(1-.028*xx*xx)+.013*sin(4*xx+8*u+p*9);
        const radius=.84+.46*g*g;
        const curved=yy+Math.exp(-xx*xx/(radius*radius))*(i%3?radius:-1.11*radius);
        c.lineTo(xx*r,-curved*r);
      }
      c.stroke();
    }
    for(let i=0;i<stars.length;i++){
      const [u,v,f,g,t]=stars[i],a=turn*u+p*(2+f);
      const xx=(1.3+3.4*t*t)*sin(a),z=.21+.23*v;
      const radius=.84+.46*g*g;
      const yy=z*(1-.028*xx*xx)+.021*sin(4*xx+8*u+p*9)+
        Math.exp(-xx*xx/(radius*radius))*(cos(a)>.12?radius:-1.11*radius);
      c.globalAlpha=sx*opacity*(.18+.8*f)*(1-.61*t);
      c.fillStyle=i%3?'#fbffec':'#ffebaa';
      c.fillRect(xx*r,-yy*r,.64+1.92*g,.71+1.4*g);
    }
    c.globalAlpha=sx*opacity;
    for(const j of [-1,1]){
      halo(c,j*r*1.48,-.31*r,r*1.75,color,.75,.1,.05*j);
      halo(c,j*r*1.39,-.32*r,.49*r,'#e8ffd7',.83,.21);
    }
  }
  c.rotate(-angle);
  for(let i=0;i<stars.length;i++){
    const [u,v,f,g,t]=stars[i];
    const a=u*turn+(6*r/maxR+p*4)/(v*2+1);
    const distance=r*(1.01+4.8*v**3);
    if(distance>maxR)continue;
    const b=(.48+1.91*t*t)*(1.1-.42*v);
    c.globalAlpha=opacity*(.2+.79*g)*(1-.68*v);
    c.fillStyle=f>.79?'#fffbc1':f>.47?color:'#baffda';
    c.fillRect(distance*cos(a),distance*sin(a),b,b);
  }
  c.restore();
}

export function gravity(s){
  const {ctx:c,p,w,h,home,dest,core,color}=s;
  const x=mix(core.x,w*.5,ease(.34,.788,p)),y=mix(core.y,h*.5,ease(.34,.788,p));
  const zoom=ease(.46,.965,p);
  const radius=mix(core.r,max(core.r,min(w,h)*.191),ease(.145,.472,p));
  const r=mix(radius,hypot(w,h)*.568,zoom**1.54);
  const enter=ease(.445,.571,p), light=ease(.08,.388,p),leave=1-ease(.78,.98,p);
  const open=r*enter;
  home.style.opacity=1-ease(.08,.415,p);
  home.style.transformOrigin=core.x+'px '+core.y+'px';
  home.style.transform='rotate('+(-.105*light)+'rad) scale('+(1+.11*light)+')';
  dest.style.opacity=ease(.445,.54,p);
  const scale=.48+.52*ease(.42,.76,p);
  dest.style.transformOrigin=x+'px '+y+'px';
  dest.style.transform='rotate('+(-.098*(1-ease(.41,.75,p)))+'rad) scale('+scale+')';
  dest.style.clipPath='circle('+open/scale+'px at '+x+'px '+y+'px)';
  // The central disc opens directly onto the live page.
  c.save();
  if(open>0){
    c.beginPath();c.rect(0,0,w,h);c.moveTo(x+open,y);c.arc(x,y,open,0,turn);c.clip('evenodd');
  }
  const field=light*leave;
  if(field>0){
    c.globalAlpha=field;
    c.fillStyle=gradient(c,x,y,r*4,[[0,'#000405'],[.23,'#01150f'],[.29,'#064638'],[.42,'#04291e'],[.73,'#00130f'],[1,'#000302']]);
    c.fillRect(0,0,w,h);
    c.globalAlpha=1;
    vortex(s,x,y,r,field);
    c.globalAlpha=field;
    c.fillStyle='#000302';c.beginPath();c.arc(x,y,r,0,turn);c.fill();c.globalAlpha=1;
    // Receding inner rings catch the last light on the way into the tunnel.
    const inside=ease(.34,.465,p)*(1-enter);
    if(inside>0){
      for(let j=0;j<22;j++){
        const k=(j+enter*8)/22;
        arc(c,x,y,r*min(1,k)**.6,j*.98+p*8,turn*(.32+(.5+.5*sin(j))*.5),
          j%2?color:'#97ffdc',field*inside*k*.42,max(.6,r*.009));
      }
    }
  }
  spiral(s,x,y,r);
  c.restore();
  if(field>0){
    const limit=min(r*.52,82);
    band(c,x,y,r,limit,[[0,'#0df6a300'],[.4,'#36ffdd27'],[.475,'#bfffd573'],[.5,'#f4fff5'],[.53,color+'b5'],[.68,'#00d09268'],[1,'#15ff7a00']],field);
    arc(c,x,y,r,0,turn,'#f5fff4',field,max(1,r*.017));
    arc(c,x,y,r*1.04,0,turn,color,field*.61,1.15);
    c.globalAlpha=field;c.globalCompositeOperation='screen';
    const a=3.57+ease(.27,.87,p)*3.3;
    for(let i=0;i<2;i++){
      const t=a+PI*i;
      halo(c,x+r*cos(t),y+r*sin(t),r*.56,i?color:'#ffe8ab',.92,.243,t+PI/2);
    }
  }
}
