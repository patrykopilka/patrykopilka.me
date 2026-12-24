export const worlds = [
  ['earth','About','about','#5ff6aa'],
  ['jupiter','Projects','projects','#73f6aa'],
  ['neptune','Writing','blog','#67efff'],
  ['saturn','Résumé','resume','#e0fc69'],
].map(([key,label,folder,color])=>({key,label,folder,color}));
export const catalog=[
 ['signature','Signature','The planet scatters into the lettering of the next page.',1990],
 ['atmosphere','Atmosphere','Dive toward the surface until the horizon fills the screen.',1870],
 ['slingshot','Slingshot','A comet pulls the page across the sky in its wake.',1520],
 ['genesis','Genesis','A wave of living Firefly cells grows from the planet.',1680],
 ['atlas','Atlas','A wireframe globe unfolds into a flat map of the page.',1980],
 ['gravity','Gravity','Spiral into the black hole and come out on the other side.',1980],
 ['folio','Folio','The planet flips into a page that settles like a sheet of paper.',1530],
 ['ripple','Ripple','The planet drops into a pool of light and sends out ripples.',1650],
 ['signal','Signal','A narrow beam of light scans the new page into view.',1530],
 ['sundial','Sundial','A brass compass sweeps the new page into place.',1760]
].map(([id,name,detail,ms],i)=>({id,name,detail,ms,i,no:String(i+1).padStart(2,'0')}));
