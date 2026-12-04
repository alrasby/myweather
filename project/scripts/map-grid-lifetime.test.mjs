import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
function compile(path,imports={}){
 const module={exports:{}};
 const js=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',js)(name=>{if(name in imports)return imports[name];throw Error('Unexpected dependency '+name);},module,module.exports);
 return module.exports;
}
function loadGrid(proxyFetch){
 const freshness=compile('src/weather/mapGridFreshness.ts');
 const heading=compile('src/weather/heading.ts',{'@/weather/locale':{textBase:()=>''}});
 return compile('src/weather/grid.ts',{'./mapGridFreshness.ts':freshness,'@/weather/heading':heading,'@/weather/net':{proxyFetch}});
}
const req={south:22,north:24,west:57,lonSpan:2,cols:2,rows:2,hours:2,full:false};
function response(url,value=20){
 const count=new URL(url).searchParams.get('latitude').split(',').length;
 const start=Math.floor(Date.now()/3600000)*3600000;
 return new Response(JSON.stringify(Array.from({length:count},()=>({hourly:{time:[start,start+3600000].map(t=>new Date(t).toISOString()),temperature_2m:[value,value+1],wind_speed_10m:[10,12],wind_direction_10m:[90,90],precipitation:[0,0]}}))),{status:200});
}
test('aborted owner cannot poison immediate map re-entry or delete the replacement flight',async()=>{
 let calls=0,resolveSecond;
 const {fetchGrid}=loadGrid((url,signal)=>{
  calls++;
  if(calls===1)return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('aborted','AbortError')),{once:true}));
  return new Promise(resolve=>{resolveSecond=()=>resolve(response(url));});
 });
 const ctrl=new AbortController(),first=fetchGrid({...req,signal:ctrl.signal});
 const rejected=assert.rejects(first,/aborted/);ctrl.abort();
 const replacement=fetchGrid(req);await rejected;
 const joined=fetchGrid(req);assert.equal(joined,replacement);assert.equal(calls,2);
 resolveSecond();assert.equal((await replacement).temp[0],20);
});
test('forecast cache expires even while old values still cover future hours',async()=>{
 const realNow=Date.now;let clock=Date.UTC(2026,11,4,0),calls=0;
 Date.now=()=>clock;
 try{
  const {fetchGrid}=loadGrid(url=>Promise.resolve(response(url,20+(++calls))));
  const first=await fetchGrid(req);clock+=1000;assert.equal(await fetchGrid(req),first);assert.equal(calls,1);
  clock+=10*60000;const fresh=await fetchGrid(req);assert.equal(calls,2);assert.notEqual(fresh.temp[0],first.temp[0]);
 }finally{Date.now=realNow;}
});
test('forbidden batches are not amplified into recursive network requests',async()=>{
 let calls=0;const {fetchGrid}=loadGrid(()=>{calls++;return Promise.resolve(new Response('{}',{status:403}));});
 await assert.rejects(fetchGrid({...req,cols:10,rows:8}));assert.equal(calls,1);
});
test('429 honors provider cooldown without a second attempt or recursive splits',async()=>{
 let calls=0;const {fetchGrid}=loadGrid(()=>{calls++;return Promise.resolve(new Response('{}',{status:429,headers:{'Retry-After':'120'}}));});
 await assert.rejects(fetchGrid({...req,cols:10,rows:8}));assert.equal(calls,1);
 await assert.rejects(fetchGrid({...req,west:58,cols:10,rows:8}));assert.equal(calls,1);
});
