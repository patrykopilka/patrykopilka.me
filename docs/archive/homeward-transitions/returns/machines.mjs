// A set of reversible fields. The atlas and the die are etched once per route.
// Only their projection and the lights depend on time.
const {floor,ceil,max,min,sin,cos,PI,hypot,abs,round,sqrt}=Math;
const tau=2*PI;
const clamp=x=>max(0,min(1,x));
const mix=(a,b,t)=>a+(b-a)*t;
function ease(a,b,p){ const t=clamp((p-a)/(b-a));return t*t*(3-2*t) }
function seed(a){return ()=>(a=a*16807%2147483647)/2147483647}
function glow(c,x,y,r,col,alpha){
  if(!alpha||r<=0)return;
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,col);g.addColorStop(.28,col+'89');g.addColorStop(1,col+'00');
  c.save();c.globalAlpha*=clamp(alpha);c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.restore();
}
function circle(c,x,y,r,color,stroke=0) {
  c.beginPath();c.arc(x,y,r,0,tau);
  if(stroke){c.lineWidth=stroke;c.strokeStyle=color;c.stroke()}
  else{c.fillStyle=color;c.fill()}
}
function path(c,points,ink,width){
  c.beginPath();c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
  c.strokeStyle=ink;c.lineWidth=width;c.stroke();
}
function texture(side,units,draw) {
  const sheet=document.createElement('canvas');sheet.width=sheet.height=side;
  const c=sheet.getContext('2d');
  c.translate(side/2,side/2);c.scale(side/units,side/units);draw(c);
  return sheet;
}
function projected(c,sheet,x,y,r,angle,alpha){
  if(!alpha||r<=0)return;
  c.save();c.globalAlpha=clamp(alpha);c.translate(x,y);c.rotate(angle);
  c.drawImage(sheet,-r,-r,r*2,r*2);c.restore();
}

