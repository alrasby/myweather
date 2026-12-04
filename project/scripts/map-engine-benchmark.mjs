/** Reproducible numerical/performance comparison against the existing full
 * sampler. Node microbenchmark, not an Android FPS/battery measurement. */
import ts from 'typescript';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
function compile(path,imports={}){
 const module={exports:{}};
 const js=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',js)((name)=>{if(name in imports)return imports[name];throw Error('Unexpected dependency '+name);},module,module.exports);
 return module.exports;
}
const freshness=compile('src/weather/mapGridFreshness.ts'),heading=compile('src/weather/heading.ts',{'@/weather/locale':{textBase:()=>{throw Error('Compass localization is not used in a sampling benchmark');}}});
const {sampleGrid}=compile('src/weather/grid.ts',{'./mapGridFreshness.ts':freshness,'@/weather/heading':heading,'@/weather/net':{proxyFetch(){throw Error('Network is not allowed in a sampler benchmark');}}});
const {sampleWindVector}=compile('src/weather/windFieldSampler.ts');
const cols=48,rows=24,hours=4,n=cols*rows*hours,arr=(f)=>Float32Array.from({length:n},(_,i)=>f(i));
const g={id:'benchmark-fixture-not-a-forecast',cols,rows,hours,south:-80,north:84,west:-180,lonSpan:360,full:true,times:[0,1,2,3].map(i=>i*3600000),temp:arr(i=>15+i%30),rain:arr(i=>i%9),u:arr(i=>i%31-15),v:arr(i=>i%19-9),spd:arr(i=>Math.hypot(i%31-15,i%19-9)),cloud:arr(i=>i%100),snow:arr(()=>0),snowDepth:arr(()=>0),msl:arr(()=>1010),ok:new Uint8Array(n).fill(1)};
for(let i=0;i<2500;i++){
 const lat=-75+(i%140),lon=-180+(i%360),hour=(i%299)/100;
 const a=sampleGrid(g,lat,lon,hour),b=sampleWindVector(g,lat,lon,hour);
 assert.equal(!!a,!!b);if(a&&b)for(const key of ['u','v','spd'])assert.ok(Math.abs(a[key]-b[key])<1e-9,key+' parity');
}
const run=(sample)=>{let checksum=0;const start=performance.now();for(let i=0;i<60000;i++){const p=sample(g,-75+i%140,-180+i%360,(i%299)/100);checksum+=p?.u??0;}return {ms:performance.now()-start,checksum};};
run(sampleGrid);run(sampleWindVector);
const rounds=[];for(let i=0;i<5;i++)rounds.push(i%2?{wind:run(sampleWindVector),full:run(sampleGrid)}:{full:run(sampleGrid),wind:run(sampleWindVector)});
for(const r of rounds)assert.ok(Math.abs(r.wind.checksum-r.full.checksum)<1e-8);
const median=(a)=>a.sort((a,b)=>a-b)[2],full=median(rounds.map(r=>r.full.ms)),wind=median(rounds.map(r=>r.wind.ms));
const report={environment:process.version,source:'same-revision legacy sampleGrid vs wind-only sampler',fixture:true,parityCases:2500,iterationsPerRound:60000,rounds:5,fullMedianMs:full,windMedianMs:wind,speedup:full/wind,notAndroidBenchmark:true};
mkdirSync('map-engine-qa',{recursive:true});writeFileSync('map-engine-qa/sampling-benchmark.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
