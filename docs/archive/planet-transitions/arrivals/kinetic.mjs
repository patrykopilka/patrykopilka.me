const {PI,sin,cos,min,max,hypot,abs,pow,floor,sqrt,round} = Math;
const TAU=2*PI;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=x=>max(0,min(1,x));
function ease(a,b,p){const t=clamp((p-a)/(b-a));return t*t*(3-2*t)}
function sequence(n){return ()=> (n=n*16807%2147483647)/2147483647}
function glow(c,x,y,rx,ry,color,strength,turn=0){
 if(strength<=0||rx<=0||ry<=0)return;
 c.save();c.translate(x,y);c.rotate(turn);c.scale(rx,ry);
 const g=c.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,color);g.addColorStop(.12,color+'bb');g.addColorStop(.43,color+'43');g.addColorStop(1,color+'00');
 c.globalAlpha*=clamp(strength);c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
const rand=sequence(21263);
const dust=Array.from({length:950},()=>[rand(),rand(),rand(),rand(),rand()]);

// Draw the actual hand-lettered paths, including capitals shared with the monogram.
function signaturePath(svg,c){
 function visit(root){
   if(root.tagName==='path'){
     c.lineCap=c.lineJoin='round';c.lineWidth=+(root.getAttribute('stroke-width')||4.3);
     const path=new Path2D(root.getAttribute('d'));
     if(root.getAttribute('fill'))c.fill(path);
     if(root.getAttribute('stroke')!=='none')c.stroke(path);
     return;
   }
   c.save();
   const tr=root.transform?.baseVal?.[0]?.matrix;
   if(tr)c.transform(tr.a,tr.b,tr.c,tr.d,tr.e,tr.f);
   if(root.tagName==='use'){
     c.translate(root.x.baseVal.value,root.y.baseVal.value);
     visit(svg.ownerDocument.querySelector(root.getAttribute('href')));
   }else for(const child of root.children)visit(child);
   c.restore();
 }
 const b=svg.getBoundingClientRect();
 c.save();c.translate(b.x,b.y);c.scale(b.width/769,b.height/142);
 for(const el of svg.children)visit(el);
 c.restore();
}
function signatureType(h,c){
 const doc=h.ownerDocument, walker=doc.createTreeWalker(h,4), range=doc.createRange();
 let node;
 while((node=walker.nextNode())){
   const style=doc.defaultView.getComputedStyle(node.parentElement);
   c.font=style.fontStyle+' '+style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
   const metrics=c.measureText('Hg');
   const baseline=(metrics.fontBoundingBoxAscent-metrics.fontBoundingBoxDescent)*.5;
   const skew=style.transform==='none'?0:new DOMMatrix(style.transform).c;
   for(let i=0;i<node.length;i++){
     let char=node.data[i];if(!char.trim())continue;
     if(style.textTransform==='uppercase')char=char.toUpperCase();
     range.setStart(node,i);range.setEnd(node,i+1);
     const b=range.getBoundingClientRect();if(!b.width)continue;
     c.save();c.translate(b.x+abs(skew)*b.height/2,b.y+b.height*.5);
     c.transform(1,0,skew,1,0,0);c.fillText(char,0,baseline);c.restore();
   }
 }
}
function letters(s){
 const {w,h,heading,sprite,planet:o}=s;
 // The canvas belongs to the destination so its own webfonts are available.
 const plane=heading.ownerDocument.createElement('canvas');
 const scale=min(2,3000/w);
 plane.width=round(w*scale);plane.height=round(h*scale);
 const c=plane.getContext('2d',{willReadFrequently:true});
 c.scale(scale,scale);c.fillStyle=c.strokeStyle='#fff';
 const svg=heading.querySelector('svg');
 if(svg)signaturePath(svg,c);else signatureType(heading,c);
 const data=c.getImageData(0,0,plane.width,plane.height).data;
 const ink=[],sphere=[],dice=sequence(413);
 let left=w,right=0,top=h,bottom=0;
 for(let i=0;i<data.length;i+=4)if(data[i+3]>70){
   const x=(i/4%plane.width)/scale,y=floor(i/4/plane.width)/scale;
   left=min(x,left);right=max(x,right);top=min(y,top);bottom=max(y,bottom);
   ink.push([x,y]);
 }
 const sphereData=sprite.getContext('2d').getImageData(0,0,sprite.width,sprite.height).data;
 for(let i=0;i<sphereData.length;i+=8)if(sphereData[i+3]>120&&sphereData[i+1]>42){
   const x=(i/4%sprite.width)/sprite.width-.5,y=floor(i/4/sprite.width)/sprite.height-.5;
   sphere.push([x*3.84*o.r,y*3.84*o.r]);
 }
 const center={x:(left+right)*.5,y:(top+bottom)*.5};
 const factor=min(2.1,max(1,w*.72/max(right-left,10)),h*.4/max(bottom-top,10));
 const grains=[];
 const n=min(5400,max(1850,ink.length*.043+1600));
 for(let i=0;i<n;i++){
   const [x,y]=ink[floor(dice()*ink.length)]??[s.target.x,s.target.y];
   const [sx,sy]=sphere[floor(dice()*sphere.length)]??[0,0];
   const delay=.017+dice()*.21+.094*(x-left)/max(1,right-left),flight=.31+dice()*.17;
   const lane=(i%4-1.5)/1.5, turn=dice()*TAU, energy=dice();
   grains.push({x:x-center.x,y:y-center.y,sx,sy,delay,flight,lane,turn,energy});
 }
 return {center,plane,factor,grains,wide:right-left};
}
export function signature(s){
 const {w,h,p,ctx:c,planet:o,home,dest,color,light}=s;
 const {center,plane,factor,grains,wide}=s.cache.letters??=letters(s);
 const land=ease(.615,.94,p),assemble=ease(.43,.73,p),end=ease(.745,.95,p);
 const destAlpha=ease(.70,.969,p);
 home.style.opacity=1-ease(.01,.57,p);
 dest.style.opacity=destAlpha;
 const centerX=mix(w*.5,center.x,land),centerY=mix(h*.475,center.y,land);
 const size=mix(factor,1,land);
 dest.style.transformOrigin=center.x+'px '+center.y+'px';
 dest.style.transform='translate('+(centerX-center.x)+'px,'+(centerY-center.y)+'px) scale('+size+')';
 const unit=min(w,h);
 glow(c,centerX,centerY,min(w,wide*size*.83),unit*.33,color,.105*ease(.13,.58,p)*(1-end));
 const colors=['#f5fffe',color,'#68ffee','#a5ffc3','#dcffd7'];
 if(p<.47)s.globe(o.x,o.y,o.r*(1+.07*sin(p*9)),1-ease(.07,.435,p));
 c.save();
 const shine=1-end;
 for(let j=0;j<grains.length;j++){
   const g=grains[j];
   const q=clamp((p-g.delay)/g.flight);if(!q)continue;
   const t=q*q*(3-2*q),bend=sin(t*PI);
   const x0=o.x+g.sx,y0=o.y+g.sy;
   const X=centerX+g.x*size,Y=centerY+g.y*size;
   const twist=(g.lane*.85+.2*t)*PI+q*3.9;
   const d=unit*(.10+g.lane*.064+g.energy*.038);
   const dx=cos(twist)*d+cos(g.turn)*unit*.022;
   const dy=sin(twist)*d+sin(g.turn)*unit*.024+g.lane*unit*.103;
   const x=mix(x0,X,t)+dx*bend, y=mix(y0,Y,t)+dy*bend;
   const length=(1.05+g.energy*1.32)*min(1.15,.7+w/3100);
   c.fillStyle=colors[j%5];c.globalAlpha=(.47+.52*g.energy)*shine*ease(0,.1,q);
   if(q<1&&j%7===1){
     const lift=.046*bend;
     const ax=(X-x0+dx*PI*cos(t*PI)-sin(twist)*d*2.3*bend)*lift;
     const ay=(Y-y0+dy*PI*cos(t*PI)+cos(twist)*d*2.3*bend)*lift;
     c.lineWidth=.84;c.strokeStyle=colors[j%5]+'99';
     c.beginPath();c.moveTo(x,y);c.lineTo(x-ax,y-ay);c.stroke();
   }
   c.fillRect(x,y,length,length);
 }
 c.restore();
 if(assemble>0&&end<1){
   c.save();c.globalAlpha=.72*assemble*(1-end);
   c.translate(centerX,centerY);c.scale(size,size);c.drawImage(plane,-center.x,-center.y,w,h);c.restore();
 }
 // Remaining light rolls along the strokes before settling into their printed color.
 const sweep=ease(.485,.775,p);
 if(sweep>0&&sweep<1){
   const x=centerX+wide*size*(sweep-.5),amp=sin(sweep*PI);
   glow(c,x,centerY,unit*.2,unit*.022,color,amp*.65);
   glow(c,x,centerY,unit*.025,unit*.025,'#eaffff',amp);
 }
}

