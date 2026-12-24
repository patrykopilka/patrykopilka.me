// Draw in each planet's own plane. The black hole lights the planet
// from angle "lit" measured clockwise from +x.
const { cos, sin, sqrt, PI, min, max, abs } = Math;
const tau = PI*2;
const tilt = [.24,-.37,-.39,.09];
const radii = [48,43,49,51];
const clamp = n => max(0,min(1,n));
const rgb = (hex) => hex.match(/../g).map(c => parseInt(c,16));
const mix = (a,b,f) => a.map((v,j)=>Math.round(v+(b[j]-v)*f));
function ramp(...stops) {
  const colors = stops.map(rgb);
  return Array.from({length:256},(_,k)=>{
    const s=k/255*(colors.length-1), j=min(colors.length-2,Math.floor(s));
    return 'rgb('+mix(colors[j],colors[j+1],s-j).join(',')+')';
  });
}
const jade = [
  ramp('020817','061937','07478c','008dba','40eaf5','c8fffe','ffffff'),
  ramp('0c1107','333621','80703b','d6ad50','ffef9a','fffee0','ffffff'),
  ramp('00140f','003c30','0e745d','0cd17f','87ffbb','dcfff4','ffffff'),
  ramp('091001','183913','56841e','8cdc1e','caff43','f7ffb0','ffffff'),
];
const secondary = [jade[2],jade[3],jade[0],jade[1]];
const hue = ['#29d7ff','#ffe193','#40ffa1','#bfff39'];
function circle(c,r,x=0,y=0) {
  c.beginPath(); c.arc(x,y,r,0,tau);
}
function disc(c,r,color,x=0,y=0) {
  c.fillStyle=color; circle(c,r,x,y); c.fill();
}
function glow(c,x,y,r,color,amount) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,color+'00');
  c.globalAlpha=amount;disc(c,r,g,x,y);c.globalAlpha=1;
}
function radial(c,i,light,stops) {
  const g=c.createRadialGradient(0,0,0,0,0,50);
  for(const [s,v] of stops) g.addColorStop(s,typeof v==='string'?v:jade[i][max(0,v-(light?20:0))]);
  return g;
}
// The near and far halves of Saturn's rings straddle the body.
function rings(c,kind,light,front) {
  c.save(); c.rotate(tilt[1]);
  const a=front?0:PI,b=a+PI;
  const g=c.createLinearGradient(-78,0,78,0);
  const colors=light?['#67572b','#d1ac47','#425230','#c29c3a','#624819']:['#b6984a','#ffffc2','#778f50','#fff9ab','#dbbf68'];
  colors.forEach((color,n)=>g.addColorStop(n/4,color));
  c.strokeStyle=g;
  for (const [r,width,alpha] of [[64,5,.16],[67,1,.6],[71,4,.68],[74,1,.58],[78,1,.82]]) {
    c.beginPath(); c.globalAlpha=alpha;
    c.lineWidth=(kind==='eclipse'&&width>1)?width*.42:width;
    c.ellipse(0,0,r,r*.275,0,a,b); c.stroke();
  }
  c.restore();
}
function shell(c,i,t,light,lit,kind,draw) {
  c.save();
  const base = radii[i];
  if(!light) glow(c,0,0,base*1.42,hue[i],kind==='eclipse' ? .2 : .13);
  if(i===1) rings(c,kind,light,false);
  c.save(); c.scale(base/50,base/50);
  draw(c,i,t,light,lit);
  c.restore();
  if(i===1) rings(c,kind,light,true);
  c.restore();
}

