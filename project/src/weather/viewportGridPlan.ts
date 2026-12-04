/** Prioritize a modest, genuine forecast grid for the visible region before
 * worldwide downloads. Sampling density never implies higher source resolution. */
export type GridView={south:number;north:number;west:number;east:number};
export function viewportBootstrap(view:GridView,saver:boolean){
 if(!Object.values(view).every(Number.isFinite)||view.north<=view.south)return null;
 const span=view.east-view.west;
 if(span<=0||span>165)return null;
 const latitudePad=Math.max(.3,(view.north-view.south)*.15),longitudePad=Math.max(.3,span*.15);
 const south=Math.max(-80,view.south-latitudePad),north=Math.min(84,view.north+latitudePad);
 if(north<=south)return null;
 const lonSpan=span+longitudePad*2;
 // Non-global sampling uses the shortest longitude arc. Wider padded views
 // must use the existing world grid rather than wrapping the wrong hemisphere.
 if(lonSpan>180)return null;
 const budget=saver?80:160;
 const aspect=Math.max(.25,Math.min(4,lonSpan/Math.max(.1,north-south)));
 const cols=Math.max(4,Math.floor(Math.sqrt(budget*aspect))),rows=Math.max(4,Math.floor(budget/cols));
 return {south,north,west:view.west-longitudePad,lonSpan,cols,rows,full:false as const};
}

/** Refine only the visible region. Sampling density does not increase native
 * model resolution. Hard point budget limits traffic. */
export function regionalGridPlan(view:GridView){
 if(!Object.values(view).every(Number.isFinite)||view.north<=view.south)return null;
 const span=view.east-view.west;if(span<=0||span>165)return null;
 const padLon=Math.max(.5,span*.25),padLat=Math.max(.4,(view.north-view.south)*.25);
 const south=Math.max(-80,view.south-padLat),north=Math.min(84,view.north+padLat);
 const west=view.west-padLon,lonSpan=span+2*padLon;
 if(north<=south||lonSpan>180)return null;
 const cell=Math.max(.25,Math.min(2.2,Math.sqrt(lonSpan*(north-south)/480)));
 let cols=Math.max(8,Math.min(48,Math.ceil(lonSpan/cell))),rows=Math.max(8,Math.min(32,Math.ceil((north-south)/cell)));
 while(cols*rows>512){if(cols>=rows&&cols>8)cols--;else if(rows>8)rows--;else break;}
 return {south,north,west,lonSpan,cols,rows,full:false as const};
}
