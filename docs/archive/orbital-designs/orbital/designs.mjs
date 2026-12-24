import {mosaic,contours,archipelago} from './relief.mjs';
import {atlas,swarm,orrery} from './structures.mjs';
import {eclipse,lantern,prism} from './optics.mjs';
import {helix} from './helix.mjs';

export const designs = [
  ['mosaic','Cell worlds','Pixel oceans and square comet tails',mosaic],
  ['lantern','Glass tide','The glass trefoil, echoed in four orbs',lantern],
  ['swarm','Stardust','Particle clouds streaming into the core',swarm],
  ['atlas','Grid atlas','Live cells wrapped around wireframes',atlas],
  ['archipelago','Nightfall','Planetary shadows and city lights',archipelago],
  ['contours','Isobars','Topographic lines in a flowing field',contours],
  ['prism','Cut jade','Faceted crystals on a geometric path',prism],
  ['eclipse','Eclipse','Thin crescents lit by the horizon',eclipse],
  ['orrery','Orrery','Spinning instruments on a calibrated dial',orrery],
  ['helix','Helix','Woven bands feeding a spiral vortex',helix],
].map(([id,name,detail,paint],index)=>({id,name,detail,paint,index,no:String(index+1).padStart(2,'0')}));

const TAU=Math.PI*2;
const ink = ['#4adbd0','#c6ee5b','#4ee79e','#81e8a8'];
const tint = ['#006d74','#738800','#028148','#188451'];
const frac=x=>x-Math.floor(x);
function path(c,steps,point){
  c.beginPath();
  for(let j=0;j<=steps;j++){
    const p=point(j/steps);
    c.lineTo(p.x,p.y);
  }
  c.stroke();
}