// Staggered cuts on a crystal sphere. A material coordinate belongs to
// each triangle, so the refraction pattern travels with the spinning solid.
function crystal(n) {
  const vertices=[[0,-1,0]], faces=[];
  const layers=6;
  for (let j=1;j<layers;j++) {
    for(let k=0;k<n;k++) {
      const phi=PI*(j/layers-.5)+.037*sin(j*79+k*73);
      const a=tau*(k+.5*(j%2))/n+.065*sin(k*37+j*31);
      vertices.push([cos(phi)*sin(a),sin(phi),cos(phi)*cos(a)]);
    }
  }
  const pole=vertices.push([0,1,0])-1;
  const v=(j,k)=>j===0?0:j===layers?pole:1+(j-1)*n+(k+n)%n;
  function cut(a,b,d) {
    const p=vertices[a], q=vertices[b], r=vertices[d];
    const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2];
    const u=r[0]-p[0],w=r[1]-p[1],f=r[2]-p[2];
    const nx=y*f-z*w,ny=z*u-x*f,nz=x*w-y*u;
    const scale=Math.sign(nx*p[0]+ny*p[1]+nz*p[2])/Math.hypot(nx,ny,nz);
    faces.push({a,b,d,normal:[nx*scale,ny*scale,nz*scale],tilt:p[1]+q[1]+r[1],cut:sin((a+5)*783+(d+1)*84)});
  }
  for(let j=0;j<layers;j++)for(let k=0;k<n;k++) {
    const offset=j%2;
    if(j>0) cut(v(j,k),v(j,k+1),v(j+1,k+offset));
    if(j<layers-1) cut(v(j+1,k+offset),v(j+1,k+offset-1),v(j,k));
  }
  return {vertices,faces};
}
const meshes=[11,12,10,13].map(crystal);
function gem(c,i,t,light,lit){
  const {vertices,faces}=meshes[i];
  const angle=.34*i+t*(.24+.03*i);
  const ca=cos(angle),sa=sin(angle),ct=cos(tilt[i]),st=sin(tilt[i]);
  const spin=([x,y,z])=>{
    const u=x*ca+z*sa,w=z*ca-x*sa;
    const h=y*.9659258-w*.258819;
    return [ct*u-st*h,st*u+ct*h,y*.258819+w*.9659258];
  };
  const points=vertices.map(spin);
  const lx=cos(lit),ly=sin(lit);
  disc(c,45,jade[i][36]);
  c.lineJoin='round';
  for(const face of faces) {
    const [x,y,z]=spin(face.normal);
    if(z<=0) continue;
    const [a,b,d]=[points[face.a],points[face.b],points[face.d]];
    const front=(x*lx+y*ly)*.84+z*.54;
    const bounce=abs(.23*x+.6*y+.77*z);
    const edge=(1-z)**3;
    const reflected=max(0,(x*lx+y*ly)*.505+z*.863);
    const surface=.07+.3*clamp(front)+.09*bounce+.24*edge+.15*face.cut;
    const stripe=i===3 ? .115*cos(6*face.tilt) : 0;
    const strength=clamp(surface+stripe+.57*reflected**23+.17*abs(cos(9*x+6*y+2*z+face.cut)));
    const range=face.cut<-.46?secondary[i]:jade[i];
    c.beginPath();
    c.moveTo(50*a[0],50*a[1]);c.lineTo(50*b[0],50*b[1]);c.lineTo(50*d[0],50*d[1]);c.closePath();
    c.fillStyle=range[Math.floor(255*strength)];
    c.fill();
    c.lineWidth=.72; c.strokeStyle=range[Math.floor(255*clamp(strength+.095))]; c.stroke();
    // Secondary cut catches a narrow flash at grazing angles.
    c.beginPath();c.moveTo(50*a[0],50*a[1]);c.lineTo(50*b[0],50*b[1]);
    c.lineTo(50*(a[0]*.48+b[0]*.36+d[0]*.16),50*(a[1]*.48+b[1]*.36+d[1]*.16));
    c.fillStyle=range[Math.floor(255*clamp(strength*.6+.40*edge+.31*clamp(front)+.16*face.cut))];
    c.fill();
  }
}
export function prism(c,i,t,light,lit) { shell(c,i,t,light,lit,'prism',gem); }

