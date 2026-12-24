import {catalog} from './catalog.mjs';
const $=id=>document.getElementById(id);
const frame=$('preview'),range=$('position'),gallery=$('gallery'),bar=$('controls'),play=$('play');
const url=new URL(location.href),params=url.searchParams;
let current=catalog.find(row=>row.id===params.get('transition')||row.no===params.get('transition'))||catalog[0];
let light=params.get('theme')==='light',ready=false,p=0,playing=false,dir=1,speed=1;
const preference=matchMedia('(prefers-reduced-motion: reduce)');
function invoke(cmd,payload){if(ready)frame.contentWindow.passages.command(cmd,payload)}
function refresh(){
 $('label').textContent=current.name;
 $('name').querySelector('b').textContent=current.no;
 $('light').setAttribute('aria-pressed',light);
 document.querySelectorAll('.choice').forEach((button,i)=>button.setAttribute('aria-pressed',i===current.index));
 params.set('transition',current.id);
 if(light)params.set('theme','light');else params.delete('theme');
 if(location.protocol!=='file:')history.replaceState(null,'',url);
 document.title=current.no+' '+current.name+' · Trefoil to Stardust';
 invoke('pick',{id:current.id,light});
}
function update(data){
 p=data.progress;playing=data.playing;
 if(data.dir)dir=data.dir;
 if(p===1)dir=-1;
 if(p===0)dir=1;
 range.value=Math.round(p*1000);
 range.style.setProperty('--p',p*100+'%');
 range.setAttribute('aria-valuetext',Math.round(p*100)+' percent to Stardust');
 const op=playing?'pause':dir>0?'play':'reverse';
 if(play.dataset.op!==op){
   play.dataset.op=op;play.querySelector('span').textContent=op==='pause'?'Pause':op==='play'?'Play':'Reverse';
 }
}
function toggle(){if(playing)invoke('pause');else invoke('go',dir>0?1:0)}
function choose(index){
 const mid=!playing&&p>.01&&p<.99;
 invoke('pause');
 current=catalog[(index+catalog.length)%catalog.length];
 if(gallery.open)gallery.close();
 if(!mid)invoke('seek',0);
 refresh();
 if(!mid&&!preference.matches)invoke('go',1);
}
function showGallery(){
 if(gallery.open){gallery.close();return}
 invoke('pause');gallery.showModal();
 const active=gallery.querySelector('[aria-pressed=true]');
 active.focus({preventScroll:true});active.scrollIntoView({block:'nearest'});
}
function hide(hidden){
 bar.hidden=hidden;$('restore').hidden=!hidden;
 if(hidden)frame.focus();
}
function shortcut(k){
 if(k==='g')showGallery();
 else if(k==='arrowleft'||k==='arrowright')choose(current.index+(k==='arrowleft'?-1:1));
 else if(/^\d$/.test(k))choose(Number(k)-1);
 else if(k==='escape'){if(gallery.open)gallery.close();else hide(false)}
 else if(!gallery.open){
  if(k===' '){toggle()}
  else if(k==='r'){invoke('seek',0);invoke('go',1)}
  else if(k==='l'){light=!light;refresh()}
  else if(k==='h')hide(!bar.hidden);
  else if(['arrowup','home','pageup'].includes(k))invoke('go',0);
  else if(['arrowdown','end','pagedown'].includes(k))invoke('go',1);
  else return false;
 }else return false;
 return true;
}
catalog.forEach(({index,name,no,detail})=>{
 const btn=document.createElement('button');btn.className='choice';btn.type='button';
 btn.innerHTML='<img alt=""><strong><span class="number">'+no+'</span>'+name+'</strong><small>'+detail+'</small>';
 btn.querySelector('img').src=window.thumbs?.[index]??'thumbs/'+no+'.jpg';
 btn.onclick=()=>choose(index);$('all').append(btn);
});
$('prev').onclick=()=>choose(current.index-1);
$('next').onclick=()=>choose(current.index+1);
$('browse').onclick=$('name').onclick=showGallery;
$('close').onclick=()=>gallery.close();
gallery.addEventListener('click',e=>{if(e.target===gallery)gallery.close()});
$('light').onclick=()=>shortcut('l');
$('hide').onclick=()=>hide(true);$('restore').onclick=()=>hide(false);
$('start').onclick=()=>invoke('go',0);$('end').onclick=()=>invoke('go',1);
play.onclick=toggle;
$('speed').onclick=()=>{
 speed=speed===1?.5:speed===.5?1.5:1;
 $('speed').textContent=speed+'×';invoke('speed',speed);
};
range.addEventListener('input',()=>{const v=+range.value/1000;dir=v<p?-1:1;invoke('seek',v)});
range.addEventListener('pointerdown',()=>invoke('pause'));
bar.addEventListener('wheel',e=>{
 if(!e.ctrlKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)&&Math.abs(e.deltaY)>3)invoke('go',+(e.deltaY>0));
},{passive:true});
addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
 if(e.target===range&&['ArrowLeft','ArrowRight','Home','End','ArrowDown','ArrowUp'].includes(e.key))return;
 if(e.key===' '&&e.target.closest('button'))return;
 if(shortcut(e.key.toLowerCase()))e.preventDefault();
});
const open=params.has('gallery'),clean=params.has('clean'),initial=params.has('at')?+params.get('at'):url.hash==='#orbital'?1:0;
params.delete('gallery');params.delete('at');
update({progress:0,playing:false});
refresh();
hide(clean);
addEventListener('message',e=>{
 if(e.source!==frame.contentWindow)return;
 const data=e.data;
 if(data.kind==='ready'){
  frame.contentWindow.addEventListener('passages-progress',ev=>update(ev.detail));
  ready=true;refresh();invoke('seek',initial);
  if(open)showGallery();
  if(params.has('play')&&!preference.matches)invoke('go',1);
  document.body.dataset.ready='';
 }
 else if(data.kind==='shortcut')shortcut(data.key);
});
if(window.frameset)frame.srcdoc=window.frameset;else frame.src='scene.html';
