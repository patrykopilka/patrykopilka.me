const { sin, cos, PI, round, floor, min, max, sqrt, hypot, atan2 } = Math;
const tau = PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
function ease(a, b, p) {
  const u = min(1, max(0, (p - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

function random(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

const jade = ['#036443','#0baf65','#21ed95','#8dffc9','#f3fff7'];
const spectra = [
  ['#046880','#0fabb1','#18dbe9','#7df5ff','#e8feff'],
  ['#747820','#94b035','#dff342','#f0ff79','#ffffe7'],
  ['#038056','#0bb474','#12f391','#7bffaa','#e3fff2'],
  ['#107758','#27af73','#53f3a3','#a9ffbf','#fffeaa'],
];
const darkSpectra = ['#006579','#79850b','#00754d','#168347'];

// A deterministic point cloud made from the highlights of the existing glass.
// Keep all positions relative to the knot so resizing never reseeds a flight.
let cloud;
function sample(image) {
  if (!image?.naturalWidth) return [];
  const n = 186, canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const c = canvas.getContext('2d');
  c.drawImage(image, 0, 0, n, n);
  const pixels = c.getImageData(0, 0, n, n).data;
  const rand = random(107), result = Array.from({length: 4}, () => jade.map(() => []));
  for (let i=0; i<n*n; i++) {
    const a = pixels[4*i+3] / 255;
    const energy = (.32*pixels[4*i] + .55*pixels[4*i+1] + .13*pixels[4*i+2])/255;
    if (rand() > a * (.4 + energy * 1.24)) continue;
    const x = (i%n + rand())/n - .5, y = (floor(i/n)+rand())/n - .5;
    const arm = (y > 0 ? 1 : 0) + (x < 0 ? 2 : 0);
    const shade = min(4, floor(energy*4.6 + rand()*.65));
    result[arm][shade].push({
      x, y, phase: rand()*tau, ring: sqrt(rand()), size: .38+rand()*.45+energy*.41,
      delay: .11 + .13*(x-y+.7) + .145*rand(),
      duration: .46 + .15*rand(), lane: (rand()+rand()+rand()-1.5),
      speed: .75+rand()*.6
    });
  }
  return cloud = result;
}

function halo(c, x, y, r, color, strength) {
  if (r <= 0 || strength <= 0) return;
  const glow = c.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0,color);
  glow.addColorStop(1,color+'00');
  c.fillStyle = glow;
  c.globalAlpha = strength;
  c.fillRect(x-r,y-r,r*2,r*2);
}

export function nova(s) {
  const { ctx:c, p, planets, core, knot, light } = s;
  const points = cloud || sample(s.image);
  const size = knot.size;
  const d = min(3.65, max(1.48,size/160));
  const gather = ease(.325,.74,p);
  s.sky.style.opacity = ease(.20,.57,p);
  if (light) {
    const radius = (core.r*.72) + ease(.575,.965,p)*hypot(s.w,s.h)*.62;
    const edge = max(20, core.r*.75);
    s.sky.style.maskImage = 'radial-gradient(circle at '+core.x+'px '+core.y+
      'px,black '+(radius-edge*.6)+'px,transparent '+(radius+edge)+'px)';
  }
  s.paths.style.opacity = ease(.64,.91,p);
  s.life.style.opacity = .78*ease(.52,.82,p);
  s.hole.style.opacity = ease(.24,.51,p);
  for (const link of s.links) link.style.opacity = gather;
  s.art.style.opacity = 1-ease(.10,.33,p);
  const alive = ease(.04,.23,p)*(1-ease(.77,.975,p));
  if (!alive) return;
  const cyan = ease(.27,.65,p);
  const shade = light ? ease(.67,.82,p) : 0;
  for (let i=0; i<points.length; i++) {
    const { x, y, r } = planets[i];
    const a = atan2(y-core.y,x-core.x);
    const dist = hypot(x-core.x,y-core.y);
    const start = max(1.26*core.r, size*.17);
    halo(c,x,y,r*2.45,spectra[i][2],.19*sin(PI*ease(.31,.89,p)));
    for(let level=0; level<jade.length; level++) {
      const tint = spectra[i][level];
      const color = [1,3,5].map(k=>{
        const ch = hex => parseInt(hex.slice(k,k+2),16);
        return round(mix(mix(ch(jade[level]),ch(tint),cyan),ch(darkSpectra[i]),shade));
      });
      c.fillStyle = 'rgb('+color.join(',')+')';
      c.globalAlpha = alive*(.55+.106*level);
      for (const grain of points[i][level]) {
        const t = min(1,max(0,(p-grain.delay)/grain.duration));
        const unbind = ease(0,.39,t);
        const travel = ease(.18,1,t);
        const orbit = a - (1-travel)*2.12 + grain.lane*.27*sin(t*PI);
        const radius = mix(start,dist,travel) + grain.lane * size * .044 * sin(t*PI);
        const spin = grain.phase + grain.speed*t*6;
        const altitude = grain.ring * r * ease(.63,1,t);
        const breadth = (1-unbind) + .08*sin(t*PI);
        const px = mix(knot.x,core.x+cos(orbit)*radius,unbind)+size*grain.x*breadth+cos(spin)*altitude;
        const py = mix(knot.y,core.y+sin(orbit)*radius,unbind)+size*grain.y*breadth+sin(spin)*altitude;
        const side = d*grain.size*(1-.46*unbind)*(1-ease(.78,1,t));
        if (side>.16) c.fillRect(px-side*.5,py-side*.5,side,side);
      }
    }
  }
  // Occlude grains crossing behind the forming horizon.
  const cover = ease(.35,.49,p)*(1-ease(.62,.74,p));
  if (cover>0 && core.r>1) {
    c.globalAlpha=cover;
    c.globalCompositeOperation='destination-out';
    c.beginPath(); c.arc(core.x,core.y,core.r*.955,0,tau); c.fill();
  }
}

// Precompute a wrapped Life field. The scroll position chooses a generation,
// so rewinding the reveal also rewinds every birth and one-frame afterglow.
const inks = ['#e4ff66','#80fa48','#16db76','#00a584','#154637'];
const daylight = ['#acd500','#60b503','#06a55d','#007462','#bce7ce'];
const cols=113, rows=71, total=cols*rows;
const waves = [];
function generation(step) {
  if (!waves.length) {
    const rand=random(52735);
    waves.push(Uint8Array.from({length:total},()=>+(rand()<.31)));
  }
  while (step>=waves.length) {
    const current=waves[waves.length-1], next=new Uint8Array(total);
    for (let j=0; j<rows; j++) {
      const above=(j+rows-1)%rows*cols, here=j*cols, below=(j+1)%rows*cols;
      for (let x=0; x<cols; x++) {
        const l=(x+cols-1)%cols, r=(x+1)%cols;
        const count=(current[above+l]%5>0)+(current[above+x]%5>0)+(current[above+r]%5>0)+
          (current[here+l]%5>0)+(current[here+r]%5>0)+
          (current[below+l]%5>0)+(current[below+x]%5>0)+(current[below+r]%5>0);
        const age=current[here+x]%5;
        next[here+x]=count===3||(count===2&&age) ? min(age+1,4) : age ? 5 : 0;
      }
    }
    waves.push(next);
  }
  return waves[step];
}

export function lattice(s) {
  const { ctx:c, p, w, h } = s;
  const nx=max(1,round(s.life.width/6)), ny=max(1,round(s.life.height/6));
  const dx=w/nx, dy=h/ny;
  const depth=min(20,ny*.225);
  const field = generation(2+floor(27*p));
  const stroke = ['0% 100%'];
  const intens = ease(0,.14,p)*(1-ease(.86,1,p));
  const distance=(1-p)*(ny+2) - 1;
  const movement=p*5;
  s.sky.style.opacity=1;
  s.head.style.opacity=1-ease(.49,.75,p);
  s.title.style.opacity=1-ease(.045,.25,p);
  s.cue.style.opacity=1-ease(.02,.16,p);
  // Stagger adjacent columns on the same pitch as the real board. Two slower
  // swells cross under a finer curl, breaking into islands at the front.
  for (let i=0;i<nx;i++) {
    const u=i/nx;
    const wave = .51*sin(tau*u-movement*.93) + .21*sin(12*u+movement) +
      .12*cos(27*u-movement*1.4) + .06*sin(45*u+movement*1.4);
    const edge = distance + depth*intens*wave;
    const index=round(edge);
    const top=round(index*dy);
    stroke.push(round(i*dx)+'px '+top+'px',round((i+1)*dx)+'px '+top+'px');
    for (let j=max(0,floor(edge-depth));j<min(ny,edge+depth*.8);j++) {
      const dist=j-edge;
      const age=field[(j%rows)*cols+i%cols];
      const pinch=Math.abs(dist)/depth;
      const strength=age ? (1-ease(.2,dist<0?1:.79,pinch)) : 1-ease(.018,.28,pinch);
      if (strength<.01) continue;
      const pulse=(sin(i*2.392+j*.923 + p*10)+1)*.5;
      const amount=age ? .72 + .28*pulse : .09+.28*pulse;
      const side=min(dx,dy)*.83*sqrt(strength);
      c.globalAlpha=amount*intens*strength;
      c.fillStyle=(s.light&&j>=index ? daylight : inks)[age ? age-1 : 2];
      c.fillRect((i+.5)*dx-side*.5,(j+.5)*dy-side*.5,side,side);
    }
  }
  stroke.push('100% 100%');
  s.sky.style.clipPath='polygon('+stroke.join(',')+')';
}
