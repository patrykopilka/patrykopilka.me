export const catalog=[
 ['nova','Starfall','The glass breaks into four streams of stardust.'],
 ['portal','Through the glass','Pass through the opening at the heart of the trefoil.'],
 ['unwind','Unwind','Glass threads untie and wind around the black hole.'],
 ['lattice','Firefly','A tide of living cells climbs across the page.'],
 ['orbits','Grand tour','Four planets spin out of the knot along curved paths.'],
 ['prism','Prism','Beveled panes of emerald glass turn like an iris.'],
 ['tide','Undertow','The green wave field sweeps up to reveal the planets.'],
 ['warp','Lightspeed','Fly through a tunnel of stars into the solar system.'],
 ['eclipse','Totality','An eclipse crosses the glass and settles into the black hole.'],
 ['aurora','Northern lights','Drift past ribbons of light between the two screens.']
].map(([id,name,detail],index)=>({id,name,detail,index,no:String(index+1).padStart(2,'0')}));
