// Two ways home, one continuous sheet and one cut into triangular facets.
const {PI,cos,sin,hypot,atan2,min,max,abs,floor,sqrt}=Math, tau=2*PI;
const mix=(a,b,t)=>a+(b-a)*t;
function E(a,b,x){const u=min(1,max(0,(x-a)/(b-a)));return u*u*(3-2*u)}
const times=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
function dice(i){const z=sin(734.1*i+27)*30292.192;return z-floor(z)}
function glow(c,x,y,r,ink,a,v=1,angle=0){
 if(a<=0||r<.1)return;
 c.save();c.translate(x,y);c.rotate(angle);c.scale(r,r*v);c.globalAlpha*=min(a,1);
 const grad=c.createRadialGradient(0,0,0,0,0,1);
 grad.addColorStop(0,ink);grad.addColorStop(.12,ink+'bb');grad.addColorStop(.55,ink+'28');grad.addColorStop(1,ink+'00');
 c.fillStyle=grad;c.fillRect(-1,-1,2,2);c.restore();
}
function flash(c,x,y,r,ink,a,turn=0){
 glow(c,x,y,r*.66,ink,a*.6);
 glow(c,x,y,r,'#ffffff',a,.04,turn);
 glow(c,x,y,r*.55,'#defffe',a,.065,turn+PI/2);
}
function draw(c,tri,fill,stroke,w){
 c.beginPath();for(const P of tri)c.lineTo(P[0],P[1]);c.closePath();
 if(fill){c.fillStyle=fill;c.fill()}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
}
function lin(c,A,B,...cols){
 const g=c.createLinearGradient(A[0],A[1],B[0],B[1]);
 cols.forEach((v,i)=>g.addColorStop(i/(cols.length-1),v));return g;
}
const ink={earth:'#316199',jupiter:'#0c7858',neptune:'#795142',saturn:'#345395'};

