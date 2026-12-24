// Singularity studies. Coordinates throughout are CSS pixels.
const {PI, sin, cos, sqrt, hypot, abs, ceil, max, min, round, floor} = Math;
const TAU = 2 * PI;
const mix = (a,b,t) => a+(b-a)*t;
const clamp = n => max(0,min(1,n));
function ease(a,b,p){
  const t=clamp((p-a)/(b-a));
  return t*t*(3-2*t);
}
function seed(n){return ()=> (n=n*16807%2147483647)/2147483647;}
function farthest(w,h,x,y){return hypot(max(x,w-x),max(y,h-y));}
function surface(w,h,read=false){
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  return canvas.getContext('2d',{willReadFrequently:read});
}
function spot(c,x,y,rx,ry,color,alpha){
  if(alpha<=0 || !rx || !ry)return;
  c.save(); c.translate(x,y); c.scale(rx,ry);
  c.globalAlpha=alpha;
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color); g.addColorStop(.14,color+'a0');
  g.addColorStop(.47,color+'33'); g.addColorStop(1,color+'00');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}

// Gravitational lens. Keep a single frozen copy of the actual scene and a
// radial lookup table. One signed distance yields both images of each planet.
function capture({w,h,core,backdrop}) {
  const k=min(1.22, sqrt(530000/(w*h))), W=round(w*k), H=round(h*k);
  const c=surface(W,H,true);
  c.drawImage(backdrop,0,0,W,H);
  const pixels=c.getImageData(0,0,W,H).data;
  const output=c.createImageData(W,H);
  const X=core.x*W/w, Y=core.y*H/h;
  const n=ceil(farthest(W,H,X,Y)*2)+4;
  const bins=new Uint16Array(W*H);
  for(let y=0,i=0;y<H;y++){
    for(let x=0;x<W;x++)bins[i++]=round(2*sqrt((x-X)**2+(y-Y)**2));
  }
  const rnd=seed(72421);
  const stars=Array.from({length:780},()=>[rnd()*TAU,rnd(),rnd(),rnd()]);
  return {c,W,H,X,Y,bins,n,pixels,output,stars,table:new Float32Array(n*6)};
}
function refract(field,R,twist,focus,light){
  const {c,W,H,X,Y,bins,n,pixels:src,output,table:t}=field;
  const dst=output.data;
  const mass=R*R*focus*1.95;
  // The signed thin-lens equation, with a radial twist that shears the
  // bright limbs into arcs. Separate red and blue slightly near the rim.
  for(let j=1;j<n;j++){
    const d=j/2, bend=mass/(d*d);
    const z=(1-bend)*(1+focus*(.42+1.55*bend));
    const spin=twist*(.07+1.32*bend);
    const lx=cos(spin),ly=sin(spin);
    const shift=focus*min(6.5,bend*5.75);
    const u=j*6;
    t[u]=z*lx; t[u+1]=z*ly; t[u+2]=shift*lx; t[u+3]=shift*ly;
    t[u+4]=min(1,1-bend*.16)*(.95+.05*focus);
    t[u+5]=ease(R*.999,R*1.04,d);
  }
  let i=0;
  const hole=2*R;
  const ink=light?1:0;
  for(let y=0;y<H;y++){
    const dy=y-Y;
    for(let x=0;x<W;x++,i++){
      const b=bins[i],o=i*4;
      if(b<=hole){dst[o+3]=0;continue;}
      dst[o+3]=255;
      const j=b*6,dx=x-X;
      const u=X+dx*t[j]-dy*t[j+1],v=Y+dy*t[j]+dx*t[j+1];
      const dX=dx*t[j+2]-dy*t[j+3], dY=dy*t[j+2]+dx*t[j+3];
      const a=t[j+4]*t[j+5];
      if(u<0 || u>=W || v<0 || v>=H){
        dst[o]=0;dst[o+1]=2;dst[o+2]=6;continue;
      }
      const v0=((v|0)*W+(u|0))*4;
      const offset=(v<4 || v>H-4 || u<4 || u>W-4)?0:(((dY/b)|0)*W+((dX/b)|0))*4;
      let r=src[v0+offset],g=src[v0+1],l=src[v0-offset+2];
      if(ink){
        // Retain the sea-green palette on a dark sky in light mode too.
        const z=255-r;
        r=(255-g)*.42;g=z*.88;l=(255-l)*.76;
      }
      dst[o]=a*r; dst[o+1]=a*g+2; dst[o+2]=a*l+5;
    }
  }
  c.putImageData(output,0,0);
}

