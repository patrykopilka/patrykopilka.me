// The only clock is the studio's scrub position. Both effects stay anchored
// to the screen coordinates of the globe the visitor actually chose.
const { PI, sin, cos, min, max, hypot, atan2, abs, round, ceil } = Math;
const tau=2*PI, mix=(a,b,u)=>a+(b-a)*u, clamp=t=>min(1,max(0,t));
function ease(a,b,t) {const q=clamp((t-a)/(b-a)); return q*q*(3-2*q)}
function ramp(g,colors) {
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
}
function light(c,x,y,r,ink,a=1,ratio=1,rot=0) {
  if(a<=0||r<.01)return;
  c.save();c.translate(x,y);c.rotate(rot);c.scale(1,ratio);
  c.globalAlpha*=clamp(a);
  const g=c.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,ink);g.addColorStop(.15,ink+'94');
  g.addColorStop(.42,ink+'3d');g.addColorStop(1,ink+'00');
  c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);
  c.restore();
}
function glint(c,x,y,r,ink,a,rot=0){
  light(c,x,y,r*.54,ink,a);
  light(c,x,y,r,'#f6fffc',a,.055,rot);
  light(c,x,y,r*.48,'#edfffa',a,.08,rot+PI/2);
}
function path(c,coords,ink) {
  c.beginPath();c.moveTo(coords[0],coords[1]);
  for(let i=2;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
  c.closePath();c.fillStyle=ink;c.fill();
}
function arc(c,r,col,line=1,from=0,to=tau) {
  if(r<.1)return;
  c.beginPath();c.arc(0,0,r,from,to);
  c.lineWidth=line;c.strokeStyle=col;c.stroke();
}
function disc(c,r,col) {
  if(r<.1)return;
  c.beginPath();c.arc(0,0,r,0,tau);c.fillStyle=col;c.fill();
}
const grains=Array.from({length:233},(_,i)=> {
  const f=x=>{const n=sin(x*9.137)*33275.24;return n-Math.floor(n)};
  const a=i*2.39996;
  return {x:cos(a),y:sin(a),a,u:f(i+1),v:f(240+i),q:f(500+i),b:f(700+i)};
});

// Ripple. Each crest has an independent group velocity. Slightly different
// contours for the light and dark edges create the thin film of the meniscus.
function wave(s,i,phase,x,y,R,aspect) {
  const {p,w,h,ctx:c,color}=s;
  const t=(p-.205-i*.072)/(.745-i*.023);
  if(t<=0||t>=1.1)return;
  const fade=ease(0,.055,t)*(1-ease(.825,1,p))*(i===0?1:.65-i*.07);
  const r=R*(.83*t+.51*t*t-.21*t*t*t)*(1-i*.036);
  if(r<.4||r>R*1.08)return;
  const depth=min(r*.15, (16+min(38,min(w,h)*.048))*(i?.54:1));
  const n=round(min(i?204:320,max(96,r*1.7)));
  const crest=new Path2D(), back=new Path2D(), trough=new Path2D(), near=new Path2D();
  const border=[];
  for(let j=0;j<n;j++) {
    const a=j*tau/n, xx=cos(a), yy=sin(a)*aspect;
    const A=sin(5*a+phase*1.3)+.43*sin(11*a-phase*2.3)+.22*cos(17*a+phase);
    const B=cos(3*a-phase)+.41*sin(13*a+phase)+.2*cos(21*a+phase*2.2);
    const cr=r+depth*(.21*A+.09*B);
    const lip=cr-depth*(.24+.14*B);
    const rim=cr+depth*(.19-.095*A+.088*B);
    const l=cr-depth*(.64+.21*A-.16*B);
    crest.lineTo(xx*cr,yy*cr);
    near.lineTo(xx*lip,yy*lip);
    back.lineTo(xx*rim,yy*rim);
    trough.lineTo(xx*l,yy*l);
    if(!i&&!(j%2))border.push(round((x+xx*cr)*10)/10+'px '+round((y+yy*cr)*10)/10+'px');
  }
  if(!i)s.dest.style.clipPath='polygon('+border.join(',')+')';
  for(const line of [crest,near,back,trough])line.closePath();
  c.save();c.translate(x,y);
  const ice=ramp(c.createConicGradient(phase*.6,0,0),
    [color,'#f5ffd4','#89edff','#5090f6','#d5d4ff','#95fbf8',color,'#fff9bf',color]);
  const pearl=ramp(c.createConicGradient(-phase*.7,0,0),
    ['#ffffff','#cbfcff33','#d6fff7','#ffffff55','#ffffff','#88f3ff22','#efffff']);
  function stroke(line,col,width,alpha) {
    c.globalAlpha=fade*alpha;c.strokeStyle=col;c.lineWidth=width;c.stroke(line);
  }
  c.lineJoin='round';
  c.save();c.scale(1,aspect);c.globalAlpha=fade;
  const fog=ramp(c.createRadialGradient(0,0,r-depth,0,0,r+depth),
    ['#011b2d00','#05153547','#1b35457d','#7aeffdc9',color+'48','#67ddff16','#27969800']);
  arc(c,r,fog,2*depth);
  c.restore();
  if(!i) {
    stroke(near,'#012334',depth*.23,.57);
    stroke(back,ice,depth*.125,.6);
    stroke(back,pearl,1.12,.85);
    stroke(trough,'#054061',3.5,.3);
  }
  stroke(crest,ice,depth*.18,.86);
  stroke(crest,pearl,1.95,.99);
  stroke(near,ice,1.45,.96);
  stroke(trough,pearl,.95,.84);
  c.globalAlpha=fade;
  // Specular flecks coalesce and separate along each travelling crest.
  for(const g of grains){
    const {a,u,v,q,b}=g;
    const z=sin(phase*3.1+u*7)*.5+.5;
    const d=r+depth*((q-.5)*1.1+.18*sin(5*a+phase*1.3));
    const sx=g.x*d,sy=g.y*d*aspect;
    if(x+sx<-60||x+sx>w+60||y+sy<-60||y+sy>h+60)continue;
    c.globalAlpha=fade*z;
    if(i===0&&v>.945)glint(c,sx,sy,depth*(.5+.96*b),color,.99,phase*.3);
    const side=.6+1.85*b;
    c.fillStyle=v<.45?color:'#f4ffff';c.fillRect(sx,sy,side,side);
  }
  c.restore();
}

export function ripple(s) {
  const {ctx:c,p,w,h,color,planet:{x,y,r}}=s;
  const aspect=.73+.14*clamp((h/w-.65)/1.5);
  const cy=y+.53*r, R=hypot(max(x,w-x),max(cy,h-cy)/aspect);
  s.home.style.opacity=1-ease(.77,.97,p);
  s.dest.style.opacity=ease(.205,.30,p);
  const hit=ease(.158,.245,p)*(1-ease(.25,.49,p));
  if(p>.205&&p<.99) {
    for(let i=0;i<5;i++)wave(s,i,6.3*p+i*1.44,x,cy,R,aspect);
  }
  if(hit>0) {
    light(c,x,cy,r*4.9,color,.88*hit,.42);
    light(c,x,cy,r*3.5,'#e9fffc',hit,.08);
    light(c,x,cy,r*1.3,'#e9fffc',hit);
  }
  if(p<.26) {
    const rise=ease(0,.101,p),fall=ease(.10,.229,p),sink=ease(.151,.258,p);
    const rr=r*(1+.21*rise)*(1-.99*sink), yy=y+r*(1.35*fall-.86*rise);
    const stretch=1+.25*sin(fall*PI)-.26*sink;
    c.save();c.translate(x,yy);c.scale(1/stretch,stretch);c.translate(-x,-yy);
    s.globe(x,yy,rr,1-ease(.215,.26,p),.75*p);
    c.translate(x,yy);
    c.globalAlpha=rise*(1-sink);
    arc(c,rr*.94,'#c2f8ff',1.7,3.41,4.7);
    arc(c,rr*.87,color,.93,.12,1.6);
    glint(c,-.62*rr,-.67*rr,.91*rr,'#d0fff5',.88,.2);
    c.restore();
  }
  if(p>.205&&p<.55){
    c.save();
    for(const g of grains) {
      const t=(p-.205-g.b*.023)/(.13+.18*g.u);
      if(t<0||t>1)continue;
      const d=(.18+t*(.6+g.q*3))*r;
      const x0=x+g.x*d, y0=cy+g.y*d*aspect-4*t*(1-t)*r*(.17+1.55*g.v*g.v);
      const size=max(1,.10*r*(.15+g.b*g.b))*(1-t*t);
      c.globalAlpha=ease(0,.11,t)*(1-ease(.53,1,t));
      c.beginPath();c.ellipse(x0,y0,size*.78,size,0,0,tau);c.fillStyle=g.v<.36?color:'#e6fffe';c.fill();
      if(g.b>.92)light(c,x0,y0,size*3,color,.83);
    }
    c.restore();
  }
}

// Sundial. Clip the live page to a sector. Its extra polygon vertices all
// lie outside the viewport so the needle is the only travelling edge.
function sector(s,x,y,start,turn,R) {
  const f=(a)=> (x+R*cos(a)).toFixed(2)+'px '+(y+R*sin(a)).toFixed(2)+'px';
  const ring=[x+'px '+y+'px',f(start)];
  for(let a=PI/4;a<turn;a+=PI/4)ring.push(f(start+a));
  ring.push(f(start+turn));
  s.dest.style.clipPath='polygon('+ring.join(',')+')';
}
function ticks(c,r,total,major,ls,ll,col,thick) {
  c.save();c.beginPath();
  for(let i=0;i<total;i++){
    const a=tau*i/total, x=cos(a), y=sin(a);
    const far=r+(i%major?ls:ll);
    c.moveTo(x*r,y*r);c.lineTo(x*far,y*far);
  }
  c.strokeStyle=col;c.lineWidth=thick;c.stroke();c.restore();
}
function engravings(c,d,q,col,angle,opacity) {
  c.save();c.globalAlpha=opacity;
  // Brass bezel with a dark enamel face and an outer minute track.
  const brass=ramp(c.createLinearGradient(-d,-d,d,d),
    ['#4c3320','#fff4bd','#a37236','#fff1ca','#79512e','#ffe6ab','#5d422c']);
  const face=ramp(c.createRadialGradient(0,0,0,0,0,d),
    ['#071a1eec','#061417f2','#0c2727f2','#051515f7','#112e29fa']);
  disc(c,d,face);
  arc(c,d,brass,d*.034);
  arc(c,d*.968,'#fbe6bc',.8);
  arc(c,d*.80,'#e6c99288',.8);
  arc(c,d*.57,brass,1);
  arc(c,d*.41,'#538979',1);
  ticks(c,d*.957,120,5,-.039*d,-.123*d,brass,1.13);
  ticks(c,d*.575,60,5,.021*d,.054*d,col,.89);
  // Engraved hour marks remain upright in the turning dial.
  const fs=max(8,d*.089);
  c.font='500 '+fs+'px Georgia,serif';
  c.textBaseline='middle';c.textAlign='center';
  for(let k=0;k<12;k++){
    const a=k*PI/6+q-PI/2;
    c.fillStyle='#fff2c8';
    c.fillText(String(k||12),cos(a)*d*.712,sin(a)*d*.712);
    c.save();c.rotate(a);
    path(c,[d*.965,0,d*.90,-d*.017,d*.80,0,d*.90,d*.017],brass);
    if(k%3===0) {
      c.translate(.51*d,0);
      path(c,[-.077*d,0,0,-.025*d,.044*d,0,0,.025*d],col);
    }
    c.restore();
  }
  c.save();c.rotate(-q*1.3);
  ticks(c,d*1.047,180,15,d*.012,d*.058,'#f4db9f',.76);
  for(let i=0;i<4;i++){
    const a=i*PI/2;
    arc(c,d*1.12,'#f7d9a0',1.3,a+.04,a+1.53);
    arc(c,d*1.128,col,1.15,a+.1,a+.625);
  }
  c.restore();
  // A hairline counterweight moves exactly opposite the needle.
  c.save();c.rotate(angle+PI);
  path(c,[0,0,d*.88,-d*.015,d*1.32,0,d*.88,d*.015],brass);
  c.translate(d*1.02,0);disc(c,d*.077,'#062019');arc(c,d*.077,brass,2.8);
  path(c,[-.041*d,0,0,-.034*d,.041*d,0,0,.034*d],col);
  c.restore();c.restore();
}
export function sundial(s) {
  const {p,w,h,ctx:c,color,planet:{x,y,r}}=s;
  const short=min(w,h), R=hypot(max(x,w-x),max(y,h-y));
  const a0=atan2(y-h/2,x-w/2);
  const raw=ease(.11,.90,p);
  const travel=tau*(raw+.087*sin(tau*raw));
  const sweep=a0+travel;
  const open=ease(0,.17,p), close=ease(.84,.995,p), alpha=open*(1-close);
  const dial=min(218,.27*short,max(1.95*r,.9*min(x,y,w-x,h-y)));
  const d=dial*(.48+.52*open)*(1-.78*close);
  s.home.style.opacity=1-.26*ease(.04,.39,p)-.74*ease(.74,.97,p);
  s.dest.style.opacity=ease(.11,.19,p);
  if(raw>0&&raw<1)sector(s,x,y,a0,travel,R*1.24);
  const k=ease(.04,.22,p)*(1-ease(.78,.94,p));
  c.save();c.translate(x,y);
  if(k>0) {
    const full=R*1.12;
    // Graduated outer arcs and the stationary zero meridian.
    c.globalAlpha=.79*k;
    c.save();c.rotate(a0);
    path(c,[0,-.9,full,-.33,full,.33,0,.9],'#ffe7b5');
    c.restore();
    for(let j=0;j<4;j++) {
      const far=d*(1.58+.91*j);
      if(far>R)break;
      c.save();
      c.rotate((j%2?-1:1)*p*.29);
      arc(c,far,'#03232150',2);
      arc(c,far,'#cdf9db80',.9);
      ticks(c,far,180,j%2?15:5,3.4,11,'#e8ca93af',.89);
      for(let m=0;m<8;m++) {
        const a=m*PI*.25;
        arc(c,far+13,'#ccb87c9f',1.1,a+.04,a+.26);
        const rr=2.65+j%2;
        c.save();c.translate(far*cos(a),far*sin(a));
        disc(c,rr,'#ffd89e');disc(c,rr*.58,'#0c241b');c.restore();
      }
      c.restore();
    }
    // The polished moving edge casts a translucent fan over the dial.
    c.save();c.rotate(sweep);
    const flare=ramp(c.createLinearGradient(0,-d*.57,0,d*.3),
      ['#d8ffdb00',color+'35','#fffabc8a','#090c1240','#090c1200']);
    c.fillStyle=flare;c.fillRect(0,-d*.57,full,d*.87);
    c.restore();
  }
  engravings(c,d,(1-open)*.5+close*.72,color,sweep,alpha);
  const reach=(d+(R*1.13-d)*ease(.025,.195,p))*(1-ease(.845,1,p));
  if(alpha>0) {
    c.save();c.rotate(sweep);c.globalAlpha=alpha;
    const z=d*.038;
    const steel=ramp(c.createLinearGradient(0,-z,0,z),
      ['#816234','#e4b968','#fff9da','#c59d56','#43351f']);
    path(c,[0,0,d,-z,reach,0,d,z],steel);
    path(c,[0,0,d*.88,-z*1.35,d*1.37,0,d*.88,z*1.35],'#f5da9c');
    path(c,[0,0,d*.88,-z,d*1.29,0,d*.88,z],'#133838');
    path(c,[0,0,d*.88,-z*.48,d*1.18,0,d*.88,z*.48],color);
    c.beginPath();c.moveTo(d,0);c.lineTo(reach,0);
    c.lineWidth=1.27;c.strokeStyle='#fff8e2';c.stroke();
    glint(c,d*1.13,0,d*.62,color,1,.18);
    glint(c,d*1.58,0,d*.28,'#ffe2ab',.8,.08);
    c.restore();
    c.globalAlpha=alpha;
    disc(c,d*.391,'#021113');arc(c,d*.394,'#fce2ad',1.55);
    arc(c,d*.364,'#9eb7a688',.85);
  }
  c.restore();
  const size=mix(r,d*.286,open)*(1-close);
  if(size>.05)s.globe(x,y,size,1-close,-.37*travel);
  const seal=ease(.82,.935,p)*(1-ease(.94,1,p));
  glint(c,x,y,dial*.83,'#ffe7a3',seal,-.2);
}