function comet(s,t){
 const {w,h,planet:o}=s;
 const sign=o.x>w/2?-1:1;
 const fy=o.y<h*.5?1:-1;
 const lead=ease(0,.32,t),fly=ease(.23,1,t);
 const x=mix(o.x,sign>0?-.06*w:1.06*w,lead)+sign*w*1.23*fly;
 const y=mix(o.y,h*.53,lead)+fy*h*(.10*sin(lead*PI)-.19*sin(fly*TAU)+.07*sin(fly*PI));
 return [x,y,sign];
}
export function slingshot(s){
 const {p,w,h,ctx:c,home,dest,planet:o,color}=s;
 const [x,y,dir]=comet(s,p), sweep=ease(.245,.946,p), glowIn=ease(.005,.23,p)*(1-ease(.82,.99,p));
 const edge=dir>0?mix(-w*.24,w*1.24,sweep):mix(w*1.24,-w*.24,sweep);
 const amp=sin(sweep*PI)*min(w,h)*.27;
 const side=v=>edge+dir*amp*(.5*cos(3.2*(v-y)/h)+.49*sin((v-y)*4.1/h+.3)-1.35*((v-y)/h)**2);
 const rim=[];
 for(let j=0;j<=80;j++){
   const v=h*j/80;rim.push([side(v),v]);
 }
 const outer=dir>0?0:w;
 const corners=[[outer,0],...rim,[outer,h]];
 home.style.opacity=1-ease(.7,.97,p);
 dest.style.opacity=ease(.225,.345,p);
 dest.style.clipPath='polygon('+corners.map(([x,y])=>x+'px '+y+'px').join(',')+')';
 if(p>.23&&p<.98){
   c.save();
   c.beginPath();for(const [a,b] of corners)c.lineTo(a,b);c.closePath();c.clip();
   const g=c.createLinearGradient(outer,0,edge,0);
   g.addColorStop(0,'#01080a00');g.addColorStop(.6,'#01080a03');g.addColorStop(1,'#052a274d');
   c.globalAlpha=glowIn;c.fillStyle=g;c.fillRect(0,0,w,h);c.restore();
   for(let j=0;j<8;j++){
     c.beginPath();for(const [a,b] of rim)c.lineTo(a+dir*(j*j*.63-1),b);
     c.strokeStyle=j===0?'#f8fff9':color;c.globalAlpha=(.92-j*.097)*glowIn;c.lineWidth=j===0?1.6:.75;
     if(!j){c.shadowColor=color;c.shadowBlur=22}
     c.stroke();
   }
   c.shadowBlur=0;c.globalAlpha=1;
 }
 const radius=o.r*(1-.71*ease(.07,.46,p))*(1-ease(.88,1,p));
 c.save();
 for(let j=0;j<dust.length;j++){
   const [u,v,q,z,k]=dust[j],dt=(.015+u*.29)*(.3+.7*ease(0,.38,p));
   const t=max(0,p-dt),[a,b]=comet(s,t),dev=(v-.5)*u**.76*min(h,w)*.136;
   const yy=b+dev+sin(u*TAU*1.5+q*9)*min(w,h)*.026*u;
   const xx=a+(k-.5)*u*min(w,h)*.10;
   const dx=(x-a)*.043*z,dy=(y-b)*.043*z;
   c.globalAlpha=(1-u)**.8*glowIn;
   c.strokeStyle=j%4?color:'#eaffff';c.lineWidth=.43+z*1.23;
   c.beginPath();c.moveTo(xx,yy);c.lineTo(xx+dx,yy+dy);c.stroke();
 }
 c.restore();
 glow(c,x,y,o.r*4.2,o.r*1.25,color,.67*glowIn);
 glow(c,x,y,o.r*5.4,2.7,'#c7f9ff',.99*glowIn);
 c.globalAlpha=1;
 s.globe(x,y,radius,1-ease(.83,.98,p),p*4);
 glow(c,x,y,radius*1.6,radius*1.6,'#ecffff',.85*ease(.274,.45,p)*glowIn);
}

