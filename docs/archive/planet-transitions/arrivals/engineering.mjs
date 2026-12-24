// Reversible scenes. The only time input is the normalized progress from the studio.
const { PI, sin, cos, sqrt, hypot, min, max, abs, floor, round } = Math;
const TAU = 2 * PI;
const mix = (a, b, u) => a + (b - a) * u;
const clamp = x => min(1, max(0, x));
function ease(a, b, x) {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
}
function seed(n) {
  return () => (n = n * 16807 % 2147483647) / 2147483647;
}
function glow(c, x, y, r, color, alpha) {
  if (r <= 0 || alpha <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(.32, color + '82');
  g.addColorStop(1, color + '00');
  c.globalAlpha = alpha;
  c.fillStyle = g;
  c.fillRect(x-r, y-r, 2*r, 2*r);
}

const firefly = ['#1b7f6a','#e4ff66','#80fa48','#16db76','#00a584','#245c50'];

// Store actual B3/S23 generations, including the one-step Firefly afterglow.
// An expanding ring of cells is sampled from this time-addressable board.
function colony(w, h, planet) {
  const rand = seed(37011);
  const pitch = max(w < 550 ? 7 : 9, sqrt(w*h/48000));
  const nx = round(w/pitch), ny = round(h/pitch);
  const dx = w/nx, dy = h/ny, n = nx*ny;
  const steps = [Uint8Array.from({length:n}, () => +(rand() < .325))];
  const noise = Float32Array.from({length:n}, () => rand());
  const arrival = new Float32Array(n);
  for (let y=0; y<ny; y++) {
    for (let x=0; x<nx; x++) {
      const a = dx*(x+.5) - planet.x, b = dy*(y+.5) - planet.y;
      const d = hypot(a,b);
      const angle = Math.atan2(b,a);
      // Three asymmetric lobes let the front curl around the seeded clusters.
      const ripple = 1 + .057*sin(3*angle + d*.009) + .038*cos(6*angle - d*.0045);
      arrival[y*nx+x] = d*ripple + pitch*(.93*sin(y*.32 + x*.41) +
        .84*sin(x*.077-y*.57) + .49*cos(y*.93-x*.88) + (rand()-.5)*2.8);
    }
  }
  function at(index) {
    while (steps.length <= index) {
      const prev = steps[steps.length-1], next = new Uint8Array(n);
      for (let y=0; y<ny; y++) {
        const row = y*nx, top = ((y+ny-1)%ny)*nx, bottom = ((y+1)%ny)*nx;
        for (let x=0; x<nx; x++) {
          const left = x === 0 ? nx-1 : x-1, right = (x+1)%nx;
          const count =
            (prev[top+left]%5>0)+(prev[top+x]%5>0)+(prev[top+right]%5>0)+
            (prev[row+left]%5>0)+(prev[row+right]%5>0)+
            (prev[bottom+left]%5>0)+(prev[bottom+x]%5>0)+(prev[bottom+right]%5>0);
          const k=row+x, age=prev[k]%5;
          next[k] = count===3 || (count===2 && age) ? min(age+1,4) : age ? 5 : 0;
        }
      }
      steps.push(next);
    }
    return steps[index];
  }
  return {nx, ny, dx, dy, pitch, noise, arrival, at};
}

// Walk out and back along both stepped sides. One continuous polygon cuts
// the real page; the cell field breaks up the silhouette along its boundary.
function growthContour(board, radius) {
  const { nx, ny, dx, dy, arrival } = board;
  const a = [], b = [];
  for (let y=0; y<ny; y++) {
    const i=y*nx;
    let left=0, right=nx-1;
    while (left < nx && arrival[i+left] > radius) left++;
    if (left === nx) continue;
    while (right > left && arrival[i+right] > radius) right--;
    const x0 = round(dx*left), x1 = round(dx*(right+1));
    const y0 = round(y*dy), y1 = round((y+1)*dy);
    a.push(x0+'px '+y0+'px',x0+'px '+y1+'px');
    b.push(x1+'px '+y0+'px',x1+'px '+y1+'px');
  }
  if (!a.length) return 'inset(100% 0 0 0)';
  return 'polygon('+a.concat(b.reverse()).join(',')+')';
}

export function genesis(s) {
  const {ctx:c, w, h, planet, p, color, home, dest} = s;
  const {x,y,r} = planet;
  const board = s.cache.colony ??= colony(w,h,planet);
  const {nx,ny,pitch,dx,dy,arrival,noise,at} = board;
  const far = hypot(max(w-x,x),max(h-y,y));
  const expand = ease(.095, .995, p);
  const radius = mix(-pitch*2, far*1.12+pitch*5, expand);
  const pulse = ease(.005,.14,p)*(1-ease(.79,.965,p));
  const size = r*(1+.28*ease(0,.105,p))*(1-.7*ease(.13,.29,p));
  home.style.opacity = 1-ease(.2,.975,p);
  dest.style.opacity = ease(.12,.245,p);
  dest.style.transformOrigin = x+'px '+y+'px';
  const scale = 1+.08*(1-ease(.16,.85,p));
  dest.style.transform = 'scale('+scale+')';
  // Clip coordinates compensate for scaling so the page and wave stay locked.
  if (p < .985) {
    dest.style.clipPath = growthContour(board, radius/scale);
  }
  if (p < .29) {
    glow(c,x,y,r*2.3,color,pulse*.55);
    c.globalAlpha = 1;
    s.globe(x,y,size,1-ease(.115,.29,p),.45*ease(.03,.31,p));
    glow(c,x,y,r*1.25,'#efffc8',.84*ease(.06,.16,p)*(1-ease(.16,.26,p)));
  }
  if (!pulse) return;
  const band = min(23,max(9,hypot(w,h)/pitch*.122))*pitch;
  const t = 2+p*31, u = floor(t), blend = ease(.25,.95,t-u);
  const current = at(u), next = at(u+1);
  // Glow underneath the edge, with a bright crest only three cells wide.
  const inner = max(0,radius-band*.73), outer = max(1,radius+band);
  const rim = c.createRadialGradient(x,y,inner,x,y,outer);
  const mid = clamp((radius-inner)/(outer-inner));
  rim.addColorStop(0,'#00453200');
  rim.addColorStop(mid*.64,'#00372446');
  rim.addColorStop(mid,'#02884b99');
  rim.addColorStop(mid+.09,color+'61');
  rim.addColorStop(1,'#33ffad00');
  c.globalAlpha = pulse;
  c.fillStyle = rim; c.fillRect(0,0,w,h);
  for (let j=0; j<ny; j++) {
    const py=(j+.5)*dy;
    if (abs(py-y)>max(0,radius)*1.12+band*1.7) continue;
    for (let i=0; i<nx; i++) {
      const k=j*nx+i;
      const d=(arrival[k]-radius)/band;
      if (d<-.8 || d>1.55) continue;
      const rnd=noise[k];
      const crest = 1-ease(.012,.16,abs(d-rnd*.04));
      const falloff = ease(-.78,-.08,d)*(1-ease(.15,1.45,d));
      const age = blend > rnd ? next[k] : current[k];
      const intensity = mix(+!!current[k],+!!next[k],blend);
      const level = max(.13*falloff,falloff*intensity,crest*(.45+rnd*.55));
      const px=(i+.5)*dx;
      const side = pitch * (.25+.64*sqrt(level)) * (.9+.1*rnd);
      c.globalAlpha = pulse*level;
      c.fillStyle = crest>.69 && rnd>.45 ? (rnd>.81 ? '#f3ffca' : color) : firefly[age];
      c.fillRect(px-side/2,py-side/2,side,side);
      if (level > .56 && age === 1 && rnd>.58) {
        c.globalAlpha = .12*level*pulse;
        c.fillRect(px-side,py-side,2*side,2*side);
      }
    }
  }
}

// Coastlines in degrees, from the Stardust globe's simplified Earth texture.
const land = [
  [
    -17, 16, -6, 35, 11, 37, 33, 31, 43, 12, 52, 11, 42, -3, 37, -19, 28, -33, 17, -35, 10, -15, 12, -4, 7, 5,
    -7, 5,
  ],
  [44, -14, 51, -11, 46, -25, 42, -22],
  [
    -10, 36, -9, 44, -3, 44, -5, 48, 7, 54, 14, 53, 10, 59, 5, 58, 12, 68, 29, 71, 34, 65, 44, 68, 54, 67, 64,
    73, 80, 72, 109, 76, 137, 70, 165, 67, 179, 59, 159, 60, 156, 51, 138, 55, 128, 43, 132, 38, 121, 32, 111,
    22, 105, 21, 108, 10, 100, 14, 103, 3, 96, 13, 93, 22, 87, 22, 79, 7, 71, 20, 63, 25, 54, 26, 57, 18, 44,
    11, 35, 31, 29, 39, 23, 36, 17, 44, 16, 38, 8, 44, 3, 39,
  ],
  [-8, 51, -5, 58, 1, 52],
  [-11, 51, -9, 56, -6, 53],
  [130, 31, 145, 45, 139, 35],
  [
    -81, 8, -71, 13, -61, 9, -48, 0, -35, -7, -44, -23, -54, -30, -59, -42, -68, -55, -74, -42, -71, -19, -82,
    -5,
  ],
  [
    -168, 69, -138, 71, -123, 68, -105, 73, -76, 70, -80, 55, -61, 54, -54, 47, -75, 38, -81, 25, -86, 30,
    -98, 26, -95, 19, -86, 20, -82, 9, -88, 13, -103, 19, -120, 34, -125, 51, -144, 61, -161, 57, -155, 63,
  ],
  [-55, 60, -69, 78, -22, 84, -17, 70, -37, 65],
  [114, -21, 130, -11, 138, -17, 144, -11, 153, -27, 148, -38, 130, -32, 115, -35],
  [97, 5, 111, -7, 104, -6],
  [109, 1, 118, 7, 119, -3, 112, -4],
  [131, -2, 145, -5, 151, -11, 138, -8],
];
function isLand(lon, lat) {
  const x = (lon * 180) / PI,
    y = (-lat * 180) / PI;
  if (y < -72 + 4 * sin(5 * lon)) return true;
  for (const p of land) {
    let inside = false;
    for (let j = p.length - 2, k = 0; k < p.length; j = k, k += 2) {
      if (
        p[j + 1] > y !== p[k + 1] > y &&
        x < ((p[k] - p[j]) * (y - p[j + 1])) / (p[k + 1] - p[j + 1]) + p[j]
      )
        inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

// Sample a geodetic surface once, then project the same points for every frame.
// Keep the characteristic geographic or cloud-belt pattern of each planet.
function surface(key) {
  const dots = [], rand = seed(658642);
  for (let i=0; i<(key==='earth' ? 17600 : 13400); i++) {
    const a=(rand()-.5)*TAU, b=Math.asin(rand()*2-1);
    const d=b+.035*sin(5*a+8*b)+.018*cos(9*a-4*b);
    let strength;
    if (key==='earth') strength=isLand(a,b) ? .9 : .025;
    else {
      const dy=b-.23, dx=a+(key==='neptune' ? -.27 : .61);
      const eye=hypot(dx,dy*1.7);
      const freq=key==='saturn' ? 11 : key==='jupiter' ? 15 : 8;
      const jet=cos(freq*d+.6)+.45*cos(28*d);
      strength = eye<.36 && key!=='saturn'
        ? (eye<.18 ? .025 : .69+.25*cos(38*eye))
        : max(.02,.13+jet*.4);
    }
    if (rand() < strength) dots.push([a,b,rand()]);
  }
  return dots;
}
const chartPoints = Object.create(null);
const axis = {
  neptune:[.24,.3], saturn:[-.38,-.29], earth:[-.31,-.18], jupiter:[.12,-.21]
};
const fold = a => a - TAU * floor((a+PI) / TAU);
function inkLine(c, x1, y1, x2, y2) {
  c.moveTo(x1,y1);
  c.lineTo(x2,y2);
}

// The projection eases from an orthographic globe to a plate carrée map.
// Level the poles before unfurling, then straighten the longitude lines.
function projection(cx,cy,r,tilt,pitch,open,w,h) {
  const cp=cos(pitch), sp=sin(pitch), ct=cos(tilt), st=sin(tilt);
  const R = r*(1-open);
  const X = (w*.5+2)*open/PI, Y = (h+4)*open/PI;
  return (a,b) => {
    const row=cos(b), u=row*sin(a), v=sin(b), d=row*cos(a);
    const y=v*cp-d*sp, z=d*cp+v*sp;
    return [cx+R*(u*ct-y*st)+a*X,cy+R*(u*st+y*ct)+b*Y,z];
  };
}
function silhouette(project,cx,cy) {
  const left=[], right=[];
  // Once level, each parallel has continuous coverage between its extrema.
  // Solve x' = R cos(longitude) + X = 0, including the two page margins.
  for(let j=0; j<=52; j++) {
    const b=(j/52-.5)*PI;
    const [xe,y]=project(PI,b), [xq]=project(PI/2,b);
    const X = (xe-cx)/PI, R = xq-cx-X*PI/2;
    const a=R>X ? Math.acos(-X/R) : PI;
    const x=max(xe,project(a,b)[0])-cx;
    left.push([cx-x,y]); right.push([cx+x,y]);
  }
  return left.concat(right.reverse());
}

function compass(c, x, y, r, color, alpha, turn, labels) {
  if(alpha<=0) return;
  c.save();
  c.translate(x,y);
  c.strokeStyle=color;
  c.lineWidth=.8;
  c.globalAlpha=alpha*.47;
  c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
  c.setLineDash([1,5]);
  c.beginPath();c.arc(0,0,r*1.057,0,TAU);c.stroke();
  c.setLineDash([]);
  c.rotate(turn);
  c.beginPath();
  for(let i=0;i<180;i++) {
    const a=TAU*i/180, l=i%15===0?.062:i%5===0?.039:.014;
    inkLine(c,r*cos(a),r*sin(a),(1+l)*r*cos(a),(1+l)*r*sin(a));
  }
  c.globalAlpha=.78*alpha;c.stroke();
  c.lineWidth=2;
  c.strokeStyle='#d1fff0';
  for(let j=0;j<4;j++) {
    c.beginPath();c.arc(0,0,r*1.08,j*PI/2-.08,j*PI/2+.08);c.stroke();
  }
  if (labels) {
    c.font='10px ui-monospace,monospace';
    c.textBaseline='middle';c.textAlign='center';
    c.fillStyle='#d2fff7';
    for(let j=0;j<12;j++) {
      const a=j*PI/6-PI/2;
      c.save();c.translate(r*1.145*cos(a),r*1.145*sin(a));c.rotate(-turn);
      c.fillText((j*30)+'°',0,0);
      c.restore();
    }
  }
  c.restore();
}

function graticule(c, project, yaw, open, color, alpha) {
  // Separate each exposed arc from the fainter reverse side of the mesh.
  // Two line weights keep the equator and principal meridian legible.
  const paths = Array.from({length:5},()=>new Path2D());
  const arc = (major, p0, p1) => {
    const back = p0[2]+p1[2]<0;
    const path = paths[back ? 0 : major];
    inkLine(path,p0[0],p0[1],p1[0],p1[1]);
  };
  for(let i=0;i<24;i++) {
    const a=fold(i*PI/12+yaw);
    let prev=project(a,-PI/2);
    for(let j=1;j<=48;j++){
      const pt=project(a, PI*(j/48-.5));
      arc(i===0 ? 3 : i%3===0 ? 2 : 1, prev,pt);
      prev=pt;
    }
  }
  for(let i=-6;i<=6;i++) {
    const b=PI*i/12;
    let prev=project(-PI,b);
    for(let j=1;j<=96;j++){
      const pt=project(TAU*(j/96-.5),b);
      arc(i===0 ? 4 : i%3===0 ? 2 : 1,prev,pt);
      prev=pt;
    }
  }
  c.lineCap='round';
  const widths=[.68,.67,.95,1.1,1.5];
  const opacity=[.16+.3*open,.53,.73,.97,.97];
  paths.forEach((path,i)=>{
    c.globalAlpha = opacity[i]*alpha;
    c.strokeStyle=i<3 ? color : '#ecfff6';
    c.lineWidth=widths[i];
    c.stroke(path);
  });
}

export function atlas(s) {
  const {ctx:c,p,w,h,key,planet,color,home,dest} = s;
  const short=min(w,h), focus=ease(.005,.362,p), open=ease(.43,.89,p);
  const ink=ease(.055,.28,p)*(1-ease(.63,.95,p));
  const flatten=ease(.245,.43,p);
  const x=mix(planet.x,w*.5,focus), y=mix(planet.y,h*.5,focus)-.048*short*sin(PI*focus);
  const r=mix(planet.r,short*.337,focus);
  const [tilt,pitch]=axis[key];
  const yaw=-1.33+1.33*ease(.035,.63,p);
  const project=projection(x,y,r,tilt*(1-flatten),pitch*(1-flatten),open,w,h);
  const dots=chartPoints[key] ??= surface(key);
  const alpha=ease(.085,.34,p)*(1-ease(.48,.89,p));
  const brass=ease(.12,.325,p)*(1-ease(.405,.61,p));
  home.style.opacity=1-.91*ease(.06,.355,p)-.09*ease(.36,.91,p);
  dest.style.opacity=ease(.443,.786,p);
  const scale=.8+.2*ease(.45,.875,p);
  let edge;
  if (p>.43 && p<.89) {
    edge=silhouette(project,x,y);
    dest.style.clipPath='polygon('+edge.map(([u,v])=>
       (x+(u-x)/scale).toFixed(1)+'px '+(y+(v-y)/scale).toFixed(1)+'px').join(',')+')';
    dest.style.transform='scale('+scale+')';
  }
  if (p>=.95) return;
  if(alpha>0) {
    glow(c,x,y,r*(2.65+open),'#085175',.61*alpha);
    glow(c,x,y,r*1.5,color,.25*alpha);
    c.globalAlpha=.83*alpha*(1-ease(.4,.56,p));
    c.fillStyle='#01131f';
    c.beginPath(); c.arc(x,y,r,0,TAU); c.fill();
  }
  c.globalAlpha=1;
  if (p<.4) s.globe(x,y,r,1-ease(.095,.375,p),.23*focus);
  if(!ink) return;
  c.save();
  // Stars become a stippled map. Draw grids over the dots so the sphere
  // retains a geometric silhouette even on a dark destination.
  const stipple=ink*(1-ease(.565,.79,p));
  c.fillStyle=color;
  for(const [a,b,t] of dots) {
    const [u,v,z]=project(fold(a+yaw),b);
    if(z<0 && !open) continue;
    const radius = (.9+t**2*1.75)*min(1.65,r/137);
    c.globalAlpha = (.57+.43*t)*(z<0?open:1)*stipple;
    c.fillRect(u-radius/2,v-radius/2,radius,radius);
  }
  if (key==='earth') {
    // Keep coastlines continuous at globe scale, breaking at the map seam.
    c.lineWidth=.83;
    c.strokeStyle='#abffcd';
    c.globalAlpha=stipple*.69;
    c.beginPath();
    for (const coast of land) {
      let prev;
      for(let j=0; j<=coast.length; j+=2) {
        const a=fold(coast[j%coast.length]*PI/180+yaw);
        const b=-coast[j%coast.length+1]*PI/180;
        const q=project(a,b);
        if (prev && abs(a-prev[3])<PI && ((prev[2]>0&&q[2]>0)||open>.5)) {
          inkLine(c,prev[0],prev[1],q[0],q[1]);
        }
        prev=[...q,a];
      }
    }
    c.stroke();
  }
  graticule(c,project,yaw,open,color,ink);
  if(!open) {
    const rim=c.createRadialGradient(x,y,r*.77,x,y,r*1.05);
    rim.addColorStop(0,color+'00'); rim.addColorStop(.78,color+'26');
    rim.addColorStop(.82,color+'4c'); rim.addColorStop(1,color+'00');
    c.fillStyle=rim; c.globalAlpha=.85*ink;
    c.fillRect(x-r*1.05,y-r*1.05,r*2.1,r*2.1);
    c.strokeStyle=color; c.globalAlpha=.82*ink; c.lineWidth=1.65;
    c.beginPath();c.arc(x,y,r,0,TAU);c.stroke();
    const scan=ease(.08,.5,p);
    const v=PI*(scan-.5), t=r*cos(v);
    glow(c,x,y+r*sin(v),r*.8,color,.23*brass);
    c.strokeStyle='#eefff4';c.globalAlpha=ink*.76;c.lineWidth=1.2;
    c.beginPath();inkLine(c,x-t,y+r*sin(v),x+t,y+r*sin(v));c.stroke();
  }
  compass(c,x,y,r*(1.116+.65*open),color,brass,.87*focus+.22*open,short>440);
  if(edge) {
    c.globalAlpha=ink;
    c.beginPath();
    for(const [u,v] of edge) c.lineTo(u,v);
    c.closePath();
    c.strokeStyle=color; c.lineWidth=1.5; c.stroke();
    c.strokeStyle='#eeffeb'; c.lineWidth=1.2;
    for(const i of [0,52,53,105]) {
      const [u,v]=edge[i], dx=u<x?1:-1,dy=v<y?1:-1;
      c.beginPath();
      inkLine(c,u-dx*5,v-dy*5,u+dx*16,v-dy*5);
      inkLine(c,u-dx*5,v-dy*5,u-dx*5,v+dy*16);
      c.stroke();
    }
  }
  c.restore();
}
