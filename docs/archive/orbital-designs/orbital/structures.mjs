import {evolve, plant} from '../../apps/web/src/scripts/life-rules.mjs';
import {firefly, updateAges} from '../../apps/web/src/scripts/life-colors.mjs';

// Orthographic worlds. Local +z faces the viewer, +y points down.
const { PI, sin, cos, abs, atan2, sqrt, floor } = Math;
const TAU = PI * 2;
const worlds = [
  { tilt: .24, pitch: .30, rate: .23, zero: -.2, ink: ['#020e1c','#063a58','#087399','#00aec6','#1be4e4','#90fff0','#ebfffa'] },
  { tilt: -.38, pitch: -.29, rate: .19, zero: -.6, ink: ['#101407','#383c0b','#737921','#a4c32a','#ccec50','#f3ff9b','#ffffe1'] },
  { tilt: -.31, pitch: -.18, rate: .26, zero: -.12, ink: ['#021b19','#04423d','#008465','#11be66','#5af978','#bcff83','#f2ffd8'] },
  { tilt: .12, pitch: -.21, rate: .28, zero: .25, ink: ['#071a12','#12473c','#209278','#61c794','#a1fcaa','#ffda87','#fffede'] },
];

function seed(n) {
  return () => (n = n * 16807 % 2147483647) / 2147483647;
}
function gradient(c, x, y, r, ...stops) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (let i=0;i<stops.length;i+=2) g.addColorStop(stops[i], stops[i+1]);
  return g;
}
function disc(c, x, y, r, color) {
  c.fillStyle=color;
  c.beginPath(); c.arc(x,y,r,0,TAU); c.fill();
}
function stroke(c, color, line) {
  c.lineWidth=line; c.strokeStyle=color; c.stroke();
}
function ellipse(c, rx, ry, color, line, start=0, end=TAU) {
  c.beginPath(); c.ellipse(0,0,rx,ry,0,start,end); stroke(c,color,line);
}
function halo(c, r, color, amount) {
  const bound=r*1.43;
  disc(c,0,0,bound,gradient(c,0,0,bound,0,color+amount,.68,color+amount,1,color+'00'));
}

// Simplified land outlines in degrees, used only while building the texture caches.
const land = [
  [-17,16,-6,35,11,37,33,31,43,12,52,11,42,-3,37,-19,28,-33,17,-35,10,-15,12,-4,7,5,-7,5],
  [44,-14,51,-11,46,-25,42,-22],
  [-10,36,-9,44,-3,44,-5,48,7,54,14,53,10,59,5,58,12,68,29,71,34,65,44,68,54,67,64,73,80,72,109,76,137,70,165,67,179,59,159,60,156,51,138,55,128,43,132,38,121,32,111,22,105,21,108,10,100,14,103,3,96,13,93,22,87,22,79,7,71,20,63,25,54,26,57,18,44,11,35,31,29,39,23,36,17,44,16,38,8,44,3,39],
  [-8,51,-5,58,1,52],[-11,51,-9,56,-6,53],[130,31,145,45,139,35],
  [-81,8,-71,13,-61,9,-48,0,-35,-7,-44,-23,-54,-30,-59,-42,-68,-55,-74,-42,-71,-19,-82,-5],
  [-168,69,-138,71,-123,68,-105,73,-76,70,-80,55,-61,54,-54,47,-75,38,-81,25,-86,30,-98,26,-95,19,-86,20,-82,9,-88,13,-103,19,-120,34,-125,51,-144,61,-161,57,-155,63],
  [-55,60,-69,78,-22,84,-17,70,-37,65],
  [114,-21,130,-11,138,-17,144,-11,153,-27,148,-38,130,-32,115,-35],
  [97,5,111,-7,104,-6],[109,1,118,7,119,-3,112,-4],[131,-2,145,-5,151,-11,138,-8]
];
function isLand(lon, lat) {
  const x=lon*180/PI, y=-lat*180/PI;
  if (y < -72+4*sin(5*lon)) return true;
  for (const p of land) {
    let inside=false;
    for (let j=p.length-2, k=0;k<p.length;j=k,k+=2) {
      if ((p[j+1]>y)!==(p[k+1]>y) && x<(p[k]-p[j])*(y-p[j+1])/(p[k+1]-p[j+1])+p[j]) inside=!inside;
    }
    if (inside) return true;
  }
  return false;
}
function strata(i, lon, lat) {
  if (i===2) return isLand(lon,lat) ? .95 : .09;
  const x=lon+(i===3 ? .61 : -.27), y=lat-.26;
  const eye=sqrt(x*x+3*y*y);
  if (i!==1 && eye<.39) return eye<.19 ? .05 : .73+.26*cos(39*eye);
  const d=lat+.03*sin(5*lon+lat*8)+.02*cos(9*lon-4*lat);
  if (i===0) return .38+.32*cos(8*d+.9)+.18*cos(19*d-.9);
  if (i===1) return .44+.27*cos(10*lat)+.20*cos(24*lat);
  return .49+.35*sin(14*d-1)+.15*cos(32*d+lon*2);
}

