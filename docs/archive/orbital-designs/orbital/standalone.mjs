// Turn the local comparison into a single file for reopening without a server.
import {readFileSync,writeFileSync} from 'node:fs';
const fromDist=name=>readFileSync(new URL('./dist'+name,import.meta.url));
const type={woff2:'font/woff2',png:'image/png',webp:'image/webp',svg:'image/svg+xml'};
const embed=path=>'data:'+type[path.split('.').pop()]+';base64,'+fromDist(path).toString('base64');
const page=fromDist('/index.html').toString()
  .replace(/<link rel="preload"[^>]+>/g,'')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,path)=>'<style>'+fromDist(path)+'</style>')
  .replace(/<script type="module" src="([^"]+)"><\/script>/g,(_,path)=>'<script type="module">'+fromDist(path)+'</script>')
  .replace(/\/(?:fonts|images)\/[\w./-]+\.(?:png|webp|woff2)|\/favicon\.svg/g,embed)
  .replace(/href="\/(?!\/)/g,'href="https://patrykopilka.me/')
  .replaceAll('window.location.assign(pick.url)','window.location.assign("https://patrykopilka.me"+pick.url)')
  .replace(/<title>[^<]+<\/title>/,'<title>Orbital · Ten planet designs</title>');
writeFileSync(new URL('./Orbital.html',import.meta.url),page);
