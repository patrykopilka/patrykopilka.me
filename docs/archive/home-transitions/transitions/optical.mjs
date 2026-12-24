// Both scenes have a single scroll clock. No particle retains a previous
// frame: dragging the thumb backwards retraces the optical path exactly.
const { PI, sin, cos, hypot, tan, min, max, pow } = Math;
const turn = 2 * PI;
const mix = (a,b,t) => a + (b-a)*t;
function smooth(a,b,p) {
  const f = max(0,min(1,(p-a)/(b-a)));
  return f*f*(3-2*f);
}
function halo(c,x,y,r,center,edge) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,center);
  g.addColorStop(.32,edge);
  g.addColorStop(1,'#008d6200');
  c.fillStyle=g;
  c.fillRect(x-r,y-r,2*r,2*r);
}

// A camera looking down a long cylinder of stars. At the far plane a
// replacement star fades in, while the previous one has passed the viewer.
let seed=76124;
const rnd=()=> (seed=(seed*16807)%2147483647)/2147483647;
const stars=Array.from({length:12},(_,i)=>Array.from({length:i<6?180:120},()=>{
  const a=turn*rnd();
  return {a, z:rnd(), radius:.035+.15*rnd()**2, light:.2+.8*rnd(), skew:rnd()-.5};
}));
const greens=['#a9ffe8','#57dba6','#72ffc0','#21bb94','#bcfa88','#92eaff','#e7fff6'];
const inks=['#007a68','#00856a','#039355','#117a7d','#719507','#297795','#007c64'];
const tonalSteps=Array.from({length:41},(_,j)=>greens.map((green,i)=>{
  const rgb=[1,3,5].map(k=>Math.round(mix(
    parseInt(green.slice(k,k+2),16),parseInt(inks[i].slice(k,k+2),16),j/40)));
  return 'rgb('+rgb.join(',')+')';
}));

function tunnel(c,w,h,p,light) {
  const fade=smooth(.095,.34,p)*(1-smooth(.65,.94,p));
  if (!fade) return;
  const diag=hypot(w,h);
  const speed=smooth(.11,.47,p)*(1-smooth(.56,.87,p));
  const offset=1.05*smooth(.065,.92,p);
  const roll=.285*(1-smooth(.09,.85,p));
  const airy=light?smooth(.58,.86,p):0;
  const colors=tonalSteps[Math.round(40*airy)];
  const weight=min(1.35,max(.72,diag/1470));
  c.save();
  c.globalAlpha=fade*(1-airy)*(.5+.5*speed);
  halo(c,0,0,diag*.42,'#adffeac9','#0089715c');
  c.lineCap='round';
  for (let i=0;i<stars.length;i++) {
    const bright=i>=6;
    const b=i%6;
    c.lineWidth=(bright?1.05:.56)*weight;
    const points=stars[i];
    // Perspective shrinks both the length and the separation of distant
    // trails. Clip the longest ones outside the visible part of the frame.
    c.beginPath();
    for (const star of points) {
      const z=(star.z+2-offset)%1;
      const r=star.radius*diag;
      const near=r/(z+.001), far=r/(z+.002+.088*speed*star.light);
      if (far>diag*.75) continue;
      const a=star.a+roll+star.skew*.09*speed;
      const enter=1-smooth(.86,1,z);
      const length=min(near-far,near*.64)*enter;
      const da=speed*.014*star.skew*enter;
      c.moveTo((near-length)*cos(a-da),(near-length)*sin(a-da));
      c.lineTo(near*cos(a),near*sin(a));
    }
    c.strokeStyle=colors[b];
    c.globalAlpha=fade*(bright?.66:.31)*(.94-.42*airy);
    c.stroke();
    // Small hot cores keep the streaks readable as depth particles.
    if (!bright) continue;
    c.beginPath();
    for(const star of points) {
      const z=(star.z+2-offset)%1;
      const r=star.radius*diag/(z+.001);
      if(r>diag*.65)continue;
      const a=star.a+roll+star.skew*.09*speed;
      const side=weight*(.65+2.1*star.light)*(1-z*.63)*(1-smooth(.86,1,z));
      c.rect(r*cos(a)-side/2,r*sin(a)-side/2,side,side);
    }
    c.globalAlpha=fade*.85;
    c.fillStyle=colors[b===3?1:6];
    c.fill();
  }
  c.restore();
}