// All paths use the actual ellipse coordinates, so both the focus and the
// wake follow the same moving world, even on a tall phone.
export function drawPaths(c,design,centers,rx,ry,r,t,light) {
  const mode=design.id, scale=Math.min(1,Math.min(rx,ry)/175);
  const base=light?'#005d47':'#4ade9c';
  const shape=a=>({x:rx*Math.cos(a),y:ry*Math.sin(a)});
  c.save();
  c.lineCap='round';
  function track(alpha,shift=0,weight=.85) {
    c.globalAlpha=alpha;c.lineWidth=weight;c.strokeStyle=base;
    c.beginPath();c.ellipse(0,0,rx+shift,ry+shift,0,0,TAU);c.stroke();
  }
  if(mode==='mosaic'){
    const count=Math.round((rx+ry)*.36);
    for(let n=0;n<count;n++){
      const a=n/count*TAU,p=shape(a);
      const size=n%4===0?3:1.7;
      c.fillStyle=base;c.globalAlpha=n%4===0?.64:.3;c.fillRect(p.x-size/2,p.y-size/2,size,size);
    }
  }
  if(mode==='atlas'||mode==='orrery'){
    track(.34);track(.17,8); if(mode==='orrery')track(.18,-8);
    for(let k=0;k<192;k++){
      if(mode==='atlas' && k%4!==0)continue;
      const a=k*TAU/192;
      const p=shape(a), d=k%12===0?8:k%4===0?4:1.75;
      c.strokeStyle=base;c.lineWidth=.9;c.globalAlpha=k%12===0?.75:.34;
      c.beginPath();c.moveTo(p.x+3*Math.cos(a),p.y+3*Math.sin(a));c.lineTo(p.x+(3+d)*Math.cos(a),p.y+(3+d)*Math.sin(a));c.stroke();
    }
  }
  if(mode==='archipelago'||mode==='lantern'||mode==='eclipse')track(mode==='eclipse'?.13:.25);
  if(mode==='contours'||mode==='lantern') {
    const count=mode==='contours'?11:5;
    for(let k=-count;k<=count;k++){
      c.strokeStyle=base;c.globalAlpha=(.09+.09*Math.cos(k*.3))*(mode==='lantern'?1.1:1.26);
      c.lineWidth=k===0?1:.75;
      path(c,180,u=>{
        const a=u*TAU,delta=scale*(k*3.8+(20+Math.sin(a*5+t*.22)*17)*Math.sin(k*.22+a*3-t*.18));
        return {x:(rx+delta)*Math.cos(a),y:(ry+delta)*Math.sin(a)};
      });
    }
  }
  if(mode==='prism') {
    for(let n=0;n<3;n++){
      c.strokeStyle=base;c.globalAlpha=.4-n*.07;c.lineWidth=.9;
      path(c,8,u=>shape(u*TAU+t*.155+n*.125));
    }
  }
  centers.forEach(({x,y},i)=>{
    const a=Math.atan2(y/ry,x/rx);
    const color=(light?tint:ink)[i];
    c.strokeStyle=c.fillStyle=color;
    const stream=(u,phase=0)=>{
      const fade=(1-u)**1.2;
      const angle=a+u*(.22+2.8*u)+phase*Math.sin(u*Math.PI);
      return { x:Math.cos(angle)*((rx-r)*fade+r), y:Math.sin(angle)*((ry-r)*fade+r) };
    };
    if(['helix','swarm','atlas'].includes(mode)){
      const bands=mode==='helix'?15:mode==='swarm'?0:1;
      c.lineWidth=.85;
      for(let k=0;k<bands;k++){
        c.globalAlpha=bands===1?.26:.08+.14*Math.pow(Math.cos(k*.25+t*.24),4);
        if(mode==='atlas') c.setLineDash([3,6]);
        path(c,90,u=>stream(u, .17*Math.sin(k*.26+u*5+t*.4)*(bands===1?0:1)));
        c.setLineDash([]);
      }
      const n=mode==='swarm'?350:mode==='atlas'?18:44;
      for(let k=0;k<n;k++){
        const u=frac(k*.61803+t*(.068+frac(k*.1424)*.067));
        const p=stream(u, (frac(k*.421)-.5)*(mode==='swarm'?.24:.03));
        const s=(.68+frac(k*.314)*1.9)*(.65+scale*.45);
        const spread=mode==='swarm'?scale*17:0;
        c.globalAlpha=(.22+.61*frac(k*.33))*(.75+.25*Math.sin(k+t*1.8));
        c.fillRect(p.x+spread*Math.sin(k*3),p.y+spread*Math.cos(k),s,s);
      }
    }
    if(mode==='prism'){
      for(let j=1;j<=3;j++){
        const p=shape(a+j*Math.PI/4);
        c.globalAlpha=.34;c.lineWidth=1;
        c.beginPath();c.moveTo(x,y);c.lineTo(p.x,p.y);c.stroke();
      }
    }
    if(mode==='eclipse') {
      c.globalAlpha=.09;
      const g=c.createLinearGradient(0,0,x,y);
      g.addColorStop(0,color+'00');g.addColorStop(.78,color);g.addColorStop(1,color+'00');
      c.fillStyle=g;
      const d=Math.hypot(x,y);
      c.beginPath();c.moveTo(0,0);c.lineTo(x-y/d*60*scale,y+x/d*60*scale);c.lineTo(x+y/d*60*scale,y-x/d*60*scale);c.fill();
    }
    if(['eclipse','lantern','archipelago','orrery'].includes(mode)){
      const tail=mode==='archipelago'?1.1:.68;
      const end=shape(a-tail);
      const g=c.createLinearGradient(x,y,end.x,end.y);
      g.addColorStop(0,color);g.addColorStop(1,color+'00');
      c.strokeStyle=g;c.globalAlpha=.8;c.lineWidth=1.55;
      path(c,48,u=>shape(a-u*tail));
      if(mode==='lantern') {
        c.globalAlpha=.26;c.lineWidth=1.1;
        for(let k=-2;k<=2;k++)path(c,70,u=>stream(u,.1*Math.sin(u*6+t*.32+k)));
      }
    }
    if(['mosaic','atlas','archipelago','swarm'].includes(mode)){
      for(let j=0;j<(mode==='swarm'?110:39);j++){
        const u=frac(j*.618+t*.15),b=a-u*1.25;
        const spread=(4+19*u)*scale;
        const p=shape(b);
        const side=mode==='mosaic'?Math.max(1.5,Math.round(7*scale*(1-u))):1+frac(j*.4)*2;
        c.globalAlpha=.88*(1-u);c.fillStyle=j%5===0?(light?'#809917':'#dfff69'):color;
        c.fillRect(p.x+spread*Math.sin(j*7.6),p.y+spread*Math.cos(j*2.33),side,side);
      }
    }
  });
  c.restore();
}
