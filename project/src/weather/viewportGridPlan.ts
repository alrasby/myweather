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
