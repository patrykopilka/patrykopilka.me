import {readFileSync as read,writeFileSync as write,existsSync,mkdirSync,copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
import {catalog,route} from './catalog.mjs';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const root=resolve('../..'),site=resolve('base');
if(!process.argv.includes('--quick')||!existsSync(site+'/index.html')){
  execFileSync(resolve(root,'node_modules/.bin/astro'),['build','--outDir',site],{cwd:resolve(root,'apps/web'),stdio:'inherit'});
}
mkdirSync('dist',{recursive:true});
const text=path=>read(path,'utf8');
const js=async opts=>(await build({...opts,format:'esm',minify:true,write:false,bundle:true})).outputFiles[0].text;
const mime={woff2:'font/woff2',png:'image/png',svg:'image/svg+xml',webp:'image/webp',jpg:'image/jpeg'};
const encode=(file,type)=>'data:'+mime[type]+';base64,'+read(file).toString('base64');
const assets={};
function inline(s){
 return s.replace(/\/(?:fonts|blog-assets|images)\/[A-Za-z_0-9.\/-]+\.(?:woff2|png|webp|svg)|\/favicon\.svg/g,path=>{
  const key=path.slice(1);
  assets[key]??=encode(site+path,path.split('.').pop());
  return '@@ASSET('+key+')';
 });
}
const sceneStyle=`
@media(max-height:320px){
 #hero.caustic{min-height:100dvh;padding-block:5px}
 #stage[data-stardust]{min-height:0;height:calc(100svh - 120px)}
 .orbital-up{margin:0;height:34px}
}
html:root{scrollbar-width:none}html::-webkit-scrollbar{display:none}
body.home-landing{--bg:#000;--fg:#ecf1ed;--muted:#b1c2ba;--card:#08130e;--line:#274a38;--hover:#12291c;--accent:#a7f3d0;color-scheme:dark}
html[data-light] body.home-landing{--bg:#fff;--fg:#0a1912;--muted:#3f554d;--card:#f6faf8;--line:#bfd6c9;--hover:#e3f4ea;--accent:#006648;color-scheme:light}
.home-landing .caustic{--accent:#a7f3d0}
html[data-stop] *,html[data-stop] *::after,html[data-stop] *::before{animation-play-state:paused!important}
`;
const setup=`<script>
const tone=new EventTarget();tone.matches=false;
window.tone=value=>{document.documentElement.toggleAttribute('data-light',value);if(value===tone.matches)return;tone.matches=value;tone.dispatchEvent(new Event('change'))};
const media=window.matchMedia.bind(window);window.matchMedia=q=>q.includes('prefers-color-scheme')?tone:media(q);
</script>`;
const views={};
const index=site+'/index.html';
const paths=JSON.parse(text(index).match(/data-destinations="([^"]+)"/)[1].replaceAll('&quot;','"'));
const routes=paths.map(route);
const order=['about','projects','blog','resume','endianness','s390-linux-kernel','running-linux-on-ibm-z','hello-world'];
routes.sort((a,b)=>(order.indexOf(a.key)+1||100)-(order.indexOf(b.key)+1||100));
for(const {key,path} of [{key:'home',path:'/home/'},...routes]){
 let page=text(site+(key==='home'?'/':path)+'index.html');
 // No cross-document handoffs or tracking in an offline frame.
 page=page.replace(/<!-- Cloudflare Pages Analytics -->[\s\S]*?<!-- Cloudflare Pages Analytics -->/g,'')
   .replace(/<script>\s*\(\(\) => \{[\s\S]*?<\/script>/g,'')
   .replace(/<script type="module" src="\/_astro\/(?:Signature|Reprise)[^"]+"><\/script>/g,'')
   .replace(/<link rel="(?:modulepreload|preload)"[^>]*>/g,'')
   .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,path)=>'<style>'+text(site+path).replaceAll('url(./','url('+path.slice(0,path.lastIndexOf('/')+1))+'</style>')
   .replace('</head>',()=>'<style>'+sceneStyle+'</style>'+(key==='home'?setup:'')+'</head>');
 const scripts=[];
 page=page.replace(/<script type="module" src="(\/_astro\/[^"]+)"><\/script>/g,(_,path)=>{scripts.push(path);return ''});
 const compiled=path.startsWith('/blog/')&&scripts.length===1?text(site+scripts[0]):scripts.length?await js({stdin:{contents:scripts.map(entry=>'import ".'+entry+'";').join('\n'),resolveDir:site}}):'';
 page=page.replace('</body>',()=>'<script type="module">'+compiled+'</script></body>');
 if(key==='home')page=page.replaceAll('history.pushState(', 'void(').replaceAll('window.location.assign(', 'window.parent.openPage(').replaceAll('orbit-paused','lab-orbit-paused');
 if(page.includes('cloudflareinsights.com'))throw Error('analytics');
 views[key]=inline(page);
}
const ui=await js({entryPoints:['studio.mjs']});
const shell=inline(text('studio.html').replace('</head>',()=>'<style>'+text('studio.css')+'</style></head>')).replace(/@@ASSET\(([^)]+)\)/g,(_,key)=>assets[key]);
const thumbs=catalog.map(({no})=>existsSync('thumbs/'+no+'.jpg')?encode('thumbs/'+no+'.jpg','jpg'):'');
// The original Roulette thumbnails are local page captures. Build title cards
// from the route list instead, so the archive needs no external screenshots.
function card({group,label,color},index){
 const paper=group!=='Portfolio';
 const ink=paper?'#232823':'#eafff2';
 const bg=paper?'#f8f4e8':'#061815';
 const accent=paper?'#257660':color;
 const title=label.replaceAll('&','&amp;').replaceAll('<','&lt;');
 const rings=Array.from({length:12},(_,i)=>
   `<circle cx="692" cy="255" r="${85+i*14}" opacity="${1-i*.064}"/>`
 ).join('');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" font-family="sans-serif" fill="${ink}">
 <rect width="800" height="500" fill="${bg}"/>
 <path stroke="${ink}" d="M44 87H756M44 411H756" opacity=".45"/>
 <g fill="none" stroke="${accent}" stroke-width="2">${rings}</g>
 <circle cx="692" cy="255" r="79" fill="${accent}"/>
 <circle cx="692" cy="255" r="74" fill="${bg}"/>
 <text x="44" y="62" font-size="25" font-weight="600">Patryk Opilka</text>
 <text x="756" y="62" text-anchor="end" font-size="22" fill="${accent}">${String(index+1).padStart(2,'0')}</text>
 <text x="44" y="207" fill="${accent}" font-size="24" letter-spacing="4">${group.toUpperCase()}</text>
 <text x="44" y="300" font-size="${Math.min(82,Math.floor(750/label.length))}" font-family="serif">${title}</text>
 <text x="44" y="460" font-size="21" letter-spacing="2">patrykopilka.me</text></svg>`;
 return 'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');
}
const photos=Object.fromEntries(routes.map((item,index)=>[item.key,card(item,index)]));
const pack=JSON.stringify({views,assets,routes,thumbs,photos}).replaceAll('<','\\u003c');
const html=shell.replace('</body>',()=>'<script>window.lab='+pack+'</script><script type="module">'+ui+'</script></body>');
write('Singularity.html',html);
copyFileSync('Singularity.html','dist/index.html');
console.log('Singularity:',routes.length,'destinations,',Object.keys(assets).length,'embedded assets,',Math.round(html.length/1e4)/100,'MB');