export function warp(s) {
  const {p,w,h,knot,core,art,sky,ctx:c}=s;
  // The vanishing point starts inside the lower-right opening in the knot.
  // Moving this point to Halo makes the apparent flight continuous.
  const approach=smooth(0,.46,p);
  const startX=knot.size*.19, startY=knot.size*.218;
  const x=mix(knot.x+startX,core.x,approach);
  const y=mix(knot.y+startY,core.y,approach);
  const zoom=1/(1-.9*pow(smooth(0,.45,p),1.63));
  const bank=-.22*smooth(0,.43,p);
  const ox=x-knot.x-zoom*(startX*cos(bank)-startY*sin(bank));
  const oy=y-knot.y-zoom*(startX*sin(bank)+startY*cos(bank));
  art.style.transform='translate('+ox+'px,'+oy+'px) rotate('+bank+'rad) scale('+zoom+')';
  art.style.opacity=1-smooth(.284,.422,p);
  s.waves.style.opacity=1-smooth(.2,.4,p);
  sky.style.opacity=smooth(.3,.55,p);
  if (s.light) {
    // Daylight travels out from the vanishing point. At the end of the
    // flight the white area has passed the farthest corner.
    const f=mix(-84,106,smooth(.385,.85,p));
    sky.style.background='radial-gradient(circle at '+x+'px '+y+'px, #fff '+f+'%, #caffec '+(f+22)+'%, #066354 '+(f+47)+'%, #010805 '+(f+82)+'%)';
  }
  s.life.style.opacity=.78*smooth(.71,.955,p);
  s.paths.style.opacity=smooth(.61,.935,p);
  const holeZoom=.21+.79*smooth(.39,.81,p);
  s.hole.style.transform='translate(-50%,-50%) scale('+holeZoom+')';
  s.hole.style.opacity=smooth(.37,.58,p);
  // Parallax is individual to each planet, independent of the planet's
  // own spin and position on the moving orbital ellipse.
  s.links.forEach((el,i)=>{
    const body=s.planets[i];
    const flight=smooth(.39+i*.022,.868+i*.024,p);
    const depth=1/(1+3.9*pow(1-flight,1.4));
    const orbit=-.72*(1-depth);
    const dx=body.x-core.x,dy=body.y-core.y;
    const tx=(dx*cos(orbit)-dy*sin(orbit))*depth-dx;
    const ty=(dx*sin(orbit)+dy*cos(orbit))*depth-dy;
    el.style.transform='translate(-50%,-50%) translate('+tx+'px,'+ty+'px) scale('+depth+')';
    el.style.opacity=smooth(.44+i*.022,.69+i*.023,p);
  });
  c.save();
  c.translate(x,y);
  tunnel(c,w,h,p,s.light);
  const flash=smooth(.275,.39,p)*(1-smooth(.4,.548,p));
  if(flash>0) {
    const r=min(w,h)*.47;
    c.globalAlpha=flash;
    halo(c,0,0,r,'#fffffe','#54ffbeb0');
    c.scale(1,.014);
    halo(c,0,0,r*1.65,'#ffffff','#bcfff44f');
  }
  c.restore();
}

