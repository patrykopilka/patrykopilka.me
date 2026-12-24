// Each passage is a pure function of scroll distance and the current scene geometry.
const {PI,sin,cos,min,max,pow,hypot,abs,exp,sqrt,atan2}=Math, TAU=2*PI;
const mix=(a,b,t)=>a+(b-a)*t;
const fract=x=>x-Math.floor(x);
const clamp=x=>max(0,min(x,1));
const smooth=(a,b,p)=>{const x=clamp((p-a)/(b-a));return x*x*(3-2*x)};
const f=x=>fract(sin(x*132.24+3.82)*14352.385);
const stars=Array.from({length:1050},(_,i)=>[f(i),f(i+1100),f(i+2200),f(i+3300)]);
const tint=['#5de6ed','#dbfc79','#60f9a7','#b7ffbf'];
function arc(c,x,y,r,stroke,width=1,from=0,to=TAU) {
  if(r<=0)return;
  c.beginPath();c.arc(x,y,r,from,to);
  c.lineWidth=width;c.strokeStyle=stroke;c.stroke();
}
function shine(c,x,y,rx,ry,color,strength=1,angle=0){
  if(rx<=0||ry<=0||strength<=0)return;
  c.save();c.translate(x,y);c.rotate(angle);c.scale(rx,ry);c.globalAlpha*=clamp(strength);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color);g.addColorStop(.18,color+'98');g.addColorStop(.5,color+'38');g.addColorStop(1,color+'00');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function edge(c,x,y,r,d,ink,alpha){
  if(r<1||alpha<=0)return;
  c.save();c.globalAlpha=alpha;
  const a=max(0,r-d),b=r+d,u=(r-a)/(b-a);
  const g=c.createRadialGradient(x,y,a,x,y,b);
  for(const [q,s] of [[0,'00'],[u*.62,'12'],[u*.92,'7a'],[u,'ff'],[u+(1-u)*.13,'92'],[u+(1-u)*.41,'26'],[1,'00']])g.addColorStop(q,ink+s);
  c.fillStyle=g;c.fillRect(x-b,y-b,2*b,2*b);c.restore();
}

// Travel through the small triangular opening between all three glass lobes.
export function portal(s){
  const {p,w,h,knot:k,core:o,ctx:c}=s;
  const focus=smooth(0,.48,p),open=smooth(.10,.92,p),glint=smooth(.065,.23,p)*(1-smooth(.77,.94,p));
  const dx=k.size*.045,dy=k.size*.011;
  const x=mix(k.x+dx,o.x,focus),y=mix(k.y+dy,o.y,focus);
  const z=1+3.25*smooth(.025,.73,p)**2;
  const turn=-.44*focus;
  const tx=x-k.x-z*(dx*cos(turn)-dy*sin(turn)),ty=y-k.y-z*(dx*sin(turn)+dy*cos(turn));
  s.art.style.transform='translate('+tx+'px,'+ty+'px) rotate('+turn+'rad) scale('+z+')';
  s.waves.style.opacity=1-.9*smooth(.1,.65,p);
  s.title.style.transform='scale('+(1+.65*focus)+')';
  const corner=hypot(max(x,w-x),max(y,h-y));
  const r=mix(k.size*.041,corner*1.12,open**1.36);
  s.sky.style.opacity=smooth(.06,.19,p);
  s.sky.style.clipPath='circle('+r+'px at '+x+'px '+y+'px)';
  const depth=.42+.58*smooth(.25,.88,p);
  s.stage.style.transform='scale('+depth+')';
  s.life.style.opacity=.78*smooth(.51,.91,p);
  if(!glint)return;
  const thickness=min(86,8+r*.13);
  edge(c,x,y,r,thickness,'#16ffb5',glint*.85);
  c.globalAlpha=glint;
  arc(c,x,y,r,'#edfff5',1.8);
  for(let j=0;j<12;j++){
    const a=j*2.401 +p*(j%2?3:-3);
    const lane=1+(.5-f(j))*min(.18,46/r);
    const rr=r*lane;
    arc(c,x,y,rr,j%3?'#afffec8c':'#5cffa885',j%4?.6:1.25,a,a+.27+f(j+47)*1.41);
  }
  for(let j=0;j<530;j++){
    const [a,b,d,t]=stars[j],ang=TAU*a+1.7*p;
    const rr=r+(b-.5)*thickness*1.65*(.25+t);
    const cs=cos(ang),sn=sin(ang),l=(1+2*d)*(.55+sin(p*PI));
    c.globalAlpha=glint*(.25+.75*d)*(1-abs(b-.5));
    c.fillStyle=j%4?'#b4ffde':'#7eff7c';
    c.fillRect(x+rr*cs,y+rr*sn,l*.63,l*.63);
  }
  c.globalAlpha=glint;
  const a=p*5-PI,xx=x+r*cos(a),yy=y+r*sin(a);
  shine(c,xx,yy,thickness*2,thickness*.34,'#e3fff6',1,a+PI/2);
  shine(c,xx,yy,thickness*.75,thickness*.75,'#55ffde',.75);
}

