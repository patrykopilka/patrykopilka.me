// Wound ribbons on the two hemispheres leave gaps to reveal the hot core.
export function helix(c,i,t,light,lit) {
  const tau=2*Math.PI, tilt=[.64,-.43,-.84,.2][i], nx=Math.cos(lit-tilt), ny=Math.sin(lit-tilt);
  const col=['#39edd5','#dcff75','#45ffa8','#a8fa61'][i];
  const deep=['#005974','#46620d','#006849','#077541'][i];
  const g=c.createRadialGradient(0,0,4,0,0,74);
  g.addColorStop(0,col);g.addColorStop(.47,deep+'75');g.addColorStop(.72,col+(light?'12':'21'));g.addColorStop(1,col+'00');
  c.fillStyle=g;c.fillRect(-74,-74,148,148);
  c.rotate(tilt);
  const n=[3,5,2,6][i], waves=[2,1,3,2][i], a=t*.32+i*1.8, pitch=Math.PI/(n*2);
  const orbit=(u,s)=> {
    const v=u*n*tau, phi=Math.PI*(u-.5);
    const lat=phi+(s*pitch*.76+.13*Math.sin(v*waves+a*3))*Math.cos(phi);
    const z=Math.cos(lat)*Math.sin(v+a);
    const x=Math.cos(lat)*Math.cos(v+a),y=Math.sin(lat);
    return [x*50,y*50,z];
  };
  const strips=[];
  for(let j=0;j<n*78;j++){
    const a=j/(n*78),b=(j+1.15)/(n*78);
    const p=orbit(a,-1),q=orbit(a,1),r=orbit(b,1),s=orbit(b,-1);
    const l=(p[0]*nx+p[1]*ny)/50;
    strips.push({p,q,r,s,z:p[2],lum:.5+.5*Math.cos(a*n*14.5+t*.3)+.65*l});
  }
  strips.sort((a,b)=>a.z-b.z);
  let core=false;
  for(const {p,q,r,s,z,lum} of strips){
    if(!core && z>0){
      core=true;
      const g=c.createRadialGradient(nx*6,ny*6,2,0,0,23);
      g.addColorStop(0,'#fff');g.addColorStop(.24,'#ecffcf');g.addColorStop(.64,col);g.addColorStop(1,deep);
      c.fillStyle=g;c.beginPath();c.arc(0,0,21,0,tau);c.fill();
    }
    const glint=Math.max(.02,Math.min(1,lum*.64+z*.36));
    c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.lineTo(r[0],r[1]);c.lineTo(s[0],s[1]);c.closePath();
    c.fillStyle=deep;c.fill();
    c.fillStyle=col;c.globalAlpha=glint*(z<0?.38:.94);c.fill();
    c.globalAlpha=z<0?.42:1;
    c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(s[0],s[1]);c.lineWidth=1.45;
    c.strokeStyle=glint>.7?'#f4ffcd':col;c.stroke();
    c.globalAlpha=1;
  }
  if(i===1)for(let j=0;j<2;j++){
    c.lineWidth=j?1:2;c.strokeStyle=light?deep:col;
    c.beginPath();c.ellipse(0,0,77+j*5,12+j*3,.13,-.96,4.12);c.stroke();
  }
}
