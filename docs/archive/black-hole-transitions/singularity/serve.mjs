import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('dist/',import.meta.url));
const types={'.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.html':'text/html; charset=utf-8','.css':'text/css','.txt':'text/plain; charset=utf-8'};
createServer(async(req,res)=>{
 try{
   const uri=new URL(req.url,'http://localhost').pathname;
   const path=resolve(dir,uri==='/'?'index.html':'.'+decodeURIComponent(uri));
   if(!path.startsWith(dir)||!types[extname(path)])throw Error();
   const data=await readFile(path);
   res.writeHead(200,{'Content-Type':types[extname(path)],'Content-Length':data.length,'Cache-Control':'no-store'});
   res.end(data);
 }catch{res.writeHead(404);res.end('Not found')}
}).listen(4386,'127.0.0.1',()=>console.log('Singularity at http://localhost:4386/?gallery=1'));