// A banked teardrop and a sweeping turn onto the tangent of the orbit.
// The path is evaluated again for the wake, so scrubbing leaves no ghosts.
function flight(s,t){
 const {w,h,planet}=s, d=min(w,h);
 const a=tau*E(.39,.78,t), k=E(.63,.97,t),k2=E(.33,.65,t);
 // Narrow portraits have only a small runway behind the folded wing.
 const runway=min(.305,.102+.48*(w/d-1));
 const x=w*.5+d*(-runway*E(.135,.365,t)+(runway-.015)*k2+.217*sin(a));
 const y=h*.5+d*(.127*E(.16,.4,t)+.19*(cos(a)-1)+.16*E(.64,.81,t));
 const bend=sin(k*PI);
 return [mix(x,planet.x,k)+d*.19*bend,mix(y,planet.y,k)-d*.119*bend];
}
function wake(s){
 const {ctx:c,p,w,h,color,light}=s, d=min(w,h);
 const u=E(.355,.55,p)*(1-E(.8,.998,p));
 if(!u)return;
 c.save();
 const path=times(116,i=>flight(s,mix(.32+.30*E(.76,.998,p),p,i/115)));
 c.lineJoin='round';c.lineCap='round';
 for(const [weight,col,alpha] of [[.022,color,.065],[.009,color,.15],[.0025,light?'#0a9769':'#b0ffe5',.8]]){
   c.globalAlpha=u*alpha;c.lineWidth=max(.9,d*weight);c.strokeStyle=col;c.beginPath();
   for(const [x,y] of path)c.lineTo(x,y);c.stroke();
 }
 c.setLineDash([.01*d,.012*d]);c.globalAlpha=u*.8;c.lineWidth=1.04;c.strokeStyle='#ffffff';c.stroke();
 for(let i=0;i<192;i++){
   const q=dice(i+34), [x,y]=path[floor(115*q)];
   const v=d*(.007+.07*(1-q))*dice(i+897);
   c.globalAlpha=u*dice(i+2);c.fillStyle=i%3?color:'#fcffee';
   c.fillRect(x+v*cos(i*4+p*3),y+v*sin(i*4+p*3),1+q,1+q);
 }
 c.restore();
}
function jet(s,x,y,a,scale,fold){
 const {p,ctx:c,key,heading}=s;
 const roll=.12*sin(p*tau*2)+.62*E(.19,.47,p)-.37*sin(E(.36,.90,p)*tau*2);
 const pitch=.24*E(.15,.35,p)+.16*cos(p*tau*2), l=cos(roll),m=sin(roll);
 // Perspective divide follows both the wing roll and the angle of attack.
 function point(X,Y,Z=0){
   const z=Z*l+Y*m, b=X*sin(pitch)+z*cos(pitch), k=scale/(1-b*.28);
   const dx=(X*cos(pitch)-z*sin(pitch))*k,dy=(Y*l-Z*m)*k;
   return [dx*cos(a)-dy*sin(a)+x,dx*sin(a)+dy*cos(a)+y,b];
 }
 const crease=E(.06,.68,fold);
 const nose=point(mix(.784,1.04,fold),0,.04*fold);
 const keel=point(mix(-.784,-.37,fold),0,-.3*fold);
 const glint=point(-.05,0,.03*fold);
 const cm=ink[key];
 c.save();c.lineJoin='round';
 for(const side of [-1,1]){
   const root=point(mix(-.784,-.51,fold),side*.116,.115*fold);
   const corner=point(mix(-.784,-.854,fold),side*mix(.524,.663,fold),(.024+.03*sin(p*12))*fold);
   const tip=point(mix(.784,1.04,fold),side*.524*(1-fold),.04*fold+sin(fold*PI)*.45);
   const inner=[nose,root,keel];
   const wing=[nose,tip,corner,root];
   const grad=lin(c,root,keel,side<0?'#a4bfc7':'#697d92','#233c57','#e6f4ea');
   draw(c,inner,grad,'#112f47',.75);
   draw(c,wing,lin(c,root,tip,...(side<0?['#a3bfc3','#deebeb','#fffef1']:['#e2f1ec','#fffff7','#e7ecdf'])),'#41586c',.82);
   // Local print coordinates on each wing, clipped by its folding edge.
   c.save();c.clip();
   c.transform(nose[0]-root[0],nose[1]-root[1],corner[0]-root[0],corner[1]-root[1],root[0],root[1]);
   c.globalAlpha*=.63*crease;
   c.fillStyle=cm;
   for(let j=0;j<15;j++)c.fillRect(-.04,.04+.07*j,1.18,.002);
   c.fillStyle='#b9774e';c.fillRect(.105,0,.0019,1.05);
   c.fillStyle=cm;
   if(side<0){
     c.translate(.136,.374);c.scale(.362,-1);
     c.font='italic 0.125px Georgia,serif';
     c.fillText(heading.textContent.trim(),0,0,.99);
   }else{
     c.fillRect(0,.021,1,.015);
     c.translate(.133,.195);c.scale(.32,1);
     c.fillStyle='#123a51';c.font='bold 0.104px monospace';
     c.fillText(key.toUpperCase(),0,0);
     c.fillStyle=cm;
     for(let j=0;j<4;j++)c.fillRect(0,.059+j*.055,1.13-.13*j,.013);
     // A small navigation mark, cut into a roundel.
     c.beginPath();c.arc(.106,.387,.112,0,tau);c.strokeStyle=cm;c.lineWidth=.011;c.stroke();
     c.beginPath();c.ellipse(.106,.387,.153,.048,-.42,0,tau);c.stroke();
     c.beginPath();c.arc(.106,.387,.056,0,tau);c.fill();
   }
   c.restore();
   const lip=point(mix(-.784,-.705,fold),side*mix(.524,.51,fold),.12*fold);
   draw(c,[corner,tip,nose,lip],lin(c,corner,nose,'#577687a6','#c7d5d4d0','#ffffffe0'),'#f5fffc',.64);
   draw(c,[nose,root,glint],side<0?'#2238563b':'#1a3a4611',null);
   c.strokeStyle=side<0?'#e9fffd':'#fff';c.lineWidth=.9;
   c.beginPath();c.moveTo(...root);c.lineTo(...nose);c.stroke();
 }
 glow(c,nose[0],nose[1],.18*scale,'#bdffec',.74*fold);
 flash(c,nose[0],nose[1],.117*scale,'#ccffeb',fold,-.2);
 c.restore();
}
export function airplane(s){
 const {p,w,h,ctx:c,home,dest,planet:o,color}=s, d=min(w,h);
 const start=E(.003,.238,p),fold=E(.126,.376,p), launch=E(.305,.681,p), arrive=E(.77,.948,p);
 home.style.opacity=E(.26,.877,p);
 const [x,y]=flight(s,p), q=flight(s,p-.0005), r=flight(s,p+.0005);
 const sx=mix(w,d*.627,start),sy=mix(h,d*.42,start);
 dest.style.transformOrigin='50% 50%';
 dest.style.transform='translate('+(x-w/2)+'px,'+(y-h/2)+'px) rotate('+(-.16*start)+'rad) scale('+sx/w+','+sy/h+')';
 dest.style.opacity=1-E(.135,.226,p);
 dest.style.boxShadow='0 0 0 3px #d1ffed';
 glow(c,x,y,d*.59,'#87fbd7',.16*start*(1-arrive));
 const halo=E(.74,.902,p)*(1-E(.90,1,p));
 glow(c,o.x,o.y,o.r*3.6,color,.42*halo);
 s.globe(o.x,o.y,o.r*(1+.21*halo),E(.695,.94,p));
 wake(s);
 let a=atan2(r[1]-q[1],r[0]-q[0]);
 // Match the first turn to the crease, and hold a confident pitch at takeoff.
 a=mix(-.16*start-.17*fold,a,E(.393,.458,p));
 const size=mix(1,mix(.348,.109,E(.689,.97,p)),launch)*(1-.96*arrive);
 c.save();c.globalAlpha=E(.113,.222,p)*(1-E(.883,.961,p));
 if(c.globalAlpha>0)jet(s,x,y,a,.5*min(sx/.784,sy/.524)*size,fold);
 c.restore();
 flash(c,o.x,o.y,3.3*o.r,color,halo,-.32);
}