// Firefly. Evolve the five-cell seed through its four distinct phases, including
// ages and traces of recently extinguished cells. Keep motion in CSS pixels.
const fire=['','#e4ff66','#80fa48','#16db76','#00a584','#154637'];
function cycle(){
  let a=new Uint8Array(100);for(const i of [23,34,42,43,44])a[i]=1;
  const frames=[];
  for(let k=0;k<=8;k++){
    if(k>=4){
      const glyph=[];
      for(let i=0;i<100;i++)if(a[i])glyph.push([i%10-3-.25*k,floor(i/10)-3-.25*k,a[i]]);
      frames.push(glyph);
    }
    const b=new Uint8Array(100);
    for(let j=11;j<89;j++){
      let n=0;for(const d of [-11,-10,-9,-1,1,9,10,11])if(a[j+d]%5)n++;
      const age=a[j]%5;
      b[j]=n===3||age&&n===2?min(4,age+1):age?5:0;
    }
    a=b;
  }
  return frames;
}
const gliders=cycle();
function paintGlyph(c,x,y,d,phase,fade,big=false){
  if(d<.4||fade<.002)return;
  const k=floor(phase)%4, f=ease(.4,1,phase%1);
  c.save();c.translate(x,y);c.globalAlpha=fade;
  glow(c,0,0,d*2.9,'#00bd6f',big?.37:.23);
  for(let a=0;a<=1;a++){
    const weight=a?f:1-f;if(!weight)continue;
    for(const [xx,yy,age] of gliders[k+a]){
      const px=xx*d,py=yy*d,r=d*.455;
      c.globalAlpha=fade*weight;
      c.fillStyle=fire[age];c.fillRect(px-r,py-r,r*2,r*2);
      if(!big||age===5)continue;
      glow(c,px,py,d*.98,fire[age],.39);
      c.lineWidth=max(1,d*.018);c.strokeStyle='#e1ffb1c4';c.strokeRect(px-r,py-r,r*2,r*2);
      c.fillStyle='#031d175f';
      for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
        if((i*3+j+age*4)%5===0||i*j>6)c.fillRect(px+d*(i-.3)/12.5,py+d*(j-.3)/12.5,d*.047,d*.047);
      }
    }
  }
  c.restore();
}
function swarm(w,h) {
  const rand=seed(31981),u=min(w,h),d=max(6,u*.012), nx=ceil(w/d),ny=ceil(h/d);
  const flock=[];
  for(let j=0;j<ny;j+=10)for(let i=0;i<nx;i+=10){
    const x=round(i+2+rand()*7)*d,y=round(j+2+rand()*7)*d;
    flock.push({x,y,lane:(rand()-.5)*.4,delay:.13*rand()+.08*y/h,depth:.46+rand()*.83,phase:rand()*4});
  }
  return {flock,d,nx,ny};
}
export function glider(s){
  const {w,h,ctx:c,planet:o,p,dest,home,color}=s,u=min(w,h);
  const {flock,d,nx,ny}=s.cache.fire??=swarm(w,h);
  const birth=ease(.12,.39,p), lift=ease(.49,.90,p);
  const size=u*.111*birth*(1-lift);
  const bend=.115*Math.tanh(8*(o.x/w-.5));
  const x=mix(.5*w,o.x,lift)+sin(lift*PI)*bend*u;
  const y=mix(.49*h,o.y,lift)-sin(lift*PI)*u*.18;
  home.style.opacity=ease(.53,.92,p);
  dest.style.opacity=1-ease(.09,.375,p);
  const front=ease(.01,.435,p);
  if(front<1){
    const pts=[];
    for(let i=0;i<=nx;i+=2){
      const row=round(ny*(front+.09*sin(PI*front)*(sin(i*.7)+cos(i*.214))));
      const py=row*d;
      pts.push(i*d+'px '+py+'px',(i+2)*d+'px '+py+'px');
      c.globalAlpha=sin(PI*front);
      for(let k=-4;k<5;k++){
        const col=(i*5+k*k+row*3)%9;
        if(col>4)continue;
        c.fillStyle=fire[col+1];c.fillRect(i*d+(k%2)*d,py+k*d,.875*d,.875*d);
      }
    }
    pts.push('100% 100%','0% 100%');
    // The living boundary walks down the page on a grid.
    dest.style.clipPath='polygon('+pts.join(',')+')';
  }
  c.globalAlpha=1;
  const field=ease(.01,.32,p)*(1-ease(.54,.81,p));
  if(field){
    c.fillStyle='#184a35';c.globalAlpha=field*.66;
    for(let j=0;j<ny;j+=2)for(let i=0;i<nx;i+=2)c.fillRect(i*d,j*d,1.25,1.25);
    c.globalAlpha=1;
    glow(c,x,y,.6*u,'#005339',field*.45);
  }
  const t=p*20;
  for(const f of flock){
    const q=ease(.225+f.delay,.635+f.delay,p),a=ease(.005+f.delay,.18+f.delay,p)*(1-ease(.62,1,q));
    const bx=mix(f.x,x,q)+sin(q*PI)*f.lane*w;
    const by=mix(f.y,y,q)-sin(q*PI)*(.06+f.lane)*h;
    const proximity=ease(.13,.32,hypot(bx-x,by-y)/u);
    paintGlyph(c,bx,by,d*f.depth*(1+.4*q),f.phase+t,a*(1-birth*(1-proximity)));
  }
  paintGlyph(c,x,y,size,t,.99*(1-ease(.72,.868,p)),true);
  if(p>.46){
    for(let i=0;i<60;i++){
      const q=(i%10)*.011,a=ease(.485+q,.84+q,p),lag=ease(.56+q,.96+q,p);
      const bx=mix(.5*w,o.x,a)+sin(a*PI)*u*(bend+.104*cos(i*4));
      const by=mix(.49*h,o.y,a)-sin(a*PI)*u*(.18+.1*sin(i*4));
      const b=d*(.37+.67*(i%7)/7);
      c.fillStyle=fire[1+i%4];c.globalAlpha=sin(lag*PI);c.fillRect(bx,by,b,b);
    }
    c.globalAlpha=1;
  }
  const grow=ease(.69,.88,p);
  glow(c,x,y,o.r*2.7,color,sin(ease(.71,.994,p)*PI)*.8);
  s.globe(x,y,o.r*(1+.39*sin(PI*ease(.72,1,p))),grow);
}

