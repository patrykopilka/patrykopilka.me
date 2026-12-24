export const worlds = [
  ['earth','About','about','#5ff6aa','Earth'],
  ['jupiter','Projects','projects','#73f6aa','Jupiter'],
  ['neptune','Writing','blog','#67efff','Neptune'],
  ['saturn','Résumé','resume','#e0fc69','Saturn'],
].map(([key,label,folder,color,name])=>({key,label,folder,color,name}));
export const catalog=[
 ['reprise','Reprise','The heading dissolves back into the planet that wrote it.',1990],
 ['daybreak','Daybreak','Pull back through a sunrise until the whole globe comes into view.',2100],
 ['airplane','Paper Plane','The page folds into a paper plane and banks toward its orbit.',2140],
 ['glider','Glider','Firefly cells leave the page in a flock of Conway gliders.',1910],
 ['helix','Helix','Silky ribbons of light twist together and wrap around the planet.',1950],
 ['periapsis','Periapsis','A streak of light swings around the black hole and rejoins the orbit.',2120],
 ['relay','Relay','Signals run along copper traces to a chip at the planet’s core.',1920],
 ['prism','Prism','The page splinters into glass that catches the light as it turns.',2000],
 ['sidereal','Sidereal','A star chart rotates until the constellations point home.',2130],
 ['aperture','Aperture','A mechanical iris closes on the page and opens on the planet.',1880]
].map(([id,name,detail,ms],i)=>({id,name,detail,ms,i,no:String(i+1).padStart(2,'0')}));
