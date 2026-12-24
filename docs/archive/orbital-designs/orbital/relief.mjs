// Each world has an equirectangular map. Rotating longitude moves the land
// and city lights while the light source remains at the center of the orbit.
const TAU = Math.PI*2;
const clamp = x => Math.max(0, Math.min(1, x));
const lerp = (a,b,x) => a+(b-a)*x;
const ease = x => x*x*(3-2*x);
const W=384, H=W/2;
const roll = [-.3,-.33,.34,.16];
const speed = [.026,.033,.022,.044];
const fields = [];
function noiseSource(state) {
  return () => {
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  };
}
const random = noiseSource(117);
const atlas = Float32Array.from({length:256*256},()=>random()-.5);

// Smooth noise, periodic in longitude so the seam never shows.
function noise(u,v,n) {
  const x=u*n,y=v*n;
  const X=Math.floor(x),Y=Math.floor(y), f=ease(x-X), g=ease(y-Y);
  const l=(X+n)%n, r=(l+1)%n, top=(Y&255)*256, bot=((Y+1)&255)*256;
  return lerp(lerp(atlas[top+l],atlas[top+r],f),lerp(atlas[bot+l],atlas[bot+r],f),g);
}

function continents() {
  const [,ctx]=buffer(W,H);
  ctx.fillStyle="#fff";
  const coastline=[
    // Atlantic and Indian oceans, centered on Africa
    [-17,16,-13,32,-4,36,15,32,31,30,42,12,50,11,42,-3,39,-16,27,-34,16,-34,11,-18,8,4,0,6,-11,5],
    [35,31,29,39,18,42,26,36,12,43,19,38,5,43,-10,36,-9,43,4,46,-3,53,18,55,4,60,23,71,35,66,61,71,70,66,106,77,145,71,165,64,180,64,159,55,143,49,127,41,121,22,107,17,104,3,95,15,89,22,77,7,71,23,53,27,57,20,44,13],
    [-167,67,-146,71,-131,68,-119,74,-90,73,-78,65,-82,50,-56,54,-76,39,-81,26,-87,30,-98,24,-89,19,-78,8,-94,15,-111,22,-126,43,-134,56,-149,59,-161,56],
    [-81,8,-68,12,-54,5,-34,-5,-41,-20,-57,-34,-69,-54,-77,-43,-71,-19,-82,-5],
    [-54,59,-72,77,-55,83,-25,83,-18,72,-44,63],
    [112,-25,126,-14,137,-12,143,-17,145,-10,154,-26,144,-39,132,-33,115,-36],
    [95,5,108,-5,122,-9,114,-10,103,-7],[108,3,120,8,117,-4,109,-3],[131,-2,146,-6,147,-10,136,-6],
    [45,-23,48,-13,50,-17,47,-25],[-4,51,-6,58,0,52],[132,33,144,43,140,37],
  ];
  for (const path of coastline) {
    ctx.beginPath();
    for(let j=0;j<path.length;j+=2) ctx.lineTo(W*(.5+(path[j]-16)/360),H*(.5-path[j+1]/180));
    ctx.fill();
  }
  return ctx.getImageData(0,0,W,H).data;
}

function terrain(i) {
  if(fields[i]) return fields[i];
  const dots=noiseSource(482*i+650);
  const earth=i===2 && continents();
  const relief=new Float32Array(W*H), iso=relief.slice(), cloud=relief.slice(), lights=relief.slice(), eye=relief.slice();
  for(let y=0;y<H;y++) for(let x=0;x<W;x++) {
    const idx=y*W+x, u=x/W, v=y/H;
    const a=noise(u,v*.55+i,8), b=noise(u,v*.55+i,21), c=noise(u,v*.55+i,54);
    const h=a*.63+b*.31+c*.15;
    const wind=v+.11*h;
    const bands=noise(u,wind*4+i,14)+.6*noise(u,wind*9+i,20);
    const thin=noise(u,wind*5,28);
    cloud[idx]=clamp(bands*.9+thin*.7+.10);
    const sparkle=dots();
    lights[idx]=clamp((sparkle-.88)*10)*(1.4+1.8*b);
    if(i===2) {
      const xx=Math.floor(x+12*b+7*c+W)%W, yy=Math.max(0,Math.min(H-1,Math.floor(y+10*c+6*a)));
      const land=earth[(xx+yy*W)*4+3] > 120;
      relief[idx]=clamp((land ? .76 : .21)+h*.66+.13*b);
      iso[idx]=noise(u,.5*v,5)*5.8+3*a+1.7*b+.22*c;
    } else {
      const d=Math.hypot((u-(i===0 ? .57 : .55))/.053,(v-(i===0 ? .48 : .565))/.056);
      const flow=i===1?v+.012*a:wind+.014*b;
      const stripe=1.9*Math.sin(flow*29)+Math.cos(flow*76)+.48*Math.sin(flow*145)+.32*Math.cos(flow*240);
      const storm=i===1?0:clamp(2.2-1.4*d+.28*b);
      const curl=storm*Math.cos(d*5+2*h);
      if (i===1) {
        relief[idx]=.47+.077*stripe+.3*bands+.1*thin;
        iso[idx]=v*13+.8*h+.2*bands;
      } else if(i===3) {
        relief[idx]=lerp(.46+.119*stripe+.27*bands+.1*thin,.75-.45*curl,storm);
        iso[idx]=flow*10+1.3*h+.27*bands+1.6*curl;
        eye[idx]=clamp(2.7-d*3+.2*b);
      } else {
        relief[idx]=.45+.35*a+.28*bands+.1*thin+.065*stripe+.42*curl;
        iso[idx]=noise(u,.43*v+1.8,5)*4+2*a+1.1*b+2*Math.sin(TAU*1.75*v+2*h)+curl;
      }
    }
  }
  return fields[i]={relief,iso,cloud,lights,eye};
}