// Relay. Etch the copper layers in die space, including staggered fan-outs,
// through-holes, contact lands, a beveled chip carrier and gold bond wires.
function circuit(){
  const rand=seed(731);
  const tracks=[];
  for(let side=0;side<4;side++)for(let i=-16;i<=16;i++){
    const x=i*6.8,k=abs(i),a=134+(16-k)*7+12*floor(rand()*3);
    const offset=Math.sign(i||1)*(k*13+18*floor(k/5));
    const b=a+abs(offset),end=b+24+rand()*380;
    const pts=[[x,118],[x,a],[x+offset,b],[x+offset,end]];
    if(rand()<.6)pts.push([x+offset*1.35,end+abs(offset)*.35]);
    const angle=side*PI/2;
    const vertices=pts.map(([x,y])=>[x*cos(angle)-y*sin(angle),y*cos(angle)+x*sin(angle)]);
    const lengths=[0];
    for(let j=1;j<vertices.length;j++){
      const [x,y]=pts[j], [u,v]=pts[j-1];
      lengths.push(lengths[j-1]+hypot(x-u,y-v));
    }
    tracks.push({vertices,lengths,total:lengths.at(-1),lit:rand(),delay:rand()*.48});
  }
  const board=texture(1840,1600,c=>{
    for(const {vertices:v,lit} of tracks){
      path(c,v,lit>.67?'#ce8c3f':'#198782',lit>.85?2.15:1.45);
      const [x,y]=v.at(-1);
      circle(c,x,y,4.3,lit>.67?'#ebb65f':'#55bcab');
      circle(c,x,y,2.35,'#021416');
      if(lit<.28){
        const [a,b]=v[2];
        circle(c,a,b,2.65,'#99d6bc');
      }
    }
  });
  const chip=texture(650,294,c=>{
    const line=(r,col,n)=>{c.strokeStyle=col;c.lineWidth=n;c.strokeRect(-r,-r,r*2,r*2)};
    c.fillStyle='#041617';c.fillRect(-114,-114,228,228);
    for(const [r,col,n] of [[113,'#042226',8],[117,'#699f89',1.5],[111,'#ffce84',1],[99,'#245657',18],[98,'#143732',16],[89,'#c9834e',2],[85,'#8eccb4',1],[79,'#073130',10],[73,'#456e5b',1]])line(r,col,n);
    for(let j=0;j<4;j++){
      c.rotate(PI/2);
      circle(c,-98,-98,7,'#a8703b');circle(c,-98,-98,5,'#243134');circle(c,-98,-98,3,'#ffc47b');
      for(let i=-16;i<=16;i++){
        const pos=i*6.8;
        c.fillStyle='#94723e';c.fillRect(pos-1.85,113,3.7,14);
        c.fillStyle='#ffdb89';c.fillRect(pos-1,113,1.8,12);
        c.fillStyle='#f9b771';c.fillRect(pos*.74-1.4,92,2.8,7);
        path(c,[[pos*.74,98],[pos*.75,102],[pos,112]],'#dcaa5d',.8);
        path(c,[[pos*.55,73],[pos*.61,81],[pos*.74,90]],'#8dc4ab',.5);
        c.fillStyle=i%3?'#9fb69b':'#ffdaa2';c.fillRect(pos*.52-1,66,2,4);
      }
      for(let k=0;k<12;k++){
        const l=100-(k%2)*2;
        c.fillStyle=k%3?'#477866':'#739586';c.fillRect(l,7*k-42,5,2);
      }
    }
    for(let k=0;k<1700;k++){
      c.fillStyle=k%2?'#7cfce11c':'#c3fff41a';c.fillRect(-69+rand()*138,-69+rand()*138,1.25,1.25);
    }
    for(const r of [29,36,53,59])circle(c,0,0,r,'#458066',.8);
  });
  return {tracks,chip,board};
}
function pulse(c,{vertices:v,lengths:L},start,finish,ink,width){
  if(finish<=start)return;
  c.beginPath();let first=true;
  for(let j=1;j<L.length;j++){
    if(finish<L[j-1]||start>L[j])continue;
    const a=clamp((start-L[j-1])/(L[j]-L[j-1]||1)),b=clamp((finish-L[j-1])/(L[j]-L[j-1]||1));
    const [x,y]=v[j-1],[u,w]=v[j];
    if(first){c.moveTo(mix(x,u,a),mix(y,w,a));first=false}
    c.lineTo(mix(x,u,b),mix(y,w,b));
  }
  c.strokeStyle=ink;c.lineWidth=width;c.stroke();
}
export function relay(s){
  const {ctx:c,planet:o,w,h,p,dest,home,color}=s;
  const {tracks,chip,board}=s.cache.circuit??=circuit();
  const travel=ease(.48,.912,p),ink=ease(.008,.29,p)*(1-ease(.55,.885,p));
  const x=mix(w*.5,o.x,travel), y=mix(h*.5,o.y,travel);
  const r=mix(min(w,h)*.228,o.r,travel);
  const scale=r/117,angle=.055*ease(.2,.47,p)+.585*travel-.053;
  dest.style.opacity=1-ease(.083,.415,p);
  dest.style.transform='perspective('+w+'px) rotateX('+ease(0,.3,p)*7+'deg) scale('+(1-.15*ease(.04,.405,p))+')';
  home.style.opacity=ease(.565,.895,p);
  if(ink){
    glow(c,x,y,r*3.6,'#00595b',ink*.86);
    projected(c,board,x,y,scale*800,angle,ink);
    c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);
    for(const track of tracks){
      const t=((p*2.3+.97-track.delay)%1),arrival=track.total*(1-t);
      c.globalAlpha=ink*sin(t*PI);
      const tint=track.lit>.67?'#ffc25b':'#5dffde';
      pulse(c,track,arrival,arrival+122,tint,2.2);
      pulse(c,track,arrival,arrival+24,'#ffffd7',3.2);
    }
    c.restore();
    const chipAlpha=ease(.11,.34,p)*(1-ease(.59,.84,p));
    projected(c,chip,x,y,147*scale,angle,chipAlpha);
    glow(c,x,y,r*.91,color,chipAlpha*.33);
  }
  const blend=ease(.17,.48,p),radius=mix(r*.41,o.r,travel);
  s.globe(x,y,radius,blend,-.6*(1-travel));
  glow(c,x,y,radius*2.7,color,sin(PI*ease(.57,.945,p))*.43);
}