// The aperture is made from overlapping planes of green glass. In each
// pane's frame the short inside edge is vertical. The long edges extend
// to the corresponding vertices of the next polygon, so the bevels line
// up while the aperture opens and the camera moves through it.
function ramp(c,x1,y1,x2,y2,stops) {
  const g=c.createLinearGradient(x1,y1,x2,y2);
  for (const [t,ink] of stops) g.addColorStop(t,ink);
  return g;
}
function pane(c,base,r,half,angle,bladeAngle,p,i,image,size,alpha) {
  const a=half;
  const os=r*tan(a);
  const ex=r+base*cos(bladeAngle-a), ey=-os+base*sin(bladeAngle-a);
  const fx=r+base*cos(bladeAngle+a), fy=os+base*sin(bladeAngle+a);
  const flicker=.5+.5*cos(3*angle+p*7);
  const glint=.5+.5*sin(2*angle-6*p+i*.1);
  c.save();
  c.rotate(angle);
  c.beginPath();
  c.moveTo(r,-os);
  c.lineTo(ex,ey);
  c.lineTo(fx,fy);
  c.lineTo(r,os);
  c.closePath();
  c.clip();
  c.globalAlpha=alpha;
  const tint=ramp(c,r,-os,fx,fy,[
    [0,'#001712df'],[.09,'#003522b7'],[.35,'#002419e0'],[.58,'#004931ba'],[1,'#00100dec']
  ]);
  c.fillStyle=tint;
  c.fill();

  // A different optical offset on each face refracts the same sculpture.
  // Keeping this in screen space makes the reflection move with the pane.
  c.save();
  const ref=size*(1+.63*smooth(.11,.41,p)+3.4*smooth(.3,.78,p));
  c.translate(r*.62+(glint-.5)*ref*.23,(flicker-.5)*ref*.28);
  c.rotate(-angle+.42*p+.08*sin(i*11.7+p*6));
  c.globalAlpha=alpha*(.43+.38*flicker)*(1-smooth(.54,.81,p));
  if(image?.naturalWidth)c.drawImage(image,-ref/2,-ref/2,ref,ref);
  c.restore();

  const dist=base*.45;
  const sweep=.14+.65*glint;
  c.fillStyle=ramp(c,r,-os,r+dist*cos(bladeAngle),-os+dist*sin(bladeAngle),[
    [0,'#e2fffac0'],[.009,'#59ffb669'],[.028,'#09675236'],
    [max(.065,sweep-.17),'#00171027'],[sweep-.05,'#11735330'],
    [sweep-.015,'#a9ffe934'],[sweep,'#dcfffb73'],[sweep+.005,'#64ffbc24'],
    [min(.99,sweep+.18),'#00a56528'],[1,'#00252176']
  ]);
  c.fill();
  // Tightly spaced spectral edges separate the faces without a flat border.
  const bevel=2+6*flicker;
  const phi=bladeAngle-a;
  c.translate(r,-os);
  c.rotate(phi);
  const extent=base*.67;
  c.fillStyle=ramp(c,0,0,0,bevel*6,[
    [0,'#eefdfdd6'],[.04,'#ddff9e9c'],[.09,'#61fcff78'],
    [.2,'#00ee9457'],[.29,'#022c28c9'],[.36,'#2ec2ff66'],
    [.41,'#001d15b3'],[.54,'#015f3c50'],[1,'#003b2c00']
  ]);
  c.fillRect(0,0,extent,bevel*6);
  c.restore();

  c.save();
  c.rotate(angle);
  c.translate(r,-os);
  c.strokeStyle=ramp(c,0,0,ex-r,ey+os,[
    [0,'#f3fff9'],[.045,'#9ffed5'],[.2,'#149c5e83'],
    [.235+.19*glint,'#dbfffcf1'],[.47,'#40eac48c'],[.68,'#23ffc500']
  ]);
  c.globalAlpha=alpha;
  c.lineWidth=.95;
  c.beginPath();c.moveTo(0,0);c.lineTo(ex-r,ey+os);c.stroke();
  if(os>.09) {
    c.fillStyle=ramp(c,0,0,bevel*2,0,[
      [0,'#edfff8'],[.084,'#c0ffe6c0'],[.15,'#64ffb9eb'],[.24,'#1080547f'],
      [.33,'#045c3da1'],[.48,'#54e7ec76'],[1,'#41dd9200']
    ]);
    c.fillRect(0,0,bevel*2,2*os);
    c.fillStyle='#c9fff8';
    c.fillRect(0,0,.7,2*os);
  }
  const rad=(.012+.039*flicker**5)*base;
  halo(c,0,0,rad,'#fffffff2','#6affe23f');
  c.restore();
}

export function prism(s) {
  const {ctx:c,p,h,w,core,knot,sky}=s;
  const diagonal=hypot(w,h);
  const emerge=smooth(.14,.88,p);
  const open=pow(emerge,1.72);
  const radius=diagonal*.55*open;
  const alpha=smooth(.04,.265,p)*(1-smooth(.66,.91,p));
  const x=mix(knot.x,core.x,emerge), y=mix(knot.y,core.y,emerge);
  const n=8;
  const half=PI/n;
  const spin=-.18+1.19*smooth(.025,.89,p);
  const bladeAngle=.95-.48*emerge;
  // A polygonal window uncovers the real running orbital scene. Slight
  // overlap with the bevel gives each pane a transparent inner lip.
  const aperture=[];
  for(let j=0;j<n;j++) {
    const a=spin+j*(turn/n)-half;
    const d=radius*1.045/cos(half);
    aperture.push((x+d*cos(a))+'px '+(y+d*sin(a))+'px');
  }
  sky.style.clipPath='polygon('+aperture.join(',')+')';
  sky.style.opacity=smooth(.19,.39,p);
  s.life.style.opacity=.78*smooth(.415,.765,p);
  s.art.style.opacity=1-smooth(.11,.35,p);
  s.art.style.transform='rotate('+(-.28*emerge)+'rad) scale('+(1+.32*emerge)+')';
  s.waves.style.opacity=1-.63*smooth(.07,.36,p);
  if(alpha>0) {
    c.save();
    c.translate(x,y);
    for(let i=0;i<n;i++)pane(c,diagonal,radius,half,spin+turn*i/n,bladeAngle,p,i,s.image,knot.size,alpha);
    c.restore();
  }
}
