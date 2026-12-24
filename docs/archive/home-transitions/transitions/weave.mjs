// Scroll is the clock for both surfaces. No accumulated state to replay on reverse.
const { sin, cos, PI, min, max, abs, hypot } = Math;
const tau = PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const frac = x => x - Math.floor(x);
function ease(lo, hi, t) {
  const v = max(0, min(1, (t - lo) / (hi - lo)));
  return v * v * (3 - 2 * v);
}

// Centreline and crossing heights of the rendered 1440px glass sculpture.
// One circuit around the tube makes two turns around its central opening.
const spine = [
  [940,140,.24], [1080,238,-.3], [1099,438,-.82], [1037,676,-.99],
  [881,902,-.04], [623,1040,.94], [384,1014,.76], [200,884,.1],
  [154,727,-.43], [309,555,-.76], [616,500,-.97], [817,541,-.23],
  [1032,653,.96], [1213,799,.86], [1284,993,.23], [1203,1207,-.32],
  [992,1296,-.72], [794,1244,-.93], [649,1042,-1], [576,770,-.03],
  [625,495,.98], [775,243,.76],
];
const steps = 336, block = 12;
function sample(i) {
  const u = i / steps;
  const t = u * spine.length, k = Math.floor(t), f = t - k;
  function coordinate(axis) {
    const pick = d => spine[(k + d + spine.length) % spine.length][axis];
    const a = pick(-1), b = pick(0), c = pick(1), d = pick(2);
    return b + .5*f*(c-a + f*(2*a-5*b+4*c-d + f*(3*(b-c)-a+d)));
  }
  const x = (coordinate(0)-720)/1440, y = (coordinate(1)-720)/1440;
  const start = Math.atan2(y,x), end = -1.208 + 2*tau*u;
  const angle = start + tau*Math.round((end-start)/tau);
  return {radius:hypot(x,y), z:coordinate(2), angle, end, a:u*tau};
}
const samples = Array.from({ length:steps }, (_, i)=>sample(i));

