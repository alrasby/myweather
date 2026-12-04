/** Transparent comfort ranking over validated IFS/AIFS output. This is a
 * deterministic decision rule using AI-model data, not learned safety advice. */
import type {AiForecastHour} from './aiForecastComparison.ts';
import {solarDaylight} from './astro.ts';
export type MapActivityProfile='walk'|'photo';
export type ActivityWindow=Readonly<{time:number;temperatureMin:number;temperatureMax:number;windMax:number;rainMax:number;score:number}>;
export function rankMapActivityHours(hours:readonly AiForecastHour[],start:number,profile:MapActivityProfile,lat:number,lon:number):ActivityWindow[]{
 if(![start,lat,lon].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180)return [];
 const result:ActivityWindow[]=[];
 for(const hour of hours){
  if(hour.validTime<start||hour.validTime>=start+24*3600000||hour.models.length!==2)continue;
  const temperatures=hour.models.map(m=>m.temperatureC),windMax=Math.max(...hour.models.map(m=>m.windKmh)),rainMax=Math.max(...hour.models.map(m=>m.rainMm));
  const temperatureMin=Math.min(...temperatures),temperatureMax=Math.max(...temperatures);
  if(![temperatureMin,temperatureMax,windMax,rainMax].every(Number.isFinite))continue;
  // Return no slot rather than suggesting activity through obvious extremes.
  if(rainMax>.5||windMax>30||temperatureMax>34||temperatureMin<5)continue;
  if(profile==='photo'&&!solarDaylight(lat,lon,hour.validTime))continue;
  const comfort=Math.max(0,temperatureMax-27)+Math.max(0,16-temperatureMin);
  const score=comfort*2+windMax*.25+rainMax*15+(temperatureMax-temperatureMin)*.5;
  result.push({time:hour.validTime,temperatureMin,temperatureMax,windMax,rainMax,score});
 }
 const chosen:ActivityWindow[]=[];
 for(const item of result.sort((a,b)=>a.score-b.score||a.time-b.time)){
  if(!chosen.some(prev=>Math.abs(prev.time-item.time)<2*3600000))chosen.push(item);
  if(chosen.length===3)break;
 }
 return chosen;
}