// Flip the rotating disc into the face of a sheet. Project the edges with
// the same perspective as the live document, so the paper has a visible spine.
export function folio(s){
 const {p,w,h,home,dest,ctx:c,planet:o,color,key}=s;
 const size=min(w,h),toward=ease(.01,.65,p), settle=ease(.45,1,p);
 const x=mix(o.x,w/2,toward), y=mix(o.y,h/2,toward)-.07*size*sin(toward*PI);
 const hand=o.x>w/2?-1:1;
 const angle=PI*.5*hand*(1-ease(.435,.87,p));
 const roll=hand*(-.215*sin(toward*PI)-.132*(1-settle)*toward+.024*sin(settle*PI));
 const scale=mix(.52,1,settle)+.028*sin(PI*settle);
 const lens=max(w,h)*1.64;
 const paper=key==='saturn'||key==='neptune';
 const ink=paper?'#fff5dd':'#d3fff0';
 home.style.opacity=1-.87*ease(.08,.58,p)-.13*ease(.75,1,p);
 const background=sin(ease(.04,.98,p)*PI);
 glow(c,x,y,w*.7,h*.72,color,.102*background);
 function project(u,v,a=angle,b=roll,m=scale){
  const X=cos(a)*u*m,Y=v*m,Z=-sin(a)*u*m;
  return [x+(X*cos(b)-Y*sin(b))*lens/(lens-Z),y+(X*sin(b)+Y*cos(b))*lens/(lens-Z)];
 }
 const pageCorners=(a,b,m)=>[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([u,v])=>project(u*w,v*h,a,b,m));
 const polygon=pts=>{c.moveTo(...pts[0]);for(let j=1;j<pts.length;j++)c.lineTo(...pts[j]);c.closePath()};
 dest.style.opacity=p<.435?0:1;
 dest.style.transform='translate('+(x-w/2)+'px,'+(y-h/2)+'px) perspective('+lens+'px) rotateZ('+roll+'rad) rotateY('+angle+'rad) scale('+scale+')';
 dest.style.boxShadow='0 18px 52px #000a';
 if(p<.436){
   const f=ease(.03,.435,p);
   const r=mix(o.r,size*.249,ease(0,.37,p));
   const squash=cos(ease(.235,.44,p)*1.56);
   c.save();c.translate(x,y);c.rotate(roll);c.scale(max(.007,squash),1);
   s.globe(0,0,r,1,.72*f*hand);
   for(let j=0;j<5;j++){
     c.beginPath();c.arc(0,0,r*(1.04+j*.067),-1.3+f*.8+j,.3+f*5.9+j);
     c.strokeStyle=j===0?'#fff9cc':color;
     c.globalAlpha=f*(.93-.16*j);c.lineWidth=j===0?2:1;c.stroke();
   }
   c.restore();
 }
 const corners=pageCorners();
 const fan=sin(ease(.308,.96,p)*PI);
 if(fan>0){
   c.save();
   if(p>=.435){
     c.beginPath();c.rect(0,0,w,h);polygon(corners);c.clip('evenodd');
   }
   // The fanned leaves close up into the live front cover.
   for(let j=5;j>0;j--){
     const b=roll-hand*j*.048*fan;
     const a=angle+hand*j*.036*fan;
     const card=pageCorners(a,b,scale*(1-j*.016*fan));
     c.beginPath();polygon(card);
     c.globalAlpha=fan*.9;
     c.fillStyle=paper?['#705642','#b19d7c','#695942','#ebdfc5','#8d7d66'][j-1]:['#265647','#173a36','#183a2c','#12473a','#133025'][j-1];
     c.fill();
     c.globalAlpha=fan;c.strokeStyle=ink;c.lineWidth=1.15;c.stroke();
   }
   c.restore();
 }
 if(p>.435&&p<.97){
   c.save();
   c.beginPath();polygon(corners);c.clip();
   const left=project(-w*.5,0),right=project(w*.5,0);
   const g=c.createLinearGradient(...left,...right);
   g.addColorStop(0,'#050605aa');g.addColorStop(.18,'#02131222');
   g.addColorStop(.49,'#effff766');g.addColorStop(.55,'#ffffff33');
   g.addColorStop(.81,'#00000000');g.addColorStop(1,'#010b0d44');
   c.globalAlpha=1-ease(.48,.875,p);c.fillStyle=g;c.fillRect(0,0,w,h);
   c.restore();
   c.beginPath();polygon(corners);c.lineWidth=1.2;c.strokeStyle=ink;c.globalAlpha=.86*(1-ease(.73,.963,p));c.stroke();
   c.globalAlpha=1;
 }
 const f=sin(ease(.255,.585,p)*PI);
 if(f>0)glow(c,x,y,size*.065*f,size*.57,ink,f**3,roll);
}