// The dark side of each occulted sphere has a very faint cloud or city texture.
const terrain = new Map();
function nightside(i) {
  if(terrain.has(i))return terrain.get(i);
  const field=document.createElement('canvas');
  field.width=field.height=160;
  const c=field.getContext('2d');
  const pixels=c.createImageData(160,160);
  const palette=jade[i].map(color => color.match(/\d+/g).map(Number));
  const bands=[16,26,8,15][i];
  for(let y=-79.5;y<80;y++)for(let x=-79.5;x<80;x++){
    const z=6400-x*x-y*y;
    if(z<0)continue;
    const u=Math.atan2(x,sqrt(z)),v=Math.asin(y/80);
    const wave=sin(u*7+v*5)+sin(u*12-v*9)+sin(u*4-v*13);
    let value=3;
    if (i===2) {
      value=8+wave*2;
      if(wave>1.24 && sin(x*193+y*41+x*y*7)>.893)value=36+92*(.5+.5*sin(x*73+y*117));
    } else {
      value+=4*sin(v*bands+wave*.29)+2*sin(v*79+wave)+wave;
      if(i===3)value+=3*cos(v*40+wave);
    }
    const p=4*((y+79.5)*160+x+79.5);
    pixels.data.set(palette[max(0,Math.round(value))],p);
    pixels.data[p+3]=255*clamp((z+80)/160);
  }
  c.putImageData(pixels,0,0);
  terrain.set(i,field); return field;
}
function shadow(c,i,t,light,lit) {
  const color=jade[i];
  c.save();c.rotate(tilt[i]+.06*sin(t*.4+i));
  c.drawImage(nightside(i),-50,-50,100,100);
  c.restore();
  c.rotate(lit);
  const g=c.createLinearGradient(-50,0,50,0);
  g.addColorStop(0,hue[i]+'29');g.addColorStop(.12,hue[i]+'00');
  g.addColorStop(.71,hue[i]+'00');g.addColorStop(1,hue[i]+'8c');
  disc(c,50,g);
  const bright=c.createLinearGradient(-50,0,50,0);
  bright.addColorStop(0,color[light?28:62]);bright.addColorStop(.5,color[light?60:105]);bright.addColorStop(1,color[242]);
  circle(c,49.5);c.strokeStyle=bright;c.lineWidth=1.1;c.stroke();
  // Intersect the day/night terminator with the visible hemisphere.
  const phase=[.87,.83,.91,.80][i]+.015*sin(t*.8);
  const edge=c.createLinearGradient(0,0,50,0);
  edge.addColorStop(0,color[60]);edge.addColorStop(.47,color[118]);edge.addColorStop(.88,color[light?150:188]);edge.addColorStop(1,color[253]);
  c.beginPath(); c.arc(0,0,50,-PI/2,PI/2);
  c.ellipse(0,0,50*phase,50,0,PI/2,-PI/2,true);c.closePath();
  c.fillStyle=edge;c.fill();
  glow(c,48,0,26,hue[i],light ? .3 : .36);
  glow(c,49,0,8,'#ffffff',.76);
  const flare=2.1+.6*sin(.91*t+i);
  disc(c,flare,'#ffffff',49,0);
  c.beginPath(); c.moveTo(50,-16); c.quadraticCurveTo(49,0,50,16);
  c.moveTo(43,0); c.lineTo(56,0);
  c.strokeStyle='#ffffff'; c.lineWidth=.9; c.stroke();
}
function moon(c,r,phase,i,light,lit,front) {
  const side=sin(phase);
  if((side>0)!==front)return;
  const col=jade[i];
  const x=69*cos(phase), y=41*side;
  const ca=cos(tilt[i]),sa=sin(tilt[i]);
  c.save();c.translate(x*ca-y*sa,x*sa+y*ca);
  c.rotate(lit);
  r*=1+.18*side;
  const g=c.createRadialGradient(r*.5,-r*.25,0,0,0,r);
  g.addColorStop(0,col[light?135:233]);g.addColorStop(.55,col[126]);g.addColorStop(1,col[20]);
  disc(c,r,g);c.strokeStyle=col[light?35:174];c.lineWidth=.55;c.stroke();c.restore();
}
function satellites(c,i,t,light,lit,front) {
  const count=[1,1,1,3][i];
  for(let j=0;j<count;j++) {
    const phase=[3.48,3.02,.37,2.95][i]+t*(.37-.047*j)+j*1.96;
    moon(c,[6,4,9,6][i]-j*1.28,phase,i,light,lit,front);
  }
}
export function eclipse(c,i,t,light,lit) {
  satellites(c,i,t,light,lit,false);
  shell(c,i,t,light,lit,'eclipse',shadow);
  satellites(c,i,t,light,lit,true);
}