function shell(c, ink, r, lit, light) {
  halo(c,r,light?ink[2]:ink[3],light?'24':'3b');
  const x=cos(lit)*r, y=sin(lit)*r;
  disc(c,0,0,r,gradient(c,x,y,r*2,0,ink[2],.46,ink[0],.9,'#000608',1,ink[1]));
}
function outline(c,r,ink,lit,light) {
  const x=cos(lit)*r, y=sin(lit)*r;
  const edge=c.createLinearGradient(-x,-y,x,y);
  edge.addColorStop(0,ink[2]); edge.addColorStop(.7,ink[4]); edge.addColorStop(1,ink[6]);
  if(light) ellipse(c,r+.75,r+.75,ink[1],1.25);
  ellipse(c,r,r,edge,1.3);
}

// The map is a set of raised, inset tiles. Rotate each point with two
// multiply-adds for longitude, then tip the whole world around its equator.
function project(lon, lat, r) {
  return [r*cos(lat)*sin(lon),r*sin(lat),r*cos(lat)*cos(lon)];
}
function gridCache(i) {
  const rnd=seed(6500+i);
  const tiles=[], lines=[];
  const board=new Uint8Array(48*22);
  const d=PI/24;
  for(let a=-24;a<24;a++) for(let b=-11;b<11;b++) {
    const u=d*(a+.5), v=d*(b+.5);
    const s=strata(i,u,v), sample=rnd();
    const ocean=i===2 && s<.48;
    const visible=ocean ? sample<=.17 : s>=.48 && sample>=s*.12;
    const g=d*(ocean && visible ? .23 : .41);
    const tone=visible ? (s<.48 ? 2 : Math.min(6, floor(1.8+s*2.7+sample*1.7))) : 0;
    tiles.push({tone,idx:(b+11)*48+a+24,corners:
      [project(u-g,v-g,50),project(u+g,v-g,50),project(u+g,v+g,50),project(u-g,v+g,50)]});
  }
  for(let a=0;a<16;a++)
    lines.push(Array.from({length:49},(_,j)=>project(3*d*a,d*j/2-PI/2,50)));
  for(let b=-3;b<4;b++)
    lines.push(Array.from({length:97},(_,j)=>project(d*j/2,3*d*b,50)));
  for(let j=0;j<11;j++)plant(board,48,22,floor(rnd()*48),floor(rnd()*22),j);
  return {tiles,lines,board,ages:board.slice(),gen:0};
}
const maps=[];
// Each rotating globe is a wrapped Conway field on the same beat as the page.
// A separate cache keeps opening the gallery from advancing the main scene.
const samples=[];
function ringGrid(c, w, t, front, light) {
  const a=front?0:PI, b=a+PI, ink=w.ink;
  const tone=light?ink[2]:ink[4];
  ellipse(c,69,-69*sin(w.pitch),ink[0],7,a,b);
  for (const r of [64,67,71,75]) ellipse(c,r,-r*sin(w.pitch),tone,r===71?1.6:.75,a,b);
  for(let j=0;j<10;j++) {
    const f=(j*PI/10+t*.23)%PI+a;
    disc(c,68*cos(f),-68*sin(f)*sin(w.pitch),1.55,ink[5]);
  }
}
export function atlas(c,i,t,light,lit) {
  const w=worlds[i], {ink,pitch,tilt}=w;
  const worldsCache=c.canvas.width===180?samples:maps;
  const map=worldsCache[i]??=gridCache(i);
  const {tiles,lines,ages}=map;
  const gen=floor(t/.26);
  if (gen-map.gen>20) map.gen=gen-12;
  while(map.gen<gen){
    const next=evolve(map.board,48,22);
    if(++map.gen%12===0)plant(next,48,22,map.gen*7%47,map.gen*11%19,i+map.gen/12);
    updateAges(ages,map.board,next);
    map.board=next;
  }
  const a=w.zero+t*w.rate, ca=cos(a), sa=sin(a), co=cos(pitch), si=sin(pitch);
  c.save(); c.rotate(tilt); lit-=tilt;
  if(i===1) { ringGrid(c,w,t,false,light); c.scale(.86,.86); }
  shell(c,ink,50,lit,light);
  for(const back of [true,false]) {
    c.beginPath();
    for (const line of lines) {
      let run=false;
      for (const p of line) {
        const depth=p[2]*ca-p[0]*sa;
        if ((depth*co+p[1]*si<0)!==back) {run=false;continue;}
        const x=p[0]*ca+p[2]*sa, y=p[1]*co-depth*si;
        if (run) c.lineTo(x,y); else c.moveTo(x,y);
        run=true;
      }
    }
    stroke(c,ink[4]+(back?'27':'c8'),back ? .62 : 1);
  }
  for(const {corners,tone,idx} of tiles) {
    if(!tone&&!ages[idx])continue;
    const p=corners[0];
    if ((p[2]*ca-p[0]*sa)*co+p[1]*si<0) continue;
    c.beginPath();
    for(const q of corners) c.lineTo(q[0]*ca+q[2]*sa,q[1]*co-(q[2]*ca-q[0]*sa)*si);
    c.fillStyle=ages[idx]?firefly.dark[ages[idx]-1]:ink[tone]; c.fill();
  }
  outline(c,50,ink,lit,light);
  if(i===1){c.scale(1/.86,1/.86);ringGrid(c,w,t,true,light);}
  c.restore();
}