// Bring the four actual links along separate arcs, like a mechanical orrery
// opening around the glass. Each curve meets its planet's current orbit.
export function orbits(s){
  const {ctx:c,p,knot:k,core:o,w,h,planets}=s;
  const start=smooth(.02,.7,p),spin=smooth(.09,.86,p);
  const x=mix(k.x,o.x,start),y=mix(k.y,o.y,start);
  s.sky.style.opacity=smooth(.015,.18,p);
  s.sky.style.background='transparent';
  s.hero.style.opacity=1-smooth(.54,.95,p);
  s.hero.style.backgroundColor='#010805';
  const bg=smooth(.52,.95,p);
  s.sky.style.backgroundColor=s.light?'rgba(255,255,255,'+bg+')':'rgba(0,0,0,'+bg+')';
  s.waves.style.opacity=1-smooth(.24,.78,p);
  s.art.style.transform='translate('+(x-k.x)+'px,'+(y-k.y)+'px) rotate('+(1.68*spin)+'rad) scale('+(1-.925*start)+')';
  s.art.style.opacity=1-smooth(.43,.66,p);
  s.hole.style.transform='translate(-50%,-50%) scale('+(.12+.88*smooth(.4,.79,p))+')';
  s.hole.style.opacity=smooth(.43,.64,p);
  s.life.style.opacity=.78*smooth(.59,.97,p);
  s.paths.style.opacity=smooth(.53,.92,p);
  const dust=smooth(.05,.3,p)*(1-smooth(.65,.91,p));
  const radius=min(k.size*.54,min(w,h)*.385);
  c.fillStyle=s.light&&p>.7?'#09684b':'#c3ffe2';
  stars.forEach(([u,v,a,b],i)=>{
    if(i%3)return;
    c.globalAlpha=dust*a*.84;
    const angle=TAU*u+spin*.31,rr=(.6+1.9*v)*radius;
    c.fillRect(x+rr*cos(angle),y+rr*sin(angle),b*1.9,b*1.9);
  });
  c.save();c.translate(x,y);
  c.rotate(-spin*1.1);
  for(let j=0;j<3;j++){
    c.globalAlpha=dust*(j===1?.58:.22);
    const d=radius*(.86+.067*j);
    arc(c,0,0,d,'#89ffbf',.65);
    if(j!==1)continue;
    c.lineWidth=1;
    for(let n=0;n<144;n++){
      const a=n*TAU/144,r2=d+(n%12===0?11:n%3===0?6:2);
      c.beginPath();c.moveTo(cos(a)*d,sin(a)*d);c.lineTo(cos(a)*r2,sin(a)*r2);c.stroke();
    }
  }
  c.restore();
  const rx=min(s.stage.clientWidth*.42,max(s.stage.clientWidth*.36,150)),ry=s.stage.clientHeight*.35;
  planets.forEach(({x:px,y:py,r},i)=>{
    const angle=atan2((py-o.y)/ry,(px-o.x)/rx);
    const progress=smooth(.08+i*.025,.83+i*.029,p);
    const path=u=>{
      const dx=cos(angle)*rx,dy=sin(angle)*ry,a=angle-(1-u)*(2.55+.16*i);
      const spread=radius*(.115+.885*smooth(.01,.51,u));
      const blend=smooth(.45,.97,u);
      return [mix(x+spread*cos(a),o.x+rx*cos(a)+px-o.x-dx,blend),mix(y+spread*sin(a),o.y+ry*sin(a)+py-o.y-dy,blend)];
    };
    const [cx,cy]=path(progress);
    const orbitScale=.05+.95*smooth(.01,.68,progress);
    s.links[i].style.transform='translate(-50%,-50%) translate('+(cx-px)+'px,'+(cy-py)+'px) scale('+orbitScale+')';
    s.links[i].style.opacity=smooth(.035,.24,progress);
    c.globalAlpha=dust;
    const shade=tint[i];
    const length=.22*smooth(.07,.48,progress);
    for(let j=0;j<46;j++){
      const u=j/46, a=path(progress-u*length),b=path(progress-(u+1/46)*length);
      c.globalAlpha=(1-u)*dust;c.strokeStyle=shade;c.lineWidth=1.6-.7*u;
      c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();
    }
    c.globalAlpha=dust*smooth(.08,.36,progress);
    arc(c,cx,cy,r*orbitScale+6,shade,.9);
    arc(c,cx,cy,r*orbitScale+10,shade,.6,i+p*4,i+p*4+1.7);
    shine(c,cx,cy,r*1.8,r*1.8,shade,.13);
  });
}