// Tinted glass. Each internal cane is a fan of separately tapered strands.
// The edge compresses as if viewed through a positive meniscus.
function filament(c,i,t,bank) {
  const palette=bank===1?secondary[i]:jade[i];
  c.save();c.rotate([.43,-.2,-.77,.08][i]+.22*sin(t*.51+bank*.21));
  const phase=t*(.31+bank*.09)+bank*1.8+i*1.51;
  const width=[15,18,27,8][i];
  const height=[17,13,20,11][i];
  for(let k=0;k<=12;k++) {
    const v=k/12;
    const d=2*v-1;
    const tone=.5+.5*cos(5*v-phase);
    const y0=28*sin(phase+d*.21);
    const y1=40*cos(phase*.74+d*.15+bank);
    const y2=29*sin(phase+.58+bank*.73);
    const b=(bank-1)*height;
    const midX=7+d*8;
    const midY=b+d*width*.72+sin(phase+v)*19;
    const tangent=clamp(.5*(1+sin(phase+d*.58)))*15+6;
    const slope=.38*(y2+y0)-d*width*.5;
    c.beginPath();
    c.moveTo(-51,b+y0*.42);
    c.bezierCurveTo(-33,y1+b+d*width, midX-tangent,midY-slope, midX,midY);
    c.bezierCurveTo(midX+tangent,midY+slope, 41,-y1+b-d*width,51,b+y0*.31);
    c.strokeStyle=palette[Math.round(62+tone*83+sin(v*34)*22+(k===1||k===10?68:0))];
    c.lineWidth=k%3===0 ? .8 : 2.1;
    c.globalAlpha=k%3===0 ? .5 : .061+.153*tone;
    c.stroke();
  }
  c.restore();
}
function arc(c,r,a,b,color,width) {
  c.beginPath();c.arc(0,0,r,a,b);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function glass(c,i,t,light,lit){
  const col=jade[i];
  disc(c,50,radial(c,i,light,[[0,7],[.48,16],[.77,22],[.90,48],[.96,9],[1,71]]));
  c.save();circle(c,49.7);c.clip();
  c.globalCompositeOperation='lighter';
  glow(c,32*cos(lit),32*sin(lit),55,hue[i],.51);
  glow(c,-31*cos(lit),-31*sin(lit),39,hue[i],.33);
  for(let bank=0;bank<3;bank++)filament(c,i,t,bank);
  // A few tiny bubbles suspended below the surface.
  for(let k=0;k<32;k++){
    const a=k*2.4+t*.13,r=44*sqrt((k+.5)/32);
    const x=r*cos(a),y=r*sin(a);
    c.globalAlpha=.16+.24*cos(k*37)**2;
    disc(c,k%7===0?1.12:.42,col[207],x,y);
  }
  c.restore();
  c.save(); c.rotate(lit);
  const reflections=c.createLinearGradient(-50,0,50,0);
  for(const [at,v] of [[0,153],[.2,68],[.5,26],[.8,98],[1,237]])reflections.addColorStop(at,col[light?v-24:v]);
  c.lineCap='round';
  arc(c,49.1,0,tau,reflections,1.6);
  arc(c,46.3,-.97,.4,'#dcfff899',1);
  arc(c,45,2.4,3.56,hue[i]+'7c',1.2);
  arc(c,41.2,2.84,3.31,'#f6ffeaad',1.7);
  glow(c,43,-4,16,'#ddffef',.48);
  c.restore();
  c.save(); c.rotate(.63);
  c.fillStyle='#fafff7a6';
  c.beginPath(); c.ellipse(-3,-41,14,3,-.08,0,tau); c.fill();
  c.beginPath(); c.ellipse(-23,-34,4.4,2,-.65,0,tau); c.fill();
  c.fillStyle='#faffff44';
  c.beginPath();c.ellipse(-1,-34,21,6.5,-.04,0,tau); c.fill();
  c.restore();
}
export function lantern(c,i,t,light,lit){shell(c,i,t,light,lit,'lantern',glass);}
