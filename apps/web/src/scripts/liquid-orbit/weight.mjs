// Exact step of a critically damped spring: a gradual start without a bounce.
export function stepMass(position,velocity,target,dt){
 const frequency=target===1?4.05:7;
 const displacement=position-target;
 const spring=velocity+frequency*displacement;
 const decay=Math.exp(-frequency*dt);
 const next=target+(displacement+spring*dt)*decay;
 if(next<=0||next>=1)return [Math.min(1,Math.max(0,next)),0];
 return [next,(velocity-frequency*spring*dt)*decay];
}
