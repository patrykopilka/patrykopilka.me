import { headingInk } from "./signature-ink.mjs";

const { PI, sin, cos, min, max, floor, round, sqrt } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = x => max(0, min(1, x));
function ease(a, b, p) {
  const t = clamp((p - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function glow(c, x, y, rx, ry, color, strength) {
  if (strength <= 0 || !rx || !ry) return;
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(.12, color + "bb");
  g.addColorStop(.43, color + "43");
  g.addColorStop(1, color + "00");
  c.globalAlpha = strength;
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

// Pick bright pixels from the globe, including Saturn's rings. Each particle
// takes a curved path to one of the actual strokes of the incoming title.
function particles(globe, planet, { ink, center, wide }, unit) {
  const sample = document.createElement("canvas");
  const n = sample.width = sample.height = globe.width;
  const c = sample.getContext("2d");
  c.drawImage(globe, 0, 0);
  const data = c.getImageData(0, 0, n, n).data;
  const sphere = [];
  for (let i = 0; i < data.length; i += 8) {
    if (data[i + 3] > 120 && data[i + 1] > 42) sphere.push(i / 4);
  }
  let seed = 413;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = min(5400, 1600 + ink.length * .043);
  return Array.from({ length: max(1850, count) }, (_, i) => {
    const [x, y] = ink[floor(random() * ink.length)];
    const pixel = sphere[floor(random() * sphere.length)] ?? floor(n * n / 2 + n / 2);
    const delay = .017 + random() * .21 + .094 * (.5 + (x - center.x) / max(1, wide));
    const flight = .31 + random() * .17;
    const lane = (i % 4 - 1.5) / 1.5, turn = random() * PI * 2, energy = random();
    return {
      x: x - center.x, y: y - center.y, delay, flight, lane, energy,
      sx: planet.x + ((pixel % n) / n - .5) * planet.size,
      sy: planet.y + (floor(pixel / n) / n - .5) * planet.size,
      dx: cos(turn) * unit * .022, dy: sin(turn) * unit * .024 + lane * unit * .103,
      radius: unit * (.1 + lane * .064 + energy * .038),
    };
  });
}

function setup(s) {
  const { w,h,heading,sprite,planet }=s;
  let title=headingInk(heading);
  if(!title){
   const plane=document.createElement("canvas");
   plane.width=1350;plane.height=170;
   const c=plane.getContext("2d");
   c.textAlign="center";c.textBaseline="middle";c.fillStyle="#fff";
   c.font='500 108px "DM Sans", sans-serif';
   c.fillText(heading.textContent.trim(),675,85,1300);
   const width=w*.82,height=width*170/1350,x=(w-width)/2,y=h*.46-height/2,ink=[];
   const pixels=c.getImageData(0,0,1350,170).data;
   for(let i=0;i<1350*170;i++)if(pixels[i*4+3]>80)ink.push([x+(i%1350)*width/1350,y+floor(i/1350)*height/170]);
   title={plane,ink,center:{x:w/2,y:h*.46},x,y,width,height,wide:width,tall:height};
  }
  const unit=min(w,h);
  const { center,wide,tall }=title;
  const factor=min(2.1,max(1,w*.72/max(wide,10)),h*.4/max(tall,10));
  const grains=particles(sprite,{x:0,y:0,size:planet.r*3.84},title,unit);
  return {grains,center,wide,title,factor,unit};
}

export function reprise(s) {
  const {w,h,ctx:c,planet:o,home,dest:page,color}=s;
  const {title,unit,wide,center,grains,factor}=s.cache.reprise??=setup(s);
  const p=1-s.p;
  const planet={color};
  const colors=["#f5fffe",color,"#68ffee","#a5ffc3","#dcffd7"];
  page.style.transformOrigin=center.x+'px '+center.y+'px';
  page.style.opacity=ease(.70,.969,p);
  home.style.opacity=1-ease(.01,.57,p);
    const land = ease(.615, .94, p), shine = 1 - ease(.745, .95, p);
    const cx = mix(w * .5, center.x, land), cy = mix(h * .475, center.y, land);
    const size = mix(factor, 1, land);
    // Move the printed title and the glowing strokes together during the dissolve.
    if (p >= .7) {
      page.style.transform = `translate(${cx - center.x}px, ${cy - center.y}px) scale(${size})`;
    }
    if(p<.46)s.globe(o.x,o.y,o.r*(1+.07*sin(p*9)),1-ease(.07,.435,p));
    c.save();
    glow(c, cx, cy, min(w, wide * size * .83), unit * .33, planet.color, .105 * ease(.13, .58, p) * shine);

    for (let j = 0; j < grains.length && shine > 0; j++) {
      const g = grains[j];
      const q = clamp((p - g.delay) / g.flight);
      if (!q) continue;
      const t = q * q * (3 - 2 * q), bend = sin(t * PI);
      const X = cx + g.x * size, Y = cy + g.y * size;
      const twist = (g.lane * .85 + .2 * t) * PI + q * 3.9;
      const rx = cos(twist) * g.radius, ry = sin(twist) * g.radius;
      const dx = rx + g.dx, dy = ry + g.dy;
      const x = mix((o.x+g.sx), X, t) + dx * bend, y = mix((o.y+g.sy), Y, t) + dy * bend;
      const length = (1.05 + g.energy * 1.32) * min(1.15, .7 + w / 3100);
      c.fillStyle = colors[j % 5];
      c.globalAlpha = (.47 + .52 * g.energy) * shine * ease(0, .1, q);
      if (q < 1 && j % 7 === 1) {
        const lift = .046 * bend, arc = PI * cos(t * PI);
        const ax = (X - (o.x+g.sx) + dx * arc - ry * 2.3 * bend) * lift;
        const ay = (Y - (o.y+g.sy) + dy * arc + rx * 2.3 * bend) * lift;
        c.lineWidth = .84;
        c.strokeStyle = colors[j % 5] + "99";
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x - ax, y - ay);
        c.stroke();
      }
      c.fillRect(x, y, length, length);
    }
    if (p > .43 && shine > 0) {
      c.globalAlpha = .72 * ease(.43, .73, p) * shine;
      c.save();
      c.translate(cx, cy);
      c.scale(size, size);
      c.drawImage(title.plane, title.x - center.x, title.y - center.y, title.width, title.height);
      c.restore();
      const sweep = ease(.485, .775, p);
      const x = cx + wide * size * (sweep - .5), amp = sin(sweep * PI);
      glow(c, x, cy, unit * .2, unit * .022, planet.color, amp * .65);
      glow(c, x, cy, unit * .025, unit * .025, "#eaffff", amp);
    }
    c.restore();
}

const TAU=PI*2;
function random(seed){return ()=> (seed=seed*16807%2147483647)/2147483647}
function star(c,x,y,r,tint,f){
 if(f<=0)return;
 glow(c,x,y,r*2,r*2,tint,.27*f);
 glow(c,x,y,r*3.7,r*.14,tint,.8*f);
 glow(c,x,y,r*.1,r*1.5,'#fffcee',.8*f);
 glow(c,x,y,.4*r,.4*r,'#ffffff',f);
}
export function landing(s){
 const {ctx:c,p,planet:o,color}=s;
 const t=ease(.808,1,p);
 if(!t||t>=1)return;
 const f=sin(t*PI)**1.5;
 c.save();c.translate(o.x,o.y);
 c.strokeStyle=s.light?'#006445':color;
 c.globalAlpha=.48*f;
 c.lineWidth=1.2;c.beginPath();c.arc(0,0,o.r*(.74+t*1.22),0,TAU);c.stroke();
 const rnd=random(67899);
 for(let i=0;i<90;i++){
  const a=rnd()*TAU,r=o.r*(.78+t*(.42+rnd()*1.03));
  c.globalAlpha=f*rnd();c.fillStyle=i%2?color:s.light?'#005634':'#f8fffc';
  c.fillRect(cos(a)*r,sin(a)*r,1.2,1.2);
 }
 star(c,o.r*.62,-o.r*.77,o.r*.5,color,f*.78);c.restore();
}

// Periapsis. The outgoing rectangle pitches toward a gravity well.
// The same angle that brings it into the accretion disk takes it out to the planet.
function accretion(){
 const rng=random(1106);
 return Array.from({length:2200},(_,i)=>({
   angle:rng()*TAU, radius:1.09+rng()**1.73*3.29,
   offset:(rng()+rng()+rng()-1.5), alpha:rng()**2, grain:.17+rng()*1.1,
   phase:rng(), length:.03+rng()**2*.84, color:i%6
 }));
}
function pointOnDisk(a,r,z){
 const depth=sin(a),x=r*cos(a);
 // A circular lensed image behind the hole merges with the shallow near-side disk.
 const b=1.073+(r-1.09)*.258;
 const d=b*b-x*x;
 const arc=sqrt((d+sqrt(d*d+.095))*.5);
 const f=Math.min(1,Math.abs(depth)*1.55);
 const y=depth>0?.17*depth*r:-(arc*f+.133*Math.abs(depth)*r*(1-Math.min(1,arc)));
 return [x,y+z*(.032+.061*(r-1))];
}
export function periapsis(s){
 const {ctx:c,w,h,p,planet:o,core,home,dest,color}=s;
 const unit=min(w,h), swoop=ease(0,.455,p), show=ease(.085,.39,p), out=ease(.595,.92,p);
 const x=mix(w/2,core.x,out),y=mix(h/2,core.y,out),a=-.36+.35*p;
 const rad=mix(unit*(.14+.051*ease(.11,.55,p)),core.r*.82,out);

 home.style.opacity=ease(.52,.84,p);
 dest.style.opacity=1-ease(.19,.44,p);
 const pitch= (o.x>x?-1:1);
 dest.style.transform='perspective('+unit*1.8+'px) translate('+(.17*w*sin(swoop*PI)*pitch)+'px,'+(-.12*h*sin(swoop*PI))+'px) rotateZ('+(swoop*45*pitch)+'deg) rotateX('+(swoop*77)+'deg) scale('+(1-.95*swoop)+')';
 dest.style.borderRadius=32*swoop+'%';
 const angle=Math.atan2(o.y-y,o.x-x);
 const progress=ease(.49,.932,p);
 const amp=show*(1-ease(.66,.89,p));
 const dust=s.cache.disc??=accretion();
 const spectrum=['#ffc69a','#ff6e35','#ffab5c','#fff7da','#ffce81',color];
 if(amp>0){
  c.save();c.translate(x,y);c.rotate(a);
  const rand=random(822);
  for(let j=0;j<760;j++){
    const t=rand()*TAU+.025*p, range=(.1+1.8*rand())*max(w,h);
    const k=range/rad;
    const r=rad*(.5*k+sqrt(.25*k*k+1.19));
    const px=cos(t)*r,py=sin(t)*r;
    c.globalAlpha=amp*(.22+rand()*.69);
    c.fillStyle=j%4?'#ceeddc':'#ffcb84';
    c.fillRect(px,py,.5+rand()*.87,.5+rand()*.75);
  }
  glow(c,0,0,rad*4,rad*2.3,'#ff7522',amp*.27);
  glow(c,0,0,rad*5.8,rad*.39,'#ff9322',amp*.62);
  glow(c,0,0,rad*1.72,rad*1.72,'#ffc880',amp);
  c.globalAlpha=amp;c.fillStyle='#020306';c.beginPath();c.arc(0,0,rad*1.051,0,TAU);c.fill();
  c.globalCompositeOperation='lighter';
  const thickness=max(.48,unit/800);
  for(let q=0;q<12;q++){
   c.strokeStyle=spectrum[q%4];c.globalAlpha=amp*(q<2?.66:.105);c.lineWidth=thickness*(q===0?2:.9);
   c.beginPath();c.arc(0,0,rad*(1.04+q*.008),0,TAU);c.stroke()
  }
  for(let i=0;i<dust.length;i++){
   const d=dust[i], r=d.radius, start=d.angle-6.7*p/r**1.52;
   const mirror=i%8===0;
   c.globalAlpha=amp*d.alpha*(mirror?.44:.91)*(1-(r-1)/3.41);
   c.lineWidth=thickness*d.grain;c.strokeStyle=spectrum[d.color];c.beginPath();
   const steps=1+Math.ceil(d.length*8);
   for(let j=0;j<=steps;j++){
    const angle=start+d.length*j/steps;
    const [dx,dy]=pointOnDisk(angle,r,d.offset+.16*sin(3*angle+r));
    const yy=mirror?-dy*.96:dy;
    if(!j)c.moveTo(dx*rad,yy*rad);else c.lineTo(dx*rad,yy*rad);
   }
   c.stroke();
  }
  star(c,-rad*1.35,rad*.076,rad*.81,'#ffc088',amp);
  star(c,rad*1.72,rad*.09,rad*.57,'#f58644',amp*.92);
  c.restore();
 }
 const head=t=>{
   const f=clamp(t);
   const theta=angle-TAU*1.07*(1-f)**1.57;
   const radius=mix(1.085*rad,Math.hypot(o.x-x,o.y-y),f**2);
   return [x+cos(theta)*radius,y+sin(theta)*radius];
 };
 if(p>.373){
   const [xx,yy]=head(progress), lift=ease(.373,.54,p);
   const tail=lift*(1-ease(.797,.989,p));
   c.save();
   for(let k=0;k<175;k++){
     const t=k/175, [xx,yy]=head(progress-t*.49);
     c.globalAlpha=(1-t)*tail*.57;
     c.fillStyle=k<50?color:'#ffc67c';
     c.beginPath();c.arc(xx,yy,(1-t)*(2+unit*.003),0,TAU);c.fill();
   }
   c.restore();
   s.globe(xx,yy,o.r*(.12+.88*ease(.1,.975,progress)),lift);
   star(c,xx,yy,unit*.063,color,tail);
 }
}