function halo(c,r,f,phase){
  c.save();
  c.globalCompositeOperation='lighter';
  c.globalAlpha=f;
  const haze=c.createRadialGradient(0,0,r*.9,0,0,r*1.85);
  for(const [t,col] of [[0,'#00000000'],[.065,'#369aff25'],[.095,'#62ffff7a'],[.108,'#75c0ff85'],[.125,'#3a91ff46'],[.22,'#1e60e429'],[.56,'#2b20c50b'],[1,'#10207000']])haze.addColorStop(t,col);
  c.fillStyle=haze;c.fillRect(-r*2,-r*2,r*4,r*4);
  const g=c.createConicGradient(phase,0,0);
  for(const [s,col] of [[0,'#6c8bff'],[.095,'#78faff'],[.135,'#fffcd8'],[.17,'#ffd09f'],[.24,'#ec8f86'],[.4,'#7352ce'],[.53,'#6aabff'],[.61,'#e1fffe'],[.72,'#82ffff'],[.86,'#455acd'],[1,'#6c8bff']])g.addColorStop(s,col);
  c.strokeStyle=g;
  for(const [d,k,alpha] of [[1,.14,.048],[1,.06,.12],[1,.021,.33],[1,.006,1],[1.039,.005,.34],[1.048,.003,.28],[1.387,.009,.23]]){
    c.lineWidth=max(.7,r*k);
    c.globalAlpha=alpha*f;
    c.beginPath();c.arc(0,0,r*d,0,TAU);c.stroke();
  }
  for(let i=0;i<120;i++){
    const a=phase+2.4*i, b=sin(i*367);
    const rad=r*(1.006+.14*b*b);
    c.globalAlpha=(.09+.13*b*b)*f;
    c.lineWidth=.45+.8*(1-b*b);
    c.beginPath();c.arc(0,0,rad,a,a+.11+.38*b*b);c.stroke();
  }
  for(let k=0;k<2;k++){
    const angle=phase+TAU*(k?.61:.135);
    const x=cos(angle)*r, y=sin(angle)*r;
    spot(c,x,y,.38*r,.38*r,k?'#479fff':'#ffaa69',.64*f);
    spot(c,x,y,.12*r,.12*r,k?'#8dffff':'#ffd8a9',f);
    spot(c,x,y,.55*r,.009*r,k?'#88feff':'#fff2bd',f*.83);
    spot(c,x,y,.025*r,.025*r,'#ffffff',f);
  }
  c.restore();
}

export function lensing(s){
  const {ctx:c,w,h,p,home,dest,core:{x,y,r},light}=s;
  if(!p)return;
  const a=s.cache.lens??=capture(s);
  const unit=min(w,h), far=farthest(w,h,x,y);
  const approach=ease(.015,.5,p), plunge=ease(.50,1,p);
  const lens=mix(r,unit*.233,approach);
  const R=mix(lens,far*1.24,plunge*plunge);
  const amount=ease(0,.18,p);
  const reveal=ease(.48,.73,p);
  const alive=1-ease(.83,.998,p);
  dest.style.opacity=reveal;
  dest.style.transformOrigin=x+'px '+y+'px';
  dest.style.transform='scale('+mix(.84,1,ease(.48,.95,p))+')';
  home.style.opacity=1-ease(.07,.215,p);
  if(R>far*1.15)return;
  refract(a,R*a.W/w,approach*1.40+plunge*.73,ease(0,.4,p),light);
  c.save();
  c.globalAlpha=amount;
  c.drawImage(a.c.canvas,0,0,w,h);
  c.translate(x,y);
  c.globalCompositeOperation='lighter';
  for(const [angle,u,m,glint] of a.stars){
    const d=R*(1.008+.36*u*u)+far*u*u*u;
    const t=angle+approach*(R/d)**1.6*1.6+p*.05;
    c.strokeStyle=glint>.78?'#ffbfaf':glint>.34?'#9ed1ff':'#9bfdec';
    c.lineWidth=.45+glint;
    c.globalAlpha=(.12+.71*m*m)*alive*amount;
    c.beginPath();c.arc(0,0,d,t,t+(.35+mix(0,15*m*m,approach)*(R/d)**3)/d);c.stroke();
  }
  halo(c,R,amount*alive,.37+approach*1.76+plunge*1.15);
  c.restore();
}

