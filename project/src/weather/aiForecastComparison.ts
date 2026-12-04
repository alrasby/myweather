/** Real ECMWF AIFS model output, compared with physical IFS at the SAME UTC
 * hour. Disagreement is not a calibrated probability or proof of accuracy. */
export const COMPARISON_MODELS=['ecmwf_ifs025','ecmwf_aifs025_single'] as const;
export type ModelPoint=Readonly<{model:typeof COMPARISON_MODELS[number];temperatureC:number;windKmh:number;rainMm:number}>;
export type AiForecastHour=Readonly<{validTime:number;models:readonly ModelPoint[]}>;
export type AiForecastComparison=AiForecastHour&Readonly<{fetchedAt:number;timeline?:readonly AiForecastHour[]}>;
export function comparisonUrl(lat:number,lon:number):string|null{
 if(![lat,lon].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180)return null;
 const p=new URLSearchParams({latitude:String(lat),longitude:String(lon),hourly:'temperature_2m,wind_speed_10m,precipitation',models:COMPARISON_MODELS.join(','),forecast_hours:'72',timezone:'GMT',temperature_unit:'celsius',wind_speed_unit:'kmh',precipitation_unit:'mm'});
 return 'https://api.open-meteo.com/v1/forecast?'+p;
}
export function parseAiComparison(raw:unknown,time:number,lat:number,lon:number,now=Date.now()):AiForecastComparison|null{
 if(!raw||typeof raw!=='object'||![time,now,lat,lon].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180)return null;
 const o=raw as Record<string,unknown>,hourly=o.hourly as Record<string,unknown>|undefined,units=o.hourly_units as Record<string,unknown>|undefined;
 if(!hourly||!units||!Array.isArray(hourly.time)||hourly.time.length>96||
  typeof o.latitude!=='number'||typeof o.longitude!=='number'||!Number.isFinite(o.latitude)||!Number.isFinite(o.longitude)||Math.abs(o.latitude-lat)>.6||
  Math.abs((((o.longitude-lon+180)%360)+360)%360-180)>.6||o.utc_offset_seconds!==0)return null;
 const times=hourly.time.map(t=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::00(?:\.000)?)?Z?$/.test(t)?Date.parse(t.endsWith('Z')?t:t+'Z'):NaN);
 if(times.some((t,i)=>!Number.isFinite(t)||(i>0&&t-times[i-1]!==3600000)))return null;
 const validTime=Math.floor(time/3600000)*3600000,index=times.indexOf(validTime);
 if(index<0)return null;
 const models:ModelPoint[]=[];
 for(const model of COMPARISON_MODELS){
  const values:number[]=[];
  for(const [field,unit,min,max] of [['temperature_2m','°C',-100,70],['wind_speed_10m','km/h',0,500],['precipitation','mm',0,1000]] as const){
   const key=field+'_'+model,array=hourly[key],v=Array.isArray(array)?array[index]:null;
   if(!Array.isArray(array)||array.length!==times.length||units[key]!==unit||typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)return null;
   values.push(v);
  }
  models.push({model,temperatureC:values[0]!,windKmh:values[1]!,rainMm:values[2]!});
 }
 return {validTime,fetchedAt:now,models};
}
export function comparisonTimeline(raw:unknown,time:number,lat:number,lon:number,now=Date.now()):AiForecastComparison|null{
 const selected=parseAiComparison(raw,time,lat,lon,now);if(!selected)return null;
 const times=(raw as {hourly:{time:string[]}}).hourly.time;
 const timeline:AiForecastHour[]=[];
 for(const stamp of times){
  const t=Date.parse(stamp.endsWith('Z')?stamp:stamp+'Z');
  const hour=parseAiComparison(raw,t,lat,lon,now);
  if(hour)timeline.push({validTime:hour.validTime,models:hour.models});
 }
 return {...selected,timeline};
}
const cache=new Map<string,{at:number;raw:unknown}>();
export async function fetchAiComparison(lat:number,lon:number,time:number,signal:AbortSignal):Promise<AiForecastComparison|null>{
 const url=comparisonUrl(lat,lon);if(!url||signal.aborted)return null;
 const now=Date.now(),saved=cache.get(url);
 if(saved&&now>=saved.at&&now-saved.at<10*60000)return comparisonTimeline(saved.raw,time,lat,lon,saved.at);
 const ctrl=new AbortController(),abort=()=>ctrl.abort();signal.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,15000);
 try{
  const {proxyFetch}=await import('./net.ts');
  const r=await proxyFetch(url,ctrl.signal);
  if(!r.ok||ctrl.signal.aborted)return null;
  if(Number(r.headers.get('content-length'))>100000)return null;
  const text=await r.text();if(text.length>100000||ctrl.signal.aborted)return null;
  const raw:unknown=JSON.parse(text),parsed=comparisonTimeline(raw,time,lat,lon,now);
  if(parsed){cache.set(url,{at:now,raw});if(cache.size>8)cache.delete(cache.keys().next().value!);}
  return parsed;
 }catch{return null;}
 finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
}