function buffer(w,h=w) {
  const c=document.createElement("canvas");
  c.width=w;c.height=h;
  return [c,c.getContext("2d")];
}

const meshes=new Map();
function globe(i,n) {
  const key=i*1000+n;
  if(meshes.has(key)) return meshes.get(key);
  const [canvas,ctx]=buffer(n);
  const image=ctx.createImageData(n,n);
  const nx=new Float32Array(n*n),ny=nx.slice(),nz=nx.slice(),row=nx.slice(),col=nx.slice(),height=new Float32Array(n*n+n);
  const co=Math.cos(roll[i]),si=Math.sin(roll[i]);
  const tilt=i===2 ? .24 : .10;
  const cosTilt=Math.cos(tilt),sinTilt=Math.sin(tilt);
  const indices=[];
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const k=y*n+x;
    const a=(2*x+1)/n-1,b=(2*y+1)/n-1;
    const sq=1-a*a-b*b;
    if(sq<0) continue;
    indices.push(k);
    const z=Math.sqrt(sq), dx=a*co+b*si,dy=b*co-a*si;
    nx[k]=a; ny[k]=b; nz[k]=z;
    col[k]=W*(.5+Math.atan2(dx,z*cosTilt+dy*sinTilt)/TAU);
    row[k]=Math.min(H-1.001,H*(.5+Math.asin(dy*cosTilt-z*sinTilt)/Math.PI));
    image.data[k*4+3]=255;
  }
  const mesh={canvas,ctx,image,indices:Int32Array.from(indices),nx,ny,nz,row,col,height};
  meshes.set(key,mesh);
  return mesh;
}

const ramps=[
  ["#042531","#064f65","#087f95","#16b8b0","#37efd3","#acffee","#ebfff2"],
  ["#123329","#245840","#39895d","#8cc76a","#c5e87a","#e9ff9a","#ffffd5"],
  ["#032735","#005957","#008976","#09b87b","#53dc59","#b6f759","#eeffbe"],
  ["#0b2d2c","#06524c","#008673","#19b77f","#43e594","#a3fd88","#eaffb9"]
].map(r=>r.map(hex=>parseInt(hex.slice(1),16)));
const ocean=[0x021727,0x043841,0x00525e,0x046f7c,0x059797,0x0fb2af,0x49d5c8];
const spot=[0x513632,0x815443,0xc56034,0xe07739,0xff9851,0xffb560,0xffde79];

function halo(ctx,i,style,light,lit) {
  const g=ctx.createRadialGradient(0,0,47,0,0,style===2?75:68);
  const color=light?"0,142,99":i===0?"33,247,226":i===1?"185,252,80":"38,255,154";
  g.addColorStop(0,'rgba('+color+',.38)');
  g.addColorStop(.24,'rgba('+color+',.13)');
  g.addColorStop(1,'rgba('+color+',0)');
  ctx.save();ctx.fillStyle=g;
  if(style===2)ctx.translate(4*Math.cos(lit),4*Math.sin(lit));
  ctx.fillRect(-80,-80,160,160);
  ctx.restore();
}

function rings(ctx,front,style,light,t) {
  ctx.save(); ctx.rotate(roll[1]);
  const alpha=ctx.globalAlpha;
  const palette=light?["#106053","#3d9672","#369b71","#bdfa66"]:["#4dc590","#80ffc1","#c6ff6c","#eeffbd"];
  const start=front?0:Math.PI;
  const widths=style===1?[57,64,74,85]:[59,63,65,69,73,80,82,85];
  for(let k=0;k<widths.length;k++) {
    const r=widths[k];ctx.strokeStyle=palette[k%4];
    ctx.globalAlpha=alpha*(front ? .85 : .53);
    ctx.lineWidth=style===1 ? 1.35 : style===0 ? 2.65 : k%2===1 ? 1 : 2.5;
    if (style===0)ctx.setLineDash([3.9,1]);
    ctx.beginPath();ctx.ellipse(0,0,r,r*.285,0,start,start+Math.PI);ctx.stroke();
  }
  ctx.globalAlpha=alpha;
  for(let k=0;k<8;k++) {
    const p=(k*2.4+t*.42)%TAU;
    if((p<Math.PI)!==front)continue;
    const r=70+13*Math.cos(k*14.8);
    ctx.fillStyle=palette[3];
    ctx.fillRect(Math.cos(p)*r-1,Math.sin(p)*r*.285-1,2,2);
  }
  ctx.restore();
}