// Dense belt populations and sparser high-altitude particles. The cloud
// rotates as a rigid sphere while the detached outer particles rotate faster.
const clouds=[];
const count=2570;
// Reused for all four planets, sorted by tone to avoid thousands of
// canvas color changes per frame. Each point occupies a triple.
const pointsByTone=Array.from({length:7},()=>new Float32Array(3*count));
const lengths=new Uint16Array(7);
function cloudCache(i) {
  const rand=seed(4209+37*i), layers=[[],[]];
  for(let n=0;n<count;n++){
    let lon=TAU*(rand()-.5), lat=Math.asin(rand()*2-1);
    let tone=(i===2 ? .58 : .14)+3.25*strata(i,lon,lat)+rand()*1.65;
    // Condense a fraction of the grains into the atmospheric currents.
    if (i!==2 && n<420) {
      if (i===3 && n<115) {
        lat=.26+.122*sin(lon);
        lon=-.61+.23*cos(lon);
      } else if (i===0) lat=(n%2 ? -.67 : .13)+.04*sin(3*lon);
      else if (i===1) lat=(n%4-1.5)*.34;
      else lat=(n%3-1)*.46-.08+.04*sin(6*lon);
      lat+=(rand()-.5)*.09;
      tone=4+rand()*1.8;
    }
    const air=rand()<.085;
    const r=air?51+12*rand()**2:48+2*rand();
    const v=project(lon,lat,r);
    layers[+air].push([...v,tone,.82+rand()**2*2.31]);
  }
  if(i===1) {
    const rings=[];
    for(let j=0;j<680;j++) {
      const a=rand()*TAU, r=rand()<.69?54+11*rand():68+7*rand();
      rings.push([cos(a)*r,0,sin(a)*r,3.1+2.9*rand(),.65+rand()*1.45]);
    }
    layers.push(rings);
  }
  return layers;
}
export function swarm(c,i,t,light,lit){
  const w=worlds[i], {ink,pitch,tilt}=w;
  const layers=clouds[i]??=cloudCache(i);
  const co=cos(pitch), si=sin(pitch);
  c.save(); c.rotate(tilt); lit-=tilt;
  const scale=i===1 ? .83 : 1, r=50*scale;
  const lx=cos(lit),ly=sin(lit);
  halo(c,r,light?ink[2]:ink[3],'32');
  disc(c,0,0,r,gradient(c,0,0,r,0,ink[0],.67,ink[0],.88,ink[1],1,ink[2]));
  for(let k=0;k<layers.length;k++) {
    const a=w.zero+t*w.rate*(1+.31*k), ca=cos(a),sa=sin(a);
    const factor=k===2?1:scale, points=layers[k];
    lengths.fill(0);
    for(let j=0;j<points.length;j++) {
      const p=points[j], d=p[2]*ca-p[0]*sa;
      const z=d*co+p[1]*si;
      if(!k && z<0) continue;
      const x=(p[0]*ca+p[2]*sa)*factor, y=(p[1]*co-d*si)*factor;
      const gap=x*x+y*y-r*r;
      if(k && z<0 && gap<0) continue;
      const tone=Math.max(1,Math.min(light && gap>0?3:6,
        floor(p[3]+(x*lx+y*ly)*.025+(abs(z)<16?1.5:.2))));
      const size=p[4]*(k===1 ? .62 : 1);
      const bucket=pointsByTone[tone], offset=lengths[tone];
      bucket[offset]=x-size*.5;
      bucket[offset+1]=y-size*.5;
      bucket[offset+2]=size;
      lengths[tone]+=3;
    }
    for(let tone=1;tone<7;tone++) {
      const bucket=pointsByTone[tone];
      c.fillStyle=ink[tone];
      for(let j=0;j<lengths[tone];j+=3){
        c.fillRect(bucket[j],bucket[j+1],bucket[j+2],bucket[j+2]);
      }
    }
  }
  c.restore();
}