// A faceted trefoil. A tube with a rotating triangular section uses the same
// set of vertices as the departing paper and the sphere at the end.
const slices=60, edges=8;
function knot(i,j){
 const u=tau*i/slices,v=tau*j/edges+.24*sin(3*u);
 const x=sin(u)+2*sin(2*u), y=cos(u)-2*cos(2*u), z=-sin(3*u);
 const dx=cos(u)+4*cos(2*u),dy=-sin(u)+4*sin(2*u),dz=-3*cos(3*u);
 const l=hypot(dx,dy), n=hypot(l,dz);
 const a=.517*cos(v),b=.517*sin(v);
 return [x+a*dy/l+b*dz*dx/(l*n),y-a*dx/l+b*dz*dy/(l*n),z-b*l/n];
}
function mesh(){
 const vertices=[],faces=[];
 for(let i=0;i<=slices;i++)for(let j=0;j<=edges;j++){
   const k=i*(edges+1)+j;
   const u=tau*i/slices,v=PI*(j/edges-.5);
   vertices.push({knot:knot(i,j),ball:[cos(u)*cos(v),sin(v),sin(u)*cos(v)],
     paper:[i/slices,j/edges]});
   if(i&&j){
     const l=k-edges-1;
     // Adjacent triangles in the paper share an edge in both curved forms.
     faces.push([l-1,k-1,k],[l-1,k,l]);
   }
 }
 return {vertices,faces};
}
const palettes={
 earth:['#08204c','#106aab','#389deb','#82e1ff','#f9ffdd'],
 saturn:['#251e4c','#5268a0','#a29ed5','#fcf7ce','#ffeca5'],
 jupiter:['#00292c','#036564','#4ce2cd','#8dffa8','#fff7c6'],
 neptune:['#2d1835','#702e5e','#de7663','#ffd993','#fff4ca']
};
function pane(s,tri,shine,opacity,depth,index){
 const {ctx:c,key,color}=s;
 const [a,b,d]=tri, ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],
       vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
 let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
 const l=hypot(nx,ny,nz);
 if(l<.001||abs(nz)<.004)return;
 const back=nz<0;
 const v=(back?-1:1)/l;
 nx*=v;ny*=v;nz*=v;
 const q=nx*.27+ny*-.48+nz*.83;
 const rim=(1-nz)**2, spec=max(0,q)**24;
 // Cold strip lights in the reflected sky and a second warm bounce below.
 const strip=max(0,1-abs((ny*nz*2+.05)*7.6))**2;
 const across=max(0,1-abs((nx*nz*2-.23)*9.4))**2;
 const intensity=min(1,.55*rim+.82*spec+.9*strip+.65*across);
 const palette=palettes[key];
 const tint=palette[min(4,max(0,floor((.49+.39*ny+.12*nx+.11*depth)*5)))];
 const accent=palette[2+index%3],gloss=intensity>.54?'#ffffff':index%3===0?color:accent;
 c.globalAlpha=opacity*(.34+.27*shine+.32*intensity)*(back?.66:1);
 const base=lin(c,a,d,tint,(index%4===1?accent:palette[0]),gloss);
 draw(c,tri,base,null);
 c.globalAlpha=opacity*(.075+.36*rim+.27*shine+.23*intensity);
 c.strokeStyle=intensity>.6?'#f4ffff':(index%8===1?'#e1e7fc':color);
 c.lineWidth=.62+intensity*.56;c.stroke();
 if(intensity>.21){
   c.globalAlpha=opacity*intensity*.86;
   c.fillStyle=gloss;c.fill();
   c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);
   c.lineWidth=1;c.strokeStyle='#ffffff';c.stroke();
 }
 if(intensity>.69 && index%7===1){
   c.globalAlpha=opacity;
   flash(c,a[0],a[1],min(s.w,s.h)*(.032+.049*intensity),color,intensity*.78,.23);
 }
}
export function prism(s){
 const {ctx:c,planet:o,home,dest,w,h,p,color}=s;
 const d=min(w,h), cut=E(0,.12,p), join=E(.11,.45,p), lock=E(.612,.89,p), drop=E(.704,.963,p);
 const turn=(p-.49)*2.65, tilt=-.27+.47*sin(p*6.28),spin=(p-.5)*1.23;
 const cx=mix(w*.5,o.x,drop),cy=mix(h*.512,o.y,drop);
 const radius=mix(.125*d,o.r/3,drop),opacity=cut*(1-E(.818,.968,p));
 home.style.opacity=E(.439,.93,p);
 dest.style.opacity=1-E(.09,.31,p);
 dest.style.transform='scale('+(1-.094*cut)+')';
 const {vertices,faces}=s.cache.jewel??=mesh();
 const ct=cos(turn),st=sin(turn),ca=cos(tilt),sa=sin(tilt),cs=cos(spin),ss=sin(spin);
 const halo=E(.83,.914,p)*(1-E(.915,.999,p));
 if(p===0)return;
 if(p>=.968) {
   s.globe(o.x,o.y,o.r);
   return;
 }
 glow(c,cx,cy,radius*5.3,color,opacity*.195);
 glow(c,cx,cy,radius*4.9,'#80adf8',opacity*.15,.53,spin);
 const points=vertices.map(({knot:k,ball:b,paper:q})=>{
   const x=mix(k[0],b[0]*2.43,lock),y=mix(k[1],b[1]*2.43,lock),z=mix(k[2],b[2]*2.43,lock);
   const X=x*ct-z*st, Y=y*ca-(x*st+z*ct)*sa, Z=y*sa+(x*st+z*ct)*ca;
   const r=radius*14/(14-Z);
   return [cx+(cs*X-ss*Y)*r,cy+(cs*Y+ss*X)*r,Z*radius,w*(.5+(q[0]-.5)*(1-.094*cut)),h*(.5+(q[1]-.5)*(1-.094*cut))];
 });
 const glass=[];
 for(let i=0;i<faces.length;i++){
   const [a,b,z]=faces[i],A=points[a],B=points[b],C=points[z];
   const delay=dice(i)*.125;
   const t=E(.024+delay,.335+delay,p), arc=sin(PI*t);
   const flake=arc*(.48+.51*dice(i+2463))+.34*sin(lock*PI);
   const a0=dice(i+388)*tau+t*PI*.7;
   const energy=.21*d*flake;
   const theta=arc*(dice(i+753)-.5)*6;
   const sx=(A[3]+B[3]+C[3])/3, sy=(A[4]+B[4]+C[4])/3;
   const k=(1-.8*arc)*(1-t),u=cos(theta)*k,f=sin(theta)*k;
   const x0=(1-t)*sx+energy*cos(a0),y0=(1-t)*sy+energy*sin(a0);
   const depth=(A[2]+B[2]+C[2])*t/3+(dice(i+34)-.5)*energy;
   const tri=[A,B,C].map(a=>[
      x0+a[0]*t+(a[3]-sx)*u-(a[4]-sy)*f,
      y0+a[1]*t+(a[4]-sy)*u+(a[3]-sx)*f,
      a[2]*t+(a[4]-sy)*.87*arc*sin(theta*2)
   ]);
   glass.push({tri,depth,i});
 }
 glass.sort((a,b)=>a.depth-b.depth);
 c.save();
 for(const {tri,depth,i} of glass) {
   pane(s,tri,join,opacity,depth/(radius*2),i);
 }
 c.restore();
 const dust=opacity*(.18+sin(join*PI)*.74+sin(lock*PI)*.62);
 c.save();
 for(let i=0;i<288;i++){
   const a=2.4*i+turn*(1.3+dice(i+421)),rr=radius*(1.2+dice(i)*3.85);
   const x=cx+rr*cos(a),y=cy+rr*sin(a)*.823;
   const r=.74+1.2*dice(i+47);
   c.globalAlpha=dust*dice(i+65);c.fillStyle=i%3?color:'#ebf9ff';
   c.fillRect(x,y,r,r);
 }
 c.restore();
 s.globe(cx,cy,mix(radius*2.39,o.r,drop),E(.736,.952,p),-.4*(1-drop));
 flash(c,o.x,o.y,3.64*o.r,color,.87*halo,-.32);
}
