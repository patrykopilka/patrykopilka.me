// This local build swaps the renderer only in the review copy of the homepage.
import {build} from 'esbuild';
import {readFileSync,writeFileSync,cpSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('.',import.meta.url));
const web=path.resolve(root,'../../apps/web');
if(!process.argv.includes('--quick')){
  execFileSync('../../node_modules/.bin/astro',['build','--outDir',root+'base'],{cwd:web,stdio:'inherit'});
}
cpSync(root+'base',root+'dist',{recursive:true});
const src=web+'/src/scripts/liquid-orbit';
const contents=readFileSync(src+'/app.mjs','utf8')
  .replace('const light=window.matchMedia("(prefers-color-scheme: light)");', 'import {studio,light} from '+JSON.stringify(root+'studio.mjs')+';')
  .replace('  paintLife(c,w,h,horizon,time);','  paintLife(c,w,h,horizon,time);\n  studio.paint(time,centers,bounds,stageWidth,stageHeight,horizon);')
  .replace('size();setMotion(paused);','studio.start(refresh);size();setMotion(paused);');
if(!contents.includes('studio.paint')||!contents.includes('studio.start')) throw Error('Orbit hooks have changed');
await build({stdin:{contents,resolveDir:src,sourcefile:'orbit-preview.js'},bundle:true,format:'esm',outfile:root+'dist/studies.js'});
const html=readFileSync(root+'base/index.html','utf8')
  .replace(/\/_astro\/LiquidOrbit[^"]+\.js/,'/studies.js')
  .replace('</head>','<link rel="stylesheet" href="/studies.css"></head>')
  .replace('</body>',readFileSync(root+'controls.html','utf8')+'</body>');
if(!html.includes('/studies.js'))throw Error('Missing orbit module');
writeFileSync(root+'dist/index.html',html);
cpSync(root+'studio.css',root+'dist/studies.css');