// Sidereal. A northern sky plate with an offset ecliptic, stereographic
// declination rings, and a counter-rotating brass horizon scale.
function compass(c,x,y,r,turn=0){
  c.save();c.translate(x,y);c.rotate(turn);
  for(let i=0;i<8;i++){
    const length=i%2?r*.54:r;
    c.rotate(PI/4);
    for(const side of [1,-1]){
      c.fillStyle=side===1?'#ffeba9':'#a27e44';
      c.beginPath();c.moveTo(0,0);c.lineTo(side*r*.114,r*.123);
      c.lineTo(0,length);c.fill();
    }
  }
  circle(c,0,0,r*.112,'#fff5d0');
  c.restore();
}
function skyPlate(){
  const rand=seed(4883);
  const stars=[];
  const sky=texture(1512,1100,c=>{
    c.save();c.beginPath();c.arc(0,0,479,0,tau);c.clip();
    const g=c.createRadialGradient(-92,-28,0,0,0,500);
    g.addColorStop(0,'#163457');g.addColorStop(.61,'#0a2340');g.addColorStop(1,'#041226');
    c.fillStyle=g;c.fillRect(-500,-500,1000,1000);
    for(let i=0;i<110;i++){
      const x=rand()*1000-500,y=x*.52-77+60*sin(x/150)+(rand()-.5)*135;
      glow(c,x,y,rand()*118+25,i%3?'#407eae':'#9e817b',.105);
    }
    for(let i=0;i<20500;i++){
      const x=rand()*1000-500;
      const y=i%2?rand()*1000-500:x*.52-97+60*sin(x/150)+(rand()+rand()+rand()-1.5)*91;
      const v=rand(),d=.42+v*v*v*1.04;
      c.fillStyle=i%3?'#bfdef8':'#ffe3ab';
      c.globalAlpha=.11+rand()*.61;
      c.fillRect(x,y,d,d);
    }
    c.globalAlpha=1;
    for(let r=40;r<500;r+=41)circle(c,0,0,r,'#d4cda94f',r%2?.73:1.1);
    for(let j=0;j<72;j++){
      const a=tau*j/72;
      path(c,[[cos(a)*62,sin(a)*62],[cos(a)*481,sin(a)*481]],'#dcc89455',j%3?.55:1.2);
    }
    for(const r of [352,358,362])circle(c,56,-87,r,'#e7bb6a',r===358?1.28:.57);
    // Asterisms placed in sectors about the pole.
    const groups=[
      [[-344,-161],[-278,-183],[-238,-139],[-191,-147],[-147,-194],[-57,-169],[-92,-94],[-191,-147]],
      [[-132,-326],[-72,-350],[-50,-302],[14,-340],[39,-284],[105,-289]],
      [[191,-315],[204,-230],[152,-176],[207,-114],[265,-126],[320,-83],[277,-171],[204,-230]],
      [[323,32],[221,78],[156,144],[239,183],[331,113],[369,186]],
      [[-39,165],[8,208],[103,256],[152,193],[160,271],[103,256],[88,370],[8,208]],
      [[-303,146],[-237,178],[-201,127],[-172,108],[-118,72],[-127,185],[-181,234],[-189,331]],
      [[-405,-42],[-332,21],[-308,-59],[-263,40],[-202,33]],
    ];
    for(const group of groups){
      path(c,group,'#f5cb86',1.86);
      for(const [x,y] of group){
        const r=2.5+rand()**2*4;
        stars.push([x,y,r]);
        glow(c,x,y,5*r,'#ffd284',.53);
        circle(c,x,y,r+2.7,'#071322');
        circle(c,x,y,r,'#ffe9b5');
        if(r>4.2)compass(c,x,y,3.2*r);
      }
    }
    for(let i=0;i<100;i++){
      const x=(rand()-.5)*920,y=(rand()-.5)*920;
      if(hypot(x,y)>438||hypot(x,y)<85)continue;
      const r=3+rand()**3*9;
      glow(c,x,y,r*2,'#9fe5ff',.3);
      compass(c,x,y,r);
    }
    c.restore();
    for(const [r,d] of [[75,.9],[131,1.25],[410,1.3],[418,.65],[472,1.6],[477,4]]){
      circle(c,0,0,r,'#cfae72',d);
    }
    for(let i=0;i<360;i++){
      c.rotate(tau/360);
      const k=i%10?i%5?0:1:2;
      c.fillStyle=k?'#fff1b4':'#c89e5b';
      c.fillRect(-.73,442-k*8,1.46,11+k*8);
      if(i%15===0){
        compass(c,0,465,6);
        circle(c,0,427,3,'#ffedb8');
      }
    }
    circle(c,0,0,454,'#efd69a',1.2);
  });
  const dial=texture(1512,1100,c=>{
    for(const [r,d] of [[480,1.5],[486,2],[502,.95],[505,2.2]])circle(c,0,0,r,'#e8c67e',d);
    for(let i=0;i<120;i++){
      c.rotate(tau/120);
      if(i%15===0){
        circle(c,0,476,19,'#051425');
        circle(c,0,476,18,'#dfb15c',1.3);
        compass(c,0,476,i%30?31:49);
      }else if(i%5===0){
        c.save();c.translate(0,494);c.rotate(PI/4);
        c.fillStyle='#f3d293';c.fillRect(-4,-4,8,8);c.restore();
      }else circle(c,0,494,1.5,'#e7c992');
    }
  });
  const deep=texture(1200,1200,c=>{
    c.fillStyle='#030b18';c.fillRect(-600,-600,1200,1200);
    glow(c,-240,0,670,'#11396c',.47);glow(c,350,170,500,'#3c2851',.34);
    for(let i=0;i<3800;i++){
      const a=rand()*1200-600,b=rand()*1200-600;
      c.fillStyle=i%4?'#b7d5ec':'#f5d99f';c.globalAlpha=rand()*.6;
      c.fillRect(a,b,1.3,1.3);
      if(i%65===0)compass(c,a,b,3+rand()*5);
    }
    c.globalAlpha=.33;
    for(let i=0;i<7;i++)circle(c,-92,154,242+i*58,'#8c9977',.58);
  });
  return {sky,dial,deep,stars};
}
export function sidereal(s){
  const {ctx:c,planet:o,w,h,p,dest,home,color}=s;
  const {sky,dial,deep,stars}=s.cache.atlas??=skyPlate();
  const u=min(w,h), reveal=ease(.005,.43,p),travel=ease(.47,.942,p);
  const r=mix(u*(.50+.75*(1-reveal)),1.15*o.r,travel);
  const x=mix(w*.5,o.x,travel),y=mix(h*.5,o.y,travel);
  const turn=.84*ease(.06,.89,p)+.72*p-.72;
  const visible=ease(.015,.29,p)*(1-ease(.62,.895,p));
  dest.style.opacity=1-ease(.02,.33,p);
  dest.style.transform='scale('+(1-reveal*.36)+') rotate('+(-reveal*15)+'deg)';
  dest.style.borderRadius=ease(.006,.24,p)*75+'%';
  home.style.opacity=ease(.56,.915,p);
  const d=hypot(w,h);
  projected(c,deep,w/2,h/2,d*.53,-turn*.14,ease(.1,.315,p)*(1-ease(.53,.84,p)));
  if(visible){
    projected(c,sky,x,y,r,turn,visible);
    projected(c,dial,x,y,r,-turn*.79,visible);
    c.save();c.globalAlpha=visible;c.translate(x,y);c.rotate(turn);c.scale(r/550,r/550);
    stars.forEach(([a,b,v],i)=>{
      const blink=max(0,sin(18*p+i*1.3))**5;
      if(blink<.02)return;
      glow(c,a,b,30,'#ffe48b',blink*.7);
      compass(c,a,b,4*v*blink,-turn);
    });
    c.restore();
    const beam=turn*3;
    c.save();c.translate(x,y);c.rotate(beam);c.globalAlpha=visible;
    path(c,[[0,-r*.8],[0,r*.8]],'#eec87d90',1.3);
    compass(c,0,-r*.8,r*.055);compass(c,0,r*.8,r*.027);c.restore();
  }
  const size=mix(r*.188,o.r,travel),a=ease(.12,.4,p);
  if(a){
    glow(c,x,y,size*2.3,'#ffbb68',.58*visible);
    c.save();c.globalAlpha=visible;
    circle(c,x,y,size*1.18,'#051620');
    circle(c,x,y,size*1.21,'#f6d79f',1.7);
    circle(c,x,y,size*1.32,'#ddaf68',.9);
    c.restore();
    s.globe(x,y,size,a,-turn*(1-travel));
    glow(c,x,y,size*1.6,color,.3*sin(PI*travel));
  }
}
