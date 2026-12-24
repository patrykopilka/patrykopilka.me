import {build} from 'esbuild';
import {readFileSync as read, writeFileSync as write, cpSync as copy,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
const here=fileURLToPath(new URL('.',import.meta.url));
process.chdir(here);
const web=resolve('../../apps/web');
if(!process.argv.includes('--quick')||!existsSync('base/index.html')){
  execFileSync('../../node_modules/.bin/astro',['build','--outDir',here+'base'],{cwd:web,stdio:'inherit'});
}
if(!existsSync('dist') || !process.argv.includes('--quick'))copy('base','dist',{recursive:true});
const js=async entry=>(await build({entryPoints:[entry],bundle:true,write:false,format:'esm',minify:true})).outputFiles[0].text;
const src=web+'/src/scripts/liquid-orbit';
const app=read(src+'/app.mjs','utf8')
  .replace('const light=window.matchMedia("(prefers-color-scheme: light)");','const light=window.orbitTone;')
  .replace(/new IntersectionObserver\([\s\S]*?\.observe\(stage\);/, 'window.runOrbit=visible=>{inView=visible;refresh()};')
  .replace('  paintLife(c,w,h,horizon,time);','  window.orbitFrame={centers,horizon}; paintLife(c,w,h,horizon,time);')
  .replace('c?.setTransform(pixel,0,0,pixel,0,0);refresh();','c?.setTransform(pixel,0,0,pixel,0,0);if(!inView)draw();refresh();')
  .replace('const box=canvas.getBoundingClientRect()', 'const box={width:canvas.clientWidth,height:canvas.clientHeight}')
  .replaceAll('window.location.assign(pick.url)','window.top.location.assign(new URL(pick.url,document.baseURI).href)');
if(!app.includes('window.runOrbit') || !app.includes('orbitFrame'))throw Error('Missing scene hook');
const orbit=(await build({stdin:{contents:app+'\nwindow.orbitStill=()=>{size();draw()};draw();',resolveDir:src},write:false,bundle:true,minify:true,format:'esm'})).outputFiles[0].text;
const bundle=await js('scene.mjs');
const page=read('base/index.html','utf8')
  .replace(/<script type="module">function [^(]+\(\)\{return\(window.visualViewport[^]*?<\/script>/,'')
  .replace('<section id="hero"', '<div id="cinema"><section id="hero"')
  .replace('<main id="main"','<div id="sky"><main id="main"')
  .replace('</head>',()=>'<style>'+read('scene.css','utf8')+'</style><script>window.orbitTone = new EventTarget(); window.orbitTone.matches=false;</script></head>')
  .replace(/<script type="module" src="\/_astro\/LiquidOrbit[^"]+"><\/script>/,()=>'<script type="module">'+orbit+'</script>')
  .replace(/<a href="\//g,'<a target="_top" href="/')
  .replace(/<a class="planet-link"/g,'<a target="_top" class="planet-link"')
  .replace(/<a href="https:/g,'<a target="_top" href="https:')
  .replace('</footer>',()=>'</footer></div><canvas id="effect" aria-hidden="true"></canvas></div><script type="module">'+bundle+'</script>');
if(page.includes('lastWheel')||page.includes('window.visualViewport?.scale??1')||!page.includes('runOrbit'))throw Error('Check compiled scroll handlers');
write('dist/scene.html',page);
const index=read('studio.html','utf8').replace('</head>',()=>'<style>'+read('studio.css','utf8')+'</style></head>');
const ui=await js('studio.mjs');
const site=index.replace('</body>',()=>'<script type="module">'+ui+'</script></body>');
write('dist/index.html',site);
if(!existsSync('thumbs/01.jpg'))process.exit(0);
copy('thumbs','dist/thumbs',{recursive:true});
const type={woff2:'font/woff2',png:'image/png',webp:'image/webp',svg:'image/svg+xml',jpg:'image/jpeg'};
const embedded=path=>'data:'+type[path.split('.').pop()]+';base64,'+read('dist'+path).toString('base64');
const inline=html=>html
  .replace(/<link rel="preload"[^>]+>/g,'')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,path)=>'<style>'+read('dist'+path)+'</style>')
  .replace(/<script type="module" src="([^"]+)"><\/script>/g,(_,path)=>'<script type="module">'+read('dist'+path)+'</script>')
  .replace(/\/(?:fonts|images)\/[\w./-]+\.(?:png|webp|woff2)|\/favicon\.svg/g,embedded);
const offline=inline(page).replace('<head>','<head><base href="https://patrykopilka.me/">');
const thumbs=Array.from({length:10},(_,i)=>embedded('/thumbs/'+String(i+1).padStart(2,'0')+'.jpg'));
write('Passages.html',inline(site).replace('<head>',()=>'<head><script>window.frameset='+JSON.stringify(offline).replaceAll('<','\\u003c')+';window.thumbs='+JSON.stringify(thumbs)+'</script>'));