// Nested, precessing armillary hoops. Paint their far arcs before the
// luminous core and the near arcs afterwards. Each hoop carries a moon.
function hoop(c, ink, r, ratio, az, time, front) {
  const start=front?0:PI, end=start+PI, b=r*ratio;
  c.save(); c.rotate(az);
  const metal=c.createLinearGradient(-r,0,r,0);
  metal.addColorStop(0,ink[3]); metal.addColorStop(.3,ink[6]);
  metal.addColorStop(.6,ink[4]); metal.addColorStop(.85,ink[1]); metal.addColorStop(1,ink[4]);
  ellipse(c,r,b,ink[0],3.4,start,end);
  ellipse(c,r,b,front?metal:ink[2],1.9,start,end);
  ellipse(c,r-2,b*.95,front?ink[4]:ink[1],.67,start,end);
  if ((sin(time)>0)===front) {
    const x=cos(time)*r,y=sin(time)*b;
    disc(c,x,y,4.9,ink[0]);
    disc(c,x,y,3.8,gradient(c,x-1,y-1,5,0,ink[6],.4,ink[4],1,ink[1]));
  }
  c.restore();
}
function mechanism(c,r,ink,t,lit,light) {
  halo(c,r,light?ink[2]:ink[3],'29');
  disc(c,0,0,r,gradient(c,0,0,r,0,ink[1],.64,ink[0],.93,'#000a08',1,ink[1]));
  outline(c,r,ink,lit,light);
  c.save();c.rotate(t);
  for(let j=0;j<60;j++) {
    const long=j%5===0;
    c.fillStyle=long?ink[5]:ink[3]; c.fillRect(-.55,r-1,1.1,long?-6:-2.5);
    c.rotate(TAU/60);
  }
  for(let j=0;j<4;j++) {
    ellipse(c,r+3.2,r+3.2,light?ink[2]:ink[4],1.5,.38,1.12);
    c.rotate(PI/2);
  }
  c.restore();
}
export function orrery(c,i,t,light,lit) {
  const {ink,tilt}=worlds[i];
  const r=i===1?42:49;
  const spin=t*.19+i*.9;
  c.save();c.rotate(tilt);lit-=tilt;
  mechanism(c,r,ink,t*.056,lit,light);
  const gears=[
    [r*.94,.34+.19*sin(spin),spin,1.8+t*.51],
    [r*.84,.34+.18*cos(spin*.68),1.9-spin*.51,3.6+t*.59],
    [r*.73,.61+.24*cos(spin),.2+spin*.73,.6+t*.72],
    [r*.60,.39+.24*sin(spin*.7),-1.1-spin,.1-t*.95],
  ];
  if(i===1) gears.push([73,.3,0,2.7+t*.31]);
  for(const gear of gears) hoop(c,ink,...gear,false);
  const s=r*[.36,.38,.41,.45][i];
  const x=s*cos(lit), y=s*sin(lit);
  disc(c,0,0,s*1.8,gradient(c,0,0,s*1.8,0,ink[5],.53,ink[4]+'a3',1,ink[4]+'00'));
  disc(c,0,0,s,gradient(c,x*.54,y*.54,s*1.64,0,ink[6],.15,ink[5],.45,ink[4],.74,ink[2],.94,ink[0],1,ink[1]));
  ellipse(c,s,s,ink[5],.95);
  for(const gear of gears) hoop(c,ink,...gear,true);
  c.restore();
}