// A dark limb crosses the sculpture. The brightest point skims its edge as
// it approaches totality, leaving the live event horizon directly underneath.
export function eclipse(s){
  const {ctx:c,p,w,h,knot:k,core:o}=s;
  const a=smooth(.015,.53,p),b=smooth(.5,.935,p),phase=smooth(.02,.44,p);
  const maxRadius=min(h*.373,w*.393);
  const r=mix(maxRadius*(.66+.34*phase),o.r,b);
  const x=mix(-maxRadius*.75,o.x,a);
  const y=mix(o.y+h*.19,o.y,a);
  s.art.style.transform='translate('+(o.x-k.x)*a+'px,'+(o.y-k.y)*a+'px) rotate('+(-.23*a)+'rad) scale('+(1-.48*a)+')';
  s.waves.style.opacity=1-.95*phase;
  s.sky.style.opacity=smooth(.44,.68,p);
  s.life.style.opacity=.78*smooth(.62,.99,p);
  s.paths.style.opacity=smooth(.57,.9,p);
  s.title.style.transform='translateY('+(-a*.12*h)+'px)';
  const alpha=smooth(.004,.14,p)*(1-smooth(.84,.963,p));
  if(alpha<=0)return;
  const flare=exp(-((p-.5)**2)/.0041);
  c.save();c.translate(x,y);
  c.globalAlpha=alpha;
  c.save();c.globalCompositeOperation='screen';
  // Wavy polar streamers of the corona.
  const reach=r*(.32+.43*flare);
  for(let i=0;i<920;i++){
    const [u,v,d,j]=stars[i],angle=TAU*u;
    const jet=.55+.24*sin(17*angle+a*2)+.09*cos(8*angle-a)+.22*cos(5*angle+p)+.05*sin(72*angle);
    const len=reach*jet*(.35+v*.72);
    c.globalAlpha=alpha*(.08+.4*d)*(.3+flare*.72);
    c.strokeStyle=i%5?'#64fcb4':'#fffdc6';c.lineWidth=.28+.96*j;
    c.beginPath();c.moveTo(r*cos(angle),r*sin(angle));
    c.quadraticCurveTo((r+len*.68)*cos(angle+.055),(r+len*.68)*sin(angle+.055),(r+len)*cos(angle+.05),(r+len)*sin(angle+.05));c.stroke();
  }
  c.restore();
  edge(c,0,0,r,r*(.46+flare*.53),'#54ffa3',alpha*.83);
  c.globalAlpha=alpha;
  c.fillStyle='#000201';c.beginPath();c.arc(0,0,r,0,TAU);c.fill();
  arc(c,0,0,r,'#dbfff3',1.4+flare*2);
  const ang=-.53-.8*a+.8*b;
  const xx=r*cos(ang),yy=r*sin(ang);
  for(let i=0;i<8;i++)arc(c,0,0,r+.45*i,'#d4ffdd77',1.25,ang-.8/(i+1),ang+1.18/(i+1));
  shine(c,xx,yy,w*(.14+flare*.43),r*.03,'#c1ffad',.58+.4*flare);
  shine(c,xx,yy,r*.3,r*.3,'#a3ff79',.52+.4*flare);
  shine(c,xx,yy,r*.088,r*.085,'#ffffea');
  shine(c,xx,yy,r*.015,r*.24,'#ffffee',.5);
  c.restore();
}