export function unwind(s) {
  const {p, ctx:c, knot, core, light} = s;
  const turn = ease(.185,.91,p);
  const swell = sin(turn*PI);
  const phase = 1.9*turn + 3.7*turn*turn;
  const x0 = mix(knot.x,core.x,turn), y0 = mix(knot.y,core.y,turn);
  const size = knot.size;
  const rim = core.r;
  const opacity = ease(.04,.265,p) * (1-ease(.79,.952,p));
  const pale = light ? ease(.5,.72,p) : 0;
  const color = (a,b) => a.map((c,i)=>Math.round(mix(c,b[i],pale))).join(',');
  const white = 'rgb('+color([215,255,244],[0,85,66])+')';
  const green = 'rgb('+color([80,255,155],[0,134,89])+')';
  const cyan = 'rgb('+color([52,236,226],[0,91,114])+')';
  s.art.style.opacity = 1-ease(.12,.324,p);
  s.art.style.transform = 'rotate('+phase+'rad)';
  s.sky.style.opacity = ease(.38,.72,p);
  s.life.style.opacity = .78*ease(.45,.9,p);
  s.paths.style.opacity = ease(.55,.91,p);
  for (const link of s.links) link.style.opacity = ease(.51,.82,p);
  if (!opacity) return;
  c.save();
  c.translate(x0,y0);
  const flatten = 1-.245*swell;
  const tilt = -.52*swell;
  c.rotate(tilt);
  const nodes = samples.map(({radius, angle, end, z, a})=>{
    // The three raised crests stretch into an oblique torus, then settle
    // into the ring at exactly the measured horizon.
    const az = mix(angle,end,turn) + phase;
    const tide = sin(3*a - 1.95*turn);
    const depth = mix(z,tide,turn);
    const r = mix(size*radius,rim,turn) + size*swell*(.116+.096*tide);
    const twist = 3*a + 5*turn + .9*cos(2*a);
    const half = (size*.083*(1-turn)**.66 + turn*rim*.012) *
      (1 + swell*(.53*cos(twist) + .11*depth));
    return {
      x:r*cos(az), y:r*sin(az)*flatten + depth*size*swell*.087,
      z:depth, half, twist, az, a, nx:0, ny:0
    };
  });
  for (let i=0;i<steps;i++) {
    const l=nodes[(i+steps-1)%steps], r=nodes[(i+1)%steps], n=nodes[i];
    const dx = r.x-l.x, dy = r.y-l.y;
    const dist = max(.001,hypot(dx,dy));
    n.nx = dy/dist; n.ny = -dx/dist;
  }

  // Paint from back to front. The broad, translucent glass core occludes
  // the finer filaments on the far side of each crossing.
  const order = [];
  for (let i=0;i<steps;i+=block) order.push(i);
  order.sort((a,b)=>nodes[a+block/2].z-nodes[b+block/2].z);
  const px = min(1.6, max(.68,size/510));
  const threadCount = size<350 ? 17 : 25;
  const halfCount = (threadCount-1)/2;
  const strand = (n,lane) => lane*n.half + swell*sin(n.twist + lane*1.2)*n.half*.34;
  function band(i, path, width, color, alpha) {
    c.beginPath();
    for (let side of [1,-1]) {
      for (let k=0;k<=block;k++) {
        const n=nodes[(i+(side===1?k:block-k))%steps];
        const lane=path ? path(n) : 0;
        const d=strand(n,lane+side*width);
        c.lineTo(n.x+n.nx*d,n.y+n.ny*d);
      }
    }
    c.closePath();
    c.fillStyle=color;
    c.globalAlpha=opacity*alpha;
    c.fill();
  }
  const lightPath=n=>.62*sin(n.twist-.32);
  const reflection=n=>-.66+.17*sin(2*n.twist-.6);
  c.lineJoin = 'round';
  for (const i of order) {
    const mid = nodes[i+block/2];
    const front = .79+.21*mid.z;
    band(i,null,1,'#001610',.89-.44*turn);
    band(i,lightPath,.35,green,.066*front);
    band(i,lightPath,.19,green,.12*front);
    band(i,lightPath,.097,green,.24*front);
    band(i,lightPath,.039,green,.56*front);
    band(i,lightPath,.013,white,.95*front);
    band(i,reflection,.07,cyan,.22*front);
    band(i,reflection,.014,white,.76*front);
    for (let k=-halfCount;k<=halfCount;k++) {
      const lane = k/halfCount;
      const edge = abs(k)===halfCount;
      const specular = edge || k===-2 || k===halfCount-3;
      c.beginPath();
      for (let j=i;j<=i+block;j++) {
        const n=nodes[j%steps], d=strand(n,lane);
        c.lineTo(n.x+n.nx*d,n.y+n.ny*d);
      }
      c.strokeStyle = specular ? white : k<0?green:cyan;
      c.lineWidth = px*(edge?1.35:specular?1:.69);
      c.globalAlpha = opacity*front*(specular?.87:.47);
      c.stroke();
      if (specular) {
        c.lineWidth += px*4;
        c.globalAlpha = opacity*front*.135;
        c.strokeStyle = k<0 ? '#60ff8c' : '#8bffdb';
        c.stroke();
      }
    }
  }
  // Light runs down the unravelled edges in the same direction as Halo.
  for (let i=0;i<196;i++) {
    const n = nodes[Math.floor(steps*frac(i*.61803+turn*.52))];
    const side = i%2 ? 1 : -1;
    const d = strand(n,side)+side*size*.095*swell*frac(i*.732)**3;
    const r = (.65+1.7*frac(i*.947)**3)*px;
    c.fillStyle = pale>.5?'#026d52':i%4?'#90ffdc':'#dcff84';
    c.globalAlpha = opacity*swell*(.22+.77*frac(i*.137));
    c.fillRect(n.x+n.nx*d-r/2,n.y+n.ny*d-r/2,r,r);
  }
  c.restore();
}