// A phosphor trace starts as one point at the selected planet. Its mobile
// electron beam expands the actual document out from a single horizontal line.
export function signal(s){
 const {w,h,home,dest,ctx:c,p,color,planet:o}=s;
 const onset=ease(.015,.26,p),lock=ease(.208,.426,p);
 const move=ease(.085,.395,p);
 const x=mix(o.x,w/2,move), y=mix(o.y,h/2,move);
 const pop=sin(ease(.195,.49,p)*PI),open=ease(.403,.88,p);
 const radius=mix(o.r,1.5,onset);
 const half=1+open*h/2+sin(ease(.55,.93,p)*PI)*h*.075;
 const q=1-ease(.747,.98,p),white='#edfffd';
 home.style.opacity=1-ease(.078,.427,p);
 dest.style.opacity=ease(.399,.65,p);
 dest.style.clipPath='inset('+max(0,h/2-half)+'px 0)';
 dest.style.transform='scaleY('+(1-.4*(1-open))+')';
 const brightness=ease(.34,.51,p)*(1-ease(.6,.92,p));
 if(p<.29)s.globe(x,y,radius,1-ease(.2,.29,p),onset*PI*.7);
 glow(c,x,y,radius*2.6+50*onset,radius*2.6+13*onset,color,onset*q);
 if(onset>0&&q>0){
   const span=mix(o.r,w*.68,lock)*onset;
   const unit=min(1,w/700);
   const wobble=min(w,h)*.21*onset*(1-ease(.365,.55,p));
   const lower=max(0,y-half),upper=min(h,y+half);
   c.save();
   c.globalAlpha=onset*q*.53;
   const pitch=max(20,round(w/28));
   for(let i=0;i<2;i++){
     c.lineWidth=i?.75:.6;c.strokeStyle=i?color+'66':color+'33';
     c.beginPath();
     for(let off=-pitch*18;off<=pitch*18;off+=pitch){
       if(i){c.moveTo(x+off,0);c.lineTo(x+off,h)}
       else{c.moveTo(0,y+off);c.lineTo(w,y+off)}
     }
     c.stroke();
   }
   for(let k=0;k<3;k++){
     const edge=k===0?y:k===1?lower:upper;
     const power=k===0?(1-ease(.355,.515,p)):ease(.36,.47,p)*q;
     if(power<=0)continue;
     const band=c.createLinearGradient(x-span,edge,x+span,edge);
     band.addColorStop(0,color+'00');band.addColorStop(.27,color);
     band.addColorStop(.52,white);band.addColorStop(.75,color);band.addColorStop(1,color+'00');
     c.strokeStyle=band;
     for(let j=0;j<7;j++){
       c.beginPath();
       for(let i=-250;i<=250;i++){
         const f=i/250, env=(1-f*f)**3;
         const wave=wobble*env*(sin(27*f-18*p+j*.33)*.67+cos(f*70+j*.25+26*p)*.33)*(.67+.33*cos(12*f));
         const line=edge+wave*(1-j*.07)+j*1.6*env;
         c.lineTo(x+span*f,line);
       }
       c.lineWidth=(j===0?2.2:1.24)*max(.66,unit);
       c.globalAlpha=power*(1-j*.138)*onset;c.shadowColor=color;c.shadowBlur=j?0:13;c.stroke();
     }
     c.globalAlpha=1;
     glow(c,x,edge,span,6+22*pop,color,power*.9*lock);
     glow(c,x,edge,span*.77,1.6+2*pop,white,power*.96*lock);
   }
   c.shadowBlur=0;
   if(brightness>0){
     c.beginPath();c.rect(0,lower,w,upper-lower);c.clip();
     c.globalAlpha=.2*brightness;c.fillStyle=color;c.fillRect(0,lower,w,upper-lower);
     c.fillStyle='#02120f';c.globalAlpha=.36*brightness;
     for(let i=0;i<h;i+=4)c.fillRect(0,i,w,1.5);
     for(const [u,v,g,t,d] of dust){
       const xx=(u+.13*p)%1*w,yy=v*h;
       c.globalAlpha=(.2+t*.75)*brightness;
       c.fillStyle=g>.5?color:'#efffff';
       c.fillRect(xx,yy,1+d*8,.68);
     }
   }
   c.restore();
 }
}