let vapor,haze,curtainImage;
const spectra=[];
function spectrum(layer){
  if(spectra[layer])return spectra[layer];
  const strip=document.createElement('canvas');
  strip.width=1;strip.height=256;
  const ctx=strip.getContext('2d');
  const grad=ctx.createLinearGradient(0,0,0,256);
  grad.addColorStop(0,'#2acaff00');grad.addColorStop(.44,'#2987d929');
  grad.addColorStop(.71,'#0ade8790');grad.addColorStop(.92,'#41ff96e6');
  grad.addColorStop(.98,layer===1?'#baff82d8':'#8cffecba');grad.addColorStop(1,'#11b36800');
  ctx.fillStyle=grad;ctx.fillRect(0,0,1,256);
  return spectra[layer]=ctx.getImageData(0,0,1,256).data;
}
function curtain(pixels,w,h,p,layer){
  const offset=.6*layer+p*1.6;
  const colors=spectrum(layer);
  const y0=h*(.44+.23*layer-.54*(p-.48));
  for(let i=-60;i<w+68;i++){
    const t=i/w;
    const a=TAU*t;
    const z=sin(a*1.2-offset)+.57*sin(a*2+p+layer*2.5)+.12*sin(a*4+offset*1.3);
    const twist=1.6*sin(8*a+offset*3)+2*sin(a*5+offset*2);
    const f=sin(13*a+twist+offset*3)*.09+sin(31*a+2*twist)*.03;
    const y=y0+h*(.105*z+.12*f);
    const len=h*(.235+.048*sin(1.45*a+offset)+.062*z+.059*cos(a*2.7-offset)+f*.29);
    const opacity=.18+.2*(1+sin(a*2.5+offset))+.14*cos(a*7+twist)+.22*f;
    const drift=.07*w*(.5-t)+.028*w*sin(a*2+offset);
    const intensity=clamp(opacity*(.65+.38*fract(i*.618+.51)))/255;
    for(let j=max(0,Math.ceil(y-len));j<min(h,y);j++){
      const a=1-(y-j)/len;
      const band=Math.floor(a*256)*4;
      const xx=i+drift*a,q=Math.floor(xx);
      if(q<0||q>=w-2)continue;
      const dest=4*(j*w+q);
      const light=colors[band+3]*intensity;
      const red=colors[band]*light, green=colors[band+1]*light, blue=colors[band+2]*light;
      const outer=1-(xx-q)*.82,inner=1.35-outer;
      pixels[dest]+=red*outer;pixels[dest+1]+=green*outer;pixels[dest+2]+=blue*outer;pixels[dest+3]=255;
      pixels[dest+4]+=red;pixels[dest+5]+=green;pixels[dest+6]+=blue;pixels[dest+7]=255;
      pixels[dest+8]+=red*inner;pixels[dest+9]+=green*inner;pixels[dest+10]+=blue*inner;pixels[dest+11]=255;
    }
  }
}
export function aurora(s){
  const {p,w,h,ctx:c}=s;
  const lift=smooth(.015,.72,p),rise=smooth(.27,.99,p);
  const brightness=smooth(.03,.43,p)*(1-smooth(.65,.95,p));
  s.title.style.opacity=1-smooth(.09,.44,p);
  s.title.style.transform='translateY('+(-lift*h*.66)+'px)';
  s.art.style.transform='translateY('+(-lift*h*.89)+'px) scale('+(1-.31*lift)+')';
  s.art.style.opacity=1-smooth(.16,.55,p);
  s.waves.style.transform='translateY('+(-lift*28)+'%)';
  s.waves.style.opacity=1-smooth(.15,.51,p);
  s.sky.style.opacity=smooth(s.light?.59:.23,.87,p);
  s.stage.style.transform='translateY('+(1-rise)*h*.96+'px)';
  s.life.style.transform='translateY('+(1-rise)*h*.6+'px)';
  c.globalAlpha=brightness;
  shine(c,w*.58,h*(.63-.38*p),w*.86,h*.68,'#003449',.92);
  shine(c,w*.36,h*(.73-.38*p),w*.47,h*.41,'#105536',.53);
  for(let i=0;i<stars.length;i++){
    let [u,v,d,j]=stars[i],x=u*w,y=fract(v-.46*p*(1+j))*h;
    const radius=.33+d**6*1.68;
    c.fillStyle=j<.3?'#a7ddff':'#f4ffe3';c.globalAlpha=brightness*(.25+.65*j);
    c.fillRect(x,y,radius,radius);
    if(j>.87&&d>.75){
      shine(c,x,y,radius*5,radius*5,'#afffe7',.48);
      shine(c,x,y,radius*.68,radius*4,'#eafffa',.7);
    }
  }
  vapor??=document.createElement('canvas');
  const vw=Math.floor(Math.min(850,w,800*w/h)),vh=Math.round(h*vw/w);
  if(vapor.width!==vw||vapor.height!==vh){vapor.width=vw;vapor.height=vh}
  const vx=vapor.getContext('2d',{willReadFrequently:true});
  if(curtainImage?.width!==vw||curtainImage?.height!==vh)curtainImage=vx.createImageData(vw,vh);
  curtainImage.data.fill(0);
  curtain(curtainImage.data,vw,vh,p,0);curtain(curtainImage.data,vw,vh,p,1);
  vx.putImageData(curtainImage,0,0);
  c.globalCompositeOperation='screen';
  c.globalAlpha=brightness*.85;
  haze??=document.createElement('canvas');
  const sw=Math.ceil(w/19),sh=Math.ceil(h/19);
  if(haze.width!==sw||haze.height!==sh){haze.width=sw;haze.height=sh}
  const glow=haze.getContext('2d');
  glow.clearRect(0,0,sw,sh);
  glow.drawImage(vapor,0,0,sw,sh);
  c.drawImage(haze,0,0,w,h);
  c.globalAlpha=brightness*.91;c.drawImage(vapor,0,0,w,h);
}