function smooth(map,x,v) {
  const u=x<0?x+W:x;
  const a=(v|0)*W+(u|0), b=(u|0)===W-1 ? a+1-W : a+1;
  const f=u-(u|0);
  return lerp(lerp(map[a],map[b],f),lerp(map[a+W],map[b+W],f),v-(v|0));
}

function surface(ctx,i,t,light,lit,style) {
  const n=style===0?25:style===1?168:136;
  const {relief,cloud,iso,lights,eye}=terrain(i);
  const mesh=globe(i,n);
  const {nx,ny,nz,row,col,indices,image,height}=mesh;
  const pixels=image.data;
  const shift=W*((t*speed[i])%1), shiftCloud=W*((t*speed[i]*1.24)%1);
  const lx=Math.cos(lit),ly=Math.sin(lit);
  const ramp=ramps[i];
  if(style===1) {
    for(let j=0;j<indices.length;j++) {
      const k=indices[j];
      height[k]=smooth(iso,col[k]-shift,row[k]);
    }
  }
  for(let j=0;j<indices.length;j++){
    const k=indices[j],p=k*4;
    const z=nz[k],dot=nx[k]*lx+ny[k]*ly;
    const rim=(1-z)*(1-z);
    const u=col[k]-shift,v=row[k];
    const offset=(v|0)*W+((u<0?u+W:u)|0);
    const h=style===0?relief[offset]:smooth(relief,u,v);
    if(style===0){
      const l=.73*z+dot*.7;
      const level=.58*h+.52*l+.19*rim+.04;
      const index=Math.max(0,Math.min(6,Math.floor(level*6.35)));
      let color=ramp[index];
      if(i===2 && h<.50) color=ocean[index];
      if(cloud[offset]>(i===2 ? .49 : .7) && l>.3)color=i===2?0xe5fff3:ramp[6];
      if(i===3 && eye[offset]>.5)color=spot[index];
      pixels[p]=color>>16; pixels[p+1]=(color>>8)&255; pixels[p+2]=color&255;
    } else if(style===1){
      const val=height[k];
      const dx=height[k+1]-val,dy=height[k+n]-val;
      const slope=Math.sqrt(dx*dx+dy*dy);
      const dist=Math.abs(val-Math.round(val))/Math.max(.006,slope);
      const line=clamp(1.72-dist)*clamp((.57-slope)*4);
      const factor=.66+.3*dot+.15*z;
      const a=(.09+.13*h+line*.78)*factor+.28*rim;
      const hue=clamp(h*1.6-.2);
      pixels[p]=a*(i===0?95:35+180*hue);
      pixels[p+1]=a*298;
      pixels[p+2]=a*(i===0?258:204-97*hue);
    } else {
      const clouds=smooth(cloud,col[k]-shiftCloud,v);
      const shore=clamp((h-.48)*5);
      const day=clamp((dot+.48*z)*1.5);
      const gleam=clamp((dot+.62*z-.85)*2.98);
      const air=rim*(.58+.83*day);
      const terrainDay=(shore*.8+.2)*day;
      const nightLights=smooth(lights,u,v)*clamp((h-.44)*5)*(1-day);
      const litCloud=clouds*clouds*(.04+.86*day);
      const glow=gleam*gleam*(1-shore)*.47+air;
      const warm=i===1 ? 1 : i===3 ? .62 : i===2 ? .38 : 0;
      pixels[p]=2+terrainDay*(25+warm*125)+litCloud*202+glow*(96+warm*122)+nightLights*224+eye[offset]*day*190;
      pixels[p+1]=10+z*13+terrainDay*125+litCloud*125+glow*202+nightLights*255;
      pixels[p+2]=18+z*19+day*(59+42*(i===0)-warm*33)-terrainDay*25+litCloud*130+glow*(196-warm*78)+nightLights*99;
    }
  }
  mesh.ctx.putImageData(image,0,0);
  ctx.save();
  halo(ctx,i,style,light,lit);
  if(i===1)rings(ctx,false,style,light,t);
  ctx.imageSmoothingEnabled=style!==0;
  if(style!==0)ctx.imageSmoothingQuality="medium";
  ctx.drawImage(mesh.canvas,-50,-50,100,100);
  if(style!==0){
    const edge=ctx.createLinearGradient(-50*lx,-50*ly,50*lx,50*ly);
    edge.addColorStop(0,light?"#005346":"#089d74");
    edge.addColorStop(.46,light?"#00a579":"#63febf");
    edge.addColorStop(1,"#eefff3");
    ctx.strokeStyle=edge;
    ctx.lineWidth=style===1?1.5:1;
    ctx.beginPath();ctx.arc(0,0,49.8,0,TAU);ctx.stroke();
  }
  if(i===1)rings(ctx,true,style,light,t);
  ctx.restore();
}

export function mosaic(ctx,i,t,light,lit) {surface(ctx,i,t,light,lit,0)}
export function contours(ctx,i,t,light,lit) {surface(ctx,i,t,light,lit,1)}
export function archipelago(ctx,i,t,light,lit) {surface(ctx,i,t,light,lit,2)}
