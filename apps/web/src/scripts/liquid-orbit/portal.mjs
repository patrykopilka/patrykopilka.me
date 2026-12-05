const TAU=Math.PI*2;
const cap=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=cap(x);return x*x*(3-2*x)};
const fract=x=>x-Math.floor(x);
const seed=i=>fract(Math.sin(i*91.837+8.37)*41437.339);
const rgb=(r,g,b,a)=>'rgba('+r+','+g+','+b+','+a+')';
export function portalPoint(cx,cy,s,r,a){
 const x=s*r*Math.cos(a),y=s*r*Math.sin(a)*.76;
 const C=.9748,S=-.2231;
 return [cx+x*C-y*S,cy+x*S+y*C];
}
function path(c,pts){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));}
function curve(cx,cy,s,arm,t){
 const phase=arm*TAU/9+t*.48;
 return Array.from({length:57},(_,i)=>{
  const u=i/56,r=.205+1.17*(1-u)**1.24;
  const a=phase+1.45*u+4.8*u*u+.075*Math.sin(7*u+arm*2.1-t*.59);
  return portalPoint(cx,cy,s,r,a);
 });
}
export function portalHaze(c,cx,cy,s,t,o){
 if(o<=.025)return;
 const gain=smooth(o);
 const fog=c.createRadialGradient(cx,cy,s*.09,cx,cy,s*1.57);
 fog.addColorStop(0,'#01030a00');fog.addColorStop(.30,rgb(38,85,147,gain*.28));
 fog.addColorStop(.64,rgb(39,75,128,gain*.27));fog.addColorStop(1,'#08223c00');
 c.fillStyle=fog;c.fillRect(cx-1.58*s,cy-1.58*s,3.16*s,3.16*s);
 // Background shear lines take the same bend as the bright trails, with cooler focus and thinner edges.
 for(let j=0;j<12;j++){
  const cols=[];
  for(let k=0;k<=25;k++){
   const u=k/25, radius=1.46-.72*u, a=j*TAU/12+t*.14+.24*u+1.8*u*u;
   cols.push(portalPoint(cx,cy,s,radius,a));
  }
  path(c,cols);c.strokeStyle=rgb(89,143,205,gain*(j%3===0?.22:.102));
  c.lineWidth=Math.max(.55,s*.010);c.stroke();
 }
}
function debris(c,cx,cy,s,t,o){
 // Large splinters peel off first; smaller specs keep drifting inward while held.
 for(let i=0;i<24;i++){
  const z=seed(i+4), speed=.18+.22*z;
  const u=fract(t*speed+seed(i+81)+o*.36);
  const r=.23+1.05*(1-u)**1.27;
  const a=i*2.3998+t*.19+5.1*u*u;
  const q=portalPoint(cx,cy,s,r,a), ahead=portalPoint(cx,cy,s,r-.07,a+.27);
  const size=s*(.014+.055*seed(i+97))*(1-u*.71), tail=size*(1.45+4.1*u);
  const theta=Math.atan2(ahead[1]-q[1],ahead[0]-q[0]), dx=Math.cos(theta),dy=Math.sin(theta);
  const alpha=smooth(o)*Math.sin(Math.PI*u)**.57;
  c.beginPath();c.moveTo(q[0]-dx*tail,q[1]-dy*tail);c.lineTo(q[0]+dy*size*.48,q[1]-dx*size*.48);c.lineTo(q[0]+dx*size,q[1]+dy*size);c.lineTo(q[0]-dy*size*.28,q[1]+dx*size*.28);c.closePath();
  c.fillStyle=rgb(44+Math.round(z*44),78+Math.round(z*66),110+Math.round(z*67),alpha*.84);c.fill();
  c.beginPath();c.moveTo(q[0]-dx*tail*.81,q[1]-dy*tail*.81);c.lineTo(q[0]+dx*size,q[1]+dy*size);
  c.strokeStyle=rgb(195,230,255,alpha*(.19+.59*z));c.lineWidth=Math.max(.5,s*.010);c.stroke();
 }
}
export function paintPortal(c,cx,cy,s,t,o){
 if(o<=.025)return;
 const gain=smooth(o);
 c.save();c.lineCap='round';c.lineJoin='round';
 for(let j=0;j<9;j++){
  const pts=curve(cx,cy,s,j,t);
  const [x0,y0]=pts[4], [x1,y1]=pts[43];
  const g=c.createLinearGradient(x0,y0,x1,y1);
  g.addColorStop(0,rgb(46,78,151,0));
  g.addColorStop(.20,rgb(70,131,218,gain*.40));
  g.addColorStop(.49,rgb(139,202,252,gain*.80));
  g.addColorStop(.71,rgb(224,244,255,gain*.94));
  g.addColorStop(.86,rgb(111,171,243,gain*.48));
  g.addColorStop(1,rgb(69,105,166,gain*.16));
  path(c,pts);c.strokeStyle=rgb(61,120,219,gain*.19);c.lineWidth=s*(.069+(j%3)*.019);c.stroke();
  path(c,pts);c.strokeStyle=g;c.lineWidth=s*(.017+(j%3)*.011);c.stroke();
  path(c,pts.slice(10+j%4,29+j%5));c.strokeStyle=rgb(208,231,253,gain*.25);c.lineWidth=Math.max(.49,s*.008);c.stroke();
 }
 debris(c,cx,cy,s,t,o);
 const r=s*(.165+.086*gain);
 const edge=c.createRadialGradient(cx,cy,r*.83,cx,cy,r*1.41);
 edge.addColorStop(0,rgb(3,6,13,gain));edge.addColorStop(.32,rgb(82,139,229,gain*.72));
 edge.addColorStop(.50,rgb(199,232,255,gain*.91));edge.addColorStop(.67,rgb(61,100,181,gain*.39));edge.addColorStop(1,'#1f386900');
 c.beginPath();c.ellipse(cx,cy,r*1.44,r*1.095,-.225,0,TAU);c.fillStyle=edge;c.fill();
 c.beginPath();c.ellipse(cx,cy,r,r*.76,-.225,0,TAU);c.fillStyle=rgb(0,1,5,gain);c.fill();
 for(let k=0;k<2;k++){
  c.beginPath();c.ellipse(cx,cy,r*(1.04+k*.065),r*(.80+k*.05),-.225,-t*.81+k*2.6,-t*.81+k*2.6+1.6);
  c.strokeStyle=rgb(204,235,255,gain*(.78-k*.36));c.lineWidth=Math.max(.6,s*(.016-k*.004));c.stroke();
 }
 c.restore();
}
