export function planetPosition(i,t){
 const a=[-.84,.90,3.99,2.29][i]+t*.155;
 return [50+36*Math.cos(a),50+35*Math.sin(a)];
}

export function orbitClearance(width,height,time,nodes,card,gap=10){
 const centers=nodes.map(([hw,hh],i)=>{
  const [px,py]=planetPosition(i,time);
  const x=(px/100-.5)*width;
  let y=(py/100-.5)*height;
  if(card && Math.abs(x)<card[0]+hw+gap && Math.abs(y)<card[1]+hh+gap){
   y=(y<0?-1:1)*(card[1]+hh+gap);
  }
  return {x,y,hw,hh};
 });
 const clearance=Math.min(...centers.map(({x,y,hw,hh})=>
  Math.hypot(Math.max(0,Math.abs(x)-hw),Math.max(0,Math.abs(y)-hh))));
 return {centers,clearance};
}
