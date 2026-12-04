/** Wind-only bilinear/temporal sampling. One geographic footprint is shared
 * by U/V/speed; no temperature, rain or cloud reads in the particle loop. */
import type {GridField} from './types';
export type WindVector=Readonly<{u:number;v:number;spd:number}>;
const geometry=new WeakMap<GridField,{south:number;span:number}>();
const merc=(lat:number)=>Math.log(Math.tan(Math.PI/4+Math.max(-85,Math.min(85,lat))*Math.PI/360));
export function sampleWindVector(grid:GridField,lat:number,lon:number,hour:number):WindVector|null{
 if(![lat,lon,hour].every(Number.isFinite)||grid.hours<1)return null;
 if(!grid.full&&(lat<grid.south-.05||lat>grid.north+.05))return null;
 const delta=(((lon-grid.west+180)%360)+360)%360-180;
 if(!grid.full&&(delta<-.05||delta>grid.lonSpan+.05))return null;
 let geo=geometry.get(grid);
 if(!geo){const south=merc(grid.south);geo={south,span:merc(grid.north)-south||1};geometry.set(grid,geo);}
 const along=grid.full?((delta%grid.lonSpan)+grid.lonSpan)%grid.lonSpan:delta;
 const gx=along/grid.lonSpan*grid.cols-.5,gy=(merc(lat)-geo.south)/geo.span*grid.rows-.5;
 const x=Math.floor(gx),y=Math.floor(gy),tx=gx-x,ty=gy-y;
 const h=Math.max(0,Math.min(grid.hours-1,hour)),h0=Math.floor(h),h1=Math.min(grid.hours-1,h0+1),mix=h-h0;
 const at=(hourIndex:number):WindVector|null=>{
  let u=0,v=0,spd=0,total=0;
  for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
   let col=x+dx;const row=y+dy;
   if(row<0||row>=grid.rows||(!grid.full&&(col<0||col>=grid.cols)))continue;
   if(grid.full)col=((col%grid.cols)+grid.cols)%grid.cols;
   const i=(hourIndex*grid.rows+row)*grid.cols+col;
   if(!grid.ok[i])continue;
   const weight=(dx?tx:1-tx)*(dy?ty:1-ty);
   u+=grid.u[i]!*weight;v+=grid.v[i]!*weight;spd+=grid.spd[i]!*weight;total+=weight;
  }
  return total>0?{u:u/total,v:v/total,spd:spd/total}:null;
 };
 const a=at(h0),b=h1===h0?a:at(h1);
 if(!a)return b;if(!b)return a;
 return {u:a.u+(b.u-a.u)*mix,v:a.v+(b.v-a.v)*mix,spd:a.spd+(b.spd-a.spd)*mix};
}