// A travelling interface between the vertical Matrix strings and Stardust.
// The same samples drive the DOM clip and the bright, refracting waterline.
export function tide(s) {
  const {p, w, h, ctx:c, knot, image, light} = s;
  const q = ease(0,1,p);
  const lift = sin(PI*q);
  const depth = min(w*.32,h*.204);
  const base = h*(1.05-1.1*q);
  const amplitude = depth*lift;
  const wave = t => base + amplitude*(
    .76*sin(t*5.24-5.43*q+.08)+.21*cos(t*9.1+6.1*q) + .075*sin(t*17-7*q)
  );
  const n = Math.ceil(min(160,max(60,w/10)));
  const edge = Array.from({length:n+1},(_,i)=>wave(i/n));
  const waterline = edge.map((y,i)=>(100*i/n).toFixed(3)+'% '+y.toFixed(2)+'px').join(',');
  s.sky.style.opacity = 1;
  s.sky.style.clipPath = 'polygon(0 100%,'+waterline+',100% 100%)';
  s.title.style.opacity = 1-ease(.11,.49,p);
  s.head.style.opacity = 1-ease(.12,.43,p);
  const drift = -h*.109*q;
  const scale = 1-.167*q;
  s.art.style.transform = 'translateY('+drift+'px) scale('+scale+')';
  s.waves.style.transform = 'translateY('+drift*.48+'px)';
  const alpha = ease(.097,.24,p)*(1-ease(.816,.925,p));
  if (!alpha) return;
  const size = knot.size*scale;
  const l = knot.x-size/2, top = knot.y+drift-size/2;
  const width = min(1.5,max(.72,w/980));
  c.save();
  // The underside of the front holds a compressed, rippled reflection.
  if (image?.naturalWidth && p>.12 && p<.81) {
    const count = Math.ceil(min(145,size/4));
    const step = size/count;
    const stride = image.naturalWidth/count;
    c.save();
    c.beginPath();
    c.moveTo(0,h);
    for (let j=0;j<=n;j++) c.lineTo(w*j/n,edge[j]);
    c.lineTo(w,h);
    c.clip();
    for (let i=0;i<count;i++) {
      const x=l+step*i;
      const y=wave(x/w);
      if (y<top-step || y>top+size) continue;
      c.globalAlpha = alpha*lift*.34*(1-ease(.68,1,(y-top)/size));
      const ripple = .235+.034*cos(20*i/count+q*21)+.006*sin(77*i/count-19*q);
      const tangent=(wave((x+step)/w)-y)/step;
      c.save();
      c.transform(1,tangent*(1+ripple),0,-ripple,x,y+(y-top)*ripple);
      c.drawImage(image,i*stride,0,stride,image.naturalHeight,0,0,step+.35,size);
      c.restore();
    }
    c.restore();
  }
  // Vertical strings refract through the liquid, leaving a trail of suspended cells.
  const gap = max(w<650 ? 12 : 10, w/148);
  for (let i=0;i<w/gap+3;i++) {
    const x=(i-1)*gap, u=x/w;
    const y=wave(u), phase=tau*u+q*8;
    const slope=(wave(u+.001)-wave(u-.001))/(w*.002);
    const bend=depth*.13*sin(3*phase+.07*i);
    const span=depth*(.28+.46*frac(.618*i));
    const dx=span*slope*.46;
    const g=c.createLinearGradient(x,y-span,x,y+span);
    g.addColorStop(0,'#2adc9400'); g.addColorStop(.47,'#71ff9d');
    g.addColorStop(.56,light?'#00a28b':'#41efd5'); g.addColorStop(1,'#07a98700');
    c.strokeStyle=g; c.lineWidth=.83;
    c.globalAlpha=alpha*(.22+.32*frac(i*.427));
    c.beginPath();
    c.moveTo(x+bend,y-span);
    c.bezierCurveTo(x+bend*.61,y-span*.45,x-dx*.18,y-span*.29,x,y);
    c.bezierCurveTo(x+dx*.23,y+span*.34,x+dx+bend*.52,y+span*.55,x+dx+bend*.42,y+span);
    c.stroke();
    const t=frac(i*.331+q*.98), side=width*(.9+2.9*frac(i*.813)**3);
    c.fillStyle=light?'#006d4c':i%4?'#92ffca':'#dcff78';
    c.globalAlpha=alpha*(1-t)**1.4;
    c.fillRect(x+(dx+bend*.42)*t,y+span*t,side,side);
  }
  c.lineJoin='round';
  const longLine = v => {
    c.beginPath();
    for (let i=0;i<=n;i++) {
      const u=i/n;
      const delta=v*depth*(.24+.19*sin(6.4*u+q*8.8+v*.88)+.08*cos(12*u-q*8-v));
      c.lineTo(w*u,edge[i]+delta);
    }
  };
  // Each contour fans outward from the crest according to local curvature.
  for (let i=-19;i<=23;i++) {
    if (!i) continue;
    const v=i/23;
    longLine(v);
    c.lineWidth=(.64+.3*cos(v*12))*width;
    c.globalAlpha=alpha*(.16+.56*(1-abs(v))**2);
    c.strokeStyle=i<0?'#48ffa4':light?'#00775d':'#43dcdd';
    c.stroke();
  }
  longLine(0);
  const glint=c.createLinearGradient(0,0,w,0);
  for (let i=0;i<=24;i++){
    const u=i/24;
    const crest=(.5+.5*cos(u*11-q*7.2))**2;
    glint.addColorStop(u,crest>.62?'#faffca':crest>.29?'#9affce':'#40f6cc');
  }
  c.strokeStyle=glint;
  for (const [weight,power] of [[26,.045],[11,.09],[4.8,.21],[1.65,1]]) {
    c.lineWidth=width*weight;
    c.globalAlpha=alpha*power;
    c.stroke();
  }
  c.restore();
}
