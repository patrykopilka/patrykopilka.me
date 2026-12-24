import {readFileSync as read,writeFileSync as write,cpSync,existsSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import {worlds} from './catalog.mjs';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const root=resolve('../..'),site=resolve('base');
if(!process.argv.includes('--quick')||!existsSync(site+'/index.html')){
  execFileSync(resolve(root,'node_modules/.bin/astro'),['build','--outDir',site],{cwd:resolve(root,'apps/web'),stdio:'inherit'});
}
mkdirSync('dist',{recursive:true});
const text=path=>read(path,'utf8');
const js=async opts=>(await build({...opts,format:'esm',minify:true,write:false,bundle:true})).outputFiles[0].text;
const paths={'home':'index.html',...Object.fromEntries(worlds.map(w=>[w.key,w.folder+'/index.html']))};
const mime={woff2:'font/woff2',png:'image/png',svg:'image/svg+xml',webp:'image/webp',jpg:'image/jpeg'};
const encode=(file,type)=>'data:'+mime[type]+';base64,'+read(file).toString('base64');
function inline(s){
 return s.replace(/\/(?:fonts|blog-assets|images)\/[A-Za-z_0-9.\/-]+\.(?:woff2|png|webp|svg)|\/favicon\.svg/g,path=>encode(site+path,path.split('.').pop()));
}
const sceneStyle=`@media(max-height:320px){
 #hero.caustic{min-height:100dvh;padding-block:5px}
 #stage[data-stardust]{min-height:0;height:calc(100svh - 120px)}
 .orbital-up{margin:0;height:34px}
}
html:root{scrollbar-width:none}html::-webkit-scrollbar{display:none}
body.home-landing{--bg:#000;--fg:#ecf1ed;--muted:#b1c2ba;--card:#08130e;--line:#274a38;--hover:#12291c;--accent:#a7f3d0;color-scheme:dark}
html[data-light] body.home-landing{--bg:#fff;--fg:#0a1912;--muted:#3f554d;--card:#f6faf8;--line:#bfd6c9;--hover:#e3f4ea;--accent:#006648;color-scheme:light}
.home-landing .caustic{--accent:#a7f3d0}
.horizon .orbit-return{position:absolute;left:clamp(1.3rem,3vw,4rem);bottom:1rem;color:#d0d8e3;font-size:.8125rem;text-underline-offset:.23em}
.horizon .orbit-return:hover{color:#fff}
@media(max-height:550px){.horizon .orbit-return{bottom:.5rem}}
[data-leaving] .planet-link strong{opacity:var(--caption)}
.planet-link[data-takeoff] .sphere{opacity:0} .planet-link[data-takeoff]::before{opacity:0}
[data-leaving] .planet-link[data-takeoff] strong{opacity:var(--chosen)}
`;
const setup=`<script>
const tone=new EventTarget();tone.matches=false;
window.tone=value=>{document.documentElement.toggleAttribute('data-light',value);if(value===tone.matches)return;tone.matches=value;tone.dispatchEvent(new Event('change'))};
const media=window.matchMedia.bind(window);window.matchMedia=q=>q.includes('prefers-color-scheme')?tone:media(q)
</script>`;
const views={};
for(const [key,path] of Object.entries(paths)){
 let page=text(site+'/'+path);
 // Use the public journal index for the latest article cards. No manuscripts or analytics.
 if(key==='neptune' && existsSync('journal.html')){
   const main=/<main\b[\s\S]*?<\/main>/;
   page=page.replace(main,()=>text('journal.html').match(main)[0]);
 }
 page=page.replace(/<script>\s*\(\(\) => \{\s*let trip;[\s\S]*?<\/script>/g,'').replace(/<script type="module" src="\/_astro\/Signature[^"]+"><\/script>/g,'');
 page=page.replace(/<!-- Cloudflare Pages Analytics -->[\s\S]*?<!-- Cloudflare Pages Analytics -->/g,'')
   .replace(/<link rel="(?:modulepreload|preload)"[^>]*>/g,'')
   .replace(/<link rel="stylesheet" href="([^"]+)"[^>]*>/g,(_,path)=>'<style>'+text(site+path).replaceAll('url(./','url('+path.slice(0,path.lastIndexOf('/')+1))+'</style>')
   .replace('</head>',()=>'<style>'+sceneStyle+'</style>'+(key==='home'?setup:'')+'</head>');
 const scripts=[];
 page=page.replace(/<script type="module" src="(\/_astro\/[^"]+)"><\/script>/g,(_,path)=>{scripts.push(path);return ''});
 const compiled=key==='neptune'?text(site+scripts[0]):scripts.length?await js({stdin:{contents:scripts.map(entry=>'import ".'+entry+'";').join('\n'),resolveDir:site}}):'';
 page=page.replace('</body>',()=>'<script type="module">'+compiled+'</script></body>');
 if(key==='home')page=page.replaceAll('window.location.assign(', 'window.top.location.assign("https://patrykopilka.me"+');
 // The original fragment scroller can run inside srcdoc, but has no URL of its own.
 views[key]=inline(key==='home'?page.replaceAll('history.pushState(', 'void('):page);
 write('dist/'+key+'.html',page);
}
for(const name of ['images','blog-assets','fonts','favicon.svg','licenses'])if(!existsSync('dist/'+name))cpSync(site+'/'+name,'dist/'+name,{recursive:true});
const ui=await js({entryPoints:['studio.mjs']});
const html=text('studio.html').replace('</head>',()=>'<style>'+text('studio.css')+'</style></head>');
const attach=(doc,pre)=>doc.replace('</body>',()=>pre+'<script type="module">'+ui+'</script></body>');
write('dist/index.html',attach(html,''));
if(existsSync('thumbs/saturn-10.jpg')){
 cpSync('thumbs','dist/thumbs',{recursive:true});
 const thumbs=Object.fromEntries(worlds.map(({key})=>[key, Array.from({length:10},(_,i)=>encode('thumbs/'+key+'-'+String(i+1).padStart(2,'0')+'.jpg','jpg'))]));
 write('Homeward.html',attach(inline(html),'<script>window.embedded='+JSON.stringify({views,thumbs}).replaceAll('<','\\u003c')+'</script>'));
}