// Firefly. Evolve a reproducible B3/S23 board in advance, then sample two
// generations as the wave passes. Seeking backwards needs no simulation.
function garden({w,h,core}){
  const step=max(8,round(min(w,h)/48),round(sqrt(w*h/9000)));
  const W=ceil(w/step),H=ceil(h/step);
  const rnd=seed(1460);
  const cells=[], initial=new Uint8Array(W*H);
  let outer=0;
  for(let j=0;j<H;j++) for(let i=0;i<W;i++){
    const x=i*step,y=j*step;
    const dx=abs(x+step*.5-core.x),dy=abs(y+step*.5-core.y);
    const distance=max(dx,dy)+.43*min(dx,dy);
    const wave=distance+step*(sin(i*.72)*cos(j*.41)+sin(i*.32+j*.63)+sin(j*.24-i*.34)*1.6);
    const rand=rnd();
    const d=max(0,wave+step*rand*1.75);
    outer=max(outer,d);
    cells.push({x,y,d,rand});
    initial[j*W+i]=+(rnd()<.38);
  }
  const boards=[initial];
  for(let n=1;n<=20;n++){
    const board=boards[n-1], next=new Uint8Array(W*H);
    for(let i=0;i<next.length;i++){
      const x=i%W,y=floor(i/W);
      let count=0;
      for(let b=max(0,y-1);b<=min(H-1,y+1);b++){
        for(let a=max(0,x-1);a<=min(W-1,x+1);a++){
          count+=+(board[b*W+a]>0);
        }
      }
      const age=board[i];
      count-=+(age>0);
      next[i]=count===3 || (count===2 && age) ? min(4,age+1) : 0;
    }
    boards.push(next);
  }
  for(const cell of cells)cell.d/=outer;
  return {W,step,cells,boards};
}

export function genesis(s){
  const {ctx:c,p,dest}=s;
  const {cells,W,step,boards}=s.cache.garden??=garden(s);
  const growth=ease(.012,.67,p)*1.13;
  const open=ease(.37,.96,p)*1.22;
  const clock=ease(0,1,p)*19;
  const frame=floor(clock), pulse=clock-frame;
  const seeds=['#103921','#e3ff6a','#86ff48','#18dc82','#0ca887'];
  const t=ease(0,1,pulse);
  const holes=[];
  const hot=[];
  let left=-1;
  for(let i=0;i<cells.length;i++){
    const {x,y,d,rand}=cells[i];
    const lead=growth-d, back=open-d;
    if(back>.08){
      if(left<0)left=x;
      if(i%W===W-1){
        holes.push('M'+left+' '+y+'H'+(x+step)+'V'+(y+step)+'H'+left+'Z');
        left=-1;
      }
      continue;
    }
    if(left>=0){
      holes.push('M'+left+' '+y+'H'+x+'V'+(y+step)+'H'+left+'Z');
      left=-1;
    }
    if(lead<=0)continue;
    const entry=ease(0,.085,lead);
    const a=boards[frame][i], b=boards[frame+1][i];
    const energy=mix(+!!a,+!!b,t);
    const flame=ease(.15,.02,lead);
    const border=ease(-.135,.035,back);
    const peak=max(flame,border);
    const light=clamp(peak*(.44+.75*rand)+energy*.82);
    const edge=(1-ease(.01,.08,back))*entry;
    const width=step*(.84+.045*peak);
    const pad=(step-width)/2;
    c.globalAlpha=entry;
    c.fillStyle='#020c0c';
    c.fillRect(x,y,step,step);
    c.globalAlpha=edge*(.28+.30*rand);
    c.fillStyle='#0c3128';c.fillRect(x+pad,y+pad,width,width);
    if(edge<.001 || light<=.015)continue;
    const shade=peak>.8 && rand>.45 ? 1 : ((t<.5?a:b)||b||a||1+floor(rand*4));
    const size=max(1,light**.45*width);
    const gap=(step-size)*.5;
    c.globalAlpha=edge*light;
    c.fillStyle=seeds[shade];
    c.fillRect(x+gap,y+gap,size,size);
    if(peak>.64 && rand>.90)hot.push(x+step/2,y+step/2,edge*light);
  }
  dest.style.opacity=1;
  dest.style.clipPath=holes.length?'path("'+holes.join('')+'")':'inset(50%)';
  if(open>=1.08)dest.style.clipPath='none';
  c.globalCompositeOperation='lighter';
  for(let i=0;i<hot.length;i+=3){
    spot(c,hot[i],hot[i+1],step*2.2,step*2.2,'#9fff34',hot[i+2]*.32);
  }
}
