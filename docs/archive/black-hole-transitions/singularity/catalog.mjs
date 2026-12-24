export const catalog=[
 ['accretion','Accretion','Stardust spirals into the hole and writes the next heading.',2220,.377],
 ['wormhole','Wormhole','Dive through a curved tunnel of light toward the next page.',2120,.505],
 ['lensing','Lensing','Gravity bends the planets into arcs around a glassy ring.',2020,.43],
 ['genesis','Genesis','A wave of Firefly cells grows the new page one square at a time.',2090,.54],
 ['quasar','Quasar','Twin jets of gold split the sky along a diagonal.',1950,.475],
 ['orrery','Orrery','The orbits align on a star chart that plots your course.',2250,.51],
 ['tesseract','Tesseract','A spinning cube unfolds and one face becomes the page.',2190,.46],
 ['inkwell','Inkwell','Ink spills across the screen and dries into the next page.',1980,.40],
 ['roulette','Roulette','Possible pages fan out of the hole. One comes forward.',2380,.48],
 ['horizon','Horizon','The ring turns edge on and opens into a single seam of light.',1760,.333]
].map(([id,name,detail,ms,shot],i)=>({id,name,detail,ms,shot,i,no:String(i+1).padStart(2,'0')}));
export function route(path){
 const parts=path.split('/').filter(Boolean),group=parts.length===1?'Portfolio':parts.length===2?'Articles':'Topics';
 const key=parts.at(-1),topic=group==='Topics';
 const named={about:'About',resume:'Résumé',projects:'Projects',blog:'Journal',endianness:'Endianness','s390-linux-kernel':'s390x kernel','running-linux-on-ibm-z':'Linux on IBM Z','hello-world':'Hello, World','pcie':'PCIe','dma':'DMA','s390x':'s390x'};
 const label=named[key]||key.replaceAll('-',' ').replace(/^./,s=>s.toUpperCase());
 const color={about:'#67f5ae',resume:'#e2fa8e',projects:'#8dffbc',blog:'#8cf5ee'}[key]||(topic?'#c1f594':'#95eaff');
 return {key:topic?'topic-'+key:key,path,label,group,color};
}
