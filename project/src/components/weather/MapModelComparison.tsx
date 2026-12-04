import {useEffect,useMemo,useState} from 'react';
import {fetchAiComparison,type AiForecastComparison} from '@/weather/aiForecastComparison';
import {rankMapActivityHours,type MapActivityProfile} from '@/weather/mapActivityWindows';
import {formatTemp,formatWind,formatNumber} from '@/weather/format';
import type {Lang,TempUnit,WindUnit} from '@/weather/types';
/** Numeric model analysis only: no chatbot, generated advisory or LLM request. */
export function MapModelComparison({lat,lon,time,zone,lang,temp,wind}:{lat:number;lon:number;time:number;zone:string;lang:Lang;temp:TempUnit;wind:WindUnit}){
 const [requested,setRequested]=useState(false),[data,setData]=useState<AiForecastComparison|null>(null),[status,setStatus]=useState<'idle'|'loading'|'done'|'unavailable'>('idle');
 const [profile,setProfile]=useState<MapActivityProfile>('walk');
 const hour=Math.floor(time/3600000)*3600000;
 useEffect(()=>{
  setData(null);
  if(!requested){setStatus('idle');return;}
  const ctrl=new AbortController();setStatus('loading');
  // Fetch the series once per location/request. Timeline animation must not
  // abort and restart a pending 15-second request every four seconds.
  void fetchAiComparison(lat,lon,time,ctrl.signal).then(result=>{
   if(!ctrl.signal.aborted){setData(result);setStatus(result?'done':'unavailable');}
  });return()=>ctrl.abort();
  // time selects locally from the fetched series; it is not a network key.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[lat,lon,requested]);
 const selected=data?.timeline?.find(h=>h.validTime===hour)??(data?.validTime===hour?data:null);
 const slots=useMemo(()=>rankMapActivityHours(data?.timeline??[],hour,profile,lat,lon),[data,hour,profile,lat,lon]);
 const stamp=(t:number)=>{
  try{return new Intl.DateTimeFormat(lang==='ar'?'ar-OM':'en-GB',{timeZone:zone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',numberingSystem:'latn'}).format(t);}
  catch{return new Date(t).toISOString();}
 };
 return <div className="mt-2 border-t border-line pt-2">
  <button type="button" className="min-h-10 text-xs text-accent" onClick={()=>setRequested(v=>!v)} aria-expanded={requested}>
   {lang==='ar'?'مقارنة النماذج · AIFS AI / IFS':'Compare models · AIFS AI / IFS'}
  </button>
  {requested?<div className="max-h-[35dvh] overflow-auto text-xs" aria-live="polite">
   {status==='loading'?<p>{lang==='ar'?'جلب توقعات النموذجين…':'Loading both model forecasts…'}</p>:null}
   {status==='unavailable'||(status==='done'&&!selected)?<p>{lang==='ar'?'المقارنة غير متاحة لهذه الساعة؛ تبقى بيانات الخريطة كما هي.':'Comparison unavailable for this hour. Map data is unchanged.'}</p>:null}
   {selected?<><p className="text-muted">{stamp(selected.validTime)} · ECMWF / Open-Meteo</p>
    <table className="mt-1 w-full text-start"><thead><tr><th>{lang==='ar'?'النموذج':'Model'}</th><th>{lang==='ar'?'حرارة':'Temp'}</th><th>{lang==='ar'?'رياح':'Wind'}</th><th>{lang==='ar'?'مطر':'Rain'}</th></tr></thead>
     <tbody>{selected.models.map(p=><tr key={p.model}><th className="py-1">{p.model.includes('aifs')?'AIFS · AI':'IFS'}</th><td>{formatTemp(p.temperatureC,temp,lang)}</td><td>{formatWind(p.windKmh,wind,lang)}</td><td>{formatNumber(p.rainMm,lang,1)} {lang==='ar'?'مم':'mm'}</td></tr>)}</tbody></table>
    <p className="mt-1 text-muted">{lang==='ar'?'AIFS: شبكة نحو 28 كم وخطوة أصلية 6 ساعات؛ القيم الساعية مستوفاة من المزود. اختلاف النموذجين ليس نسبة ثقة أو مقياس دقة.':'AIFS: ~28 km grid, native 6-hour steps; hourly values are provider-interpolated. Model differences are not confidence or measured accuracy.'}</p>
    <div className="mt-2 border-t border-line pt-1">
     <label className="flex items-center justify-between gap-2">{lang==='ar'?'ساعات ألطف خلال 24 ساعة':'Comfort candidates in 24 hours'}
      <select aria-label={lang==='ar'?'نوع النشاط':'Activity type'} value={profile} onChange={e=>setProfile(e.target.value as MapActivityProfile)} className="min-h-10 rounded bg-transparent"><option value="walk">{lang==='ar'?'مشي':'Walking'}</option><option value="photo">{lang==='ar'?'تصوير نهاري':'Daylight photography'}</option></select>
     </label>
     {slots.length?slots.map(s=><p key={s.time} className="py-1">{stamp(s.time)} · {formatTemp(s.temperatureMin,temp,lang)}–{formatTemp(s.temperatureMax,temp,lang)} · {formatWind(s.windMax,wind,lang)} · {formatNumber(s.rainMax,lang,1)} {lang==='ar'?'مم':'mm'}</p>):<p>{lang==='ar'?'لا توجد ساعات تطابق شروط الراحة المختارة.':'No hours meet these comfort criteria.'}</p>}
     <p className="text-muted">{lang==='ar'?'ترتيب حسابي وفق حرارة ورياح ومطر النموذجين؛ لا يضمن السلامة.':'Rule-based comfort ranking from both models; not a safety guarantee.'}</p>
    </div>
   </>:null}
  </div>:null}
 </div>;
}
