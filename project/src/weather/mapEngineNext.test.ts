import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleWindVector} from './windFieldSampler.ts';
import {isMapGridFresh,MAP_GRID_TTL_MS} from './mapGridFreshness.ts';
import {viewportBootstrap,regionalGridPlan} from './viewportGridPlan.ts';
import {needsMapAnimation,MapQualityLearner} from './mapRenderPolicy.ts';
import {comparisonUrl,parseAiComparison,COMPARISON_MODELS} from './aiForecastComparison.ts';
import type {GridField} from './types';
function grid():GridField{
 const n=8,arr=(a:number,b:number)=>Float32Array.from({length:n},(_,i)=>i<4?a:b);
 return {id:'fixture',rows:2,cols:2,hours:2,south:-10,north:10,west:-10,lonSpan:20,full:false,times:[0,3600000],u:arr(4,8),v:arr(3,6),spd:arr(5,10),temp:arr(20,21),rain:arr(0,0),msl:arr(1010,1011),cloud:arr(0,0),snow:arr(0,0),snowDepth:arr(0,0),ok:new Uint8Array(n).fill(1)};
}
test('wind-only sampler preserves spatial and temporal vectors without weather-field reads',()=>{
 const g=grid();Object.defineProperty(g,'temp',{get(){throw Error('unnecessary temperature read');}});
 assert.deepEqual(sampleWindVector(g,0,0,.5),{u:6,v:4.5,spd:7.5});
 assert.equal(sampleWindVector(g,40,0,0),null);
 assert.equal(sampleWindVector(g,0,NaN,0),null);
 g.ok.fill(0);assert.equal(sampleWindVector(g,0,0,0),null);
});
test('masked bilinear corners renormalize, global wind wraps at the dateline',()=>{
 const g=grid();g.u[0]=8;g.u[1]=12;g.u[2]=16;g.u[3]=20;
 assert.ok(Math.abs(sampleWindVector(g,0,0,0)!.u-14)<1e-10);
 g.ok[0]=0;assert.ok(Math.abs(sampleWindVector(g,0,0,0)!.u-16)<1e-10);
 g.full=true;g.west=-180;g.lonSpan=360;
 assert.deepEqual(sampleWindVector(g,0,179,0),sampleWindVector(g,0,-181,0));
});
test('map cache expiry cannot be bypassed by future forecast timestamps',()=>{
 const now=100000000,times=[now-3600000,now+3600000];
 assert.equal(isMapGridFresh(now-1,now,times),true);
 for(const at of [undefined,now+1,now-MAP_GRID_TTL_MS])assert.equal(isMapGridFresh(at,now,times),false);
 assert.equal(isMapGridFresh(now,now,[now-7200000,now-3600000]),false);
});
test('initial grid has a bounded local footprint and rejects malformed views',()=>{
 for(const saver of [true,false]){
  const p=viewportBootstrap({south:22,north:25,west:57,east:60},saver)!;
  assert.ok(p.cols*p.rows<=(saver?80:160));assert.ok(p.west<=57&&p.west+p.lonSpan>=60);
 }
 assert.equal(viewportBootstrap({south:1,north:2,west:0,east:360},false),null);
 assert.equal(viewportBootstrap({south:1,north:2,west:0,east:150},false),null);
 assert.equal(viewportBootstrap({south:NaN,north:2,west:0,east:1},false),null);
});
test('static temperature/wind cannot burn continuous animation frames',()=>{
 assert.equal(needsMapAnimation(1,false,600,false),false);
 assert.equal(needsMapAnimation(0,false,0,false),false);
 assert.equal(needsMapAnimation(0,false,600,true),false);
 assert.equal(needsMapAnimation(0,false,600,false),true);
 assert.equal(needsMapAnimation(1,true,0,true),true);
 assert.equal(needsMapAnimation(2,false,0,true),true,'preserve ECMWF coordination');
});
test('local learning reduces costly frames and safely recovers after workload changes',()=>{
 const q=new MapQualityLearner();assert.equal(q.scale,1);
 q.observe(30);q.observe(30);assert.equal(q.scale,.6);
 for(let i=0;i<500;i++)q.observe(1);
 assert.equal(q.scale,1);
 const before=q.snapshot();q.observe(NaN);q.observe(-1);assert.deepEqual(q.snapshot(),before);
 assert.equal(q.snapshot().arms.length,3);
});
function comparison(){
 const start=Date.UTC(2026,11,4,0),hourly:Record<string,unknown>={time:[0,1,2].map(i=>new Date(start+i*3600000).toISOString())},units:Record<string,string>={};
 for(const model of COMPARISON_MODELS)for(const [field,unit,value] of [['temperature_2m','°C',24],['wind_speed_10m','km/h',12],['precipitation','mm',.1]] as const){
  hourly[field+'_'+model]=[value,value+1,value+2];units[field+'_'+model]=unit;
 }
 return {latitude:23.5,longitude:58.5,utc_offset_seconds:0,hourly,hourly_units:units};
}
test('AI comparison uses two explicitly named real models at one hour and strict units',()=>{
 const now=Date.UTC(2026,11,4,1),raw=comparison(),p=parseAiComparison(raw,now+10*60000,23.588,58.3829,now)!;
 assert.equal(p.validTime,now);assert.deepEqual(p.models.map(m=>m.model),COMPARISON_MODELS);
 assert.equal(p.models[1]!.temperatureC,25);
 assert.equal(parseAiComparison({...raw,utc_offset_seconds:14400},now,23.588,58.3829),null);
 raw.hourly_units['wind_speed_10m_ecmwf_aifs025_single']='m/s';assert.equal(parseAiComparison(raw,now,23.588,58.3829),null);
});
test('AI comparison rejects unsupported positions, mismatched arrays, missing hours and nonfinite data',()=>{
 const now=Date.UTC(2026,11,4,1),raw=comparison();
 assert.equal(comparisonUrl(100,0),null);assert.equal(comparisonUrl(0,Infinity),null);
 assert.match(comparisonUrl(23,58)!,/ecmwf_aifs025_single/);
 assert.equal(parseAiComparison({...raw,latitude:NaN},now,23.588,58.3829),null);
 raw.hourly['temperature_2m_ecmwf_aifs025_single']=[24,25];
 assert.equal(parseAiComparison(raw,now,23.588,58.3829),null);
 assert.equal(parseAiComparison(comparison(),now+48*3600000,23.588,58.3829),null);
});

test('perceptual wind/temperature colours stay bounded and match legend/GPU lookup endpoints',async()=>{
 const {perceptualMapColor}=await import('./perceptualMapColor.ts');
 const {LAYERS,colorAt,layerColor,buildLutBytes,layerGradient}=await import('./layers.ts');
 const a:[number,number,number]=[10,40,200],b:[number,number,number]=[255,180,10];
 assert.deepEqual(perceptualMapColor(a,b,0),a);assert.deepEqual(perceptualMapColor(a,b,1),b);
 for(let t=0;t<=1;t+=.01)assert.ok(perceptualMapColor(a,b,t).every(v=>Number.isInteger(v)&&v>=0&&v<=255));
 for(const layer of LAYERS){
  const lut=buildLutBytes(layer);
  assert.deepEqual(layerColor(layer,layer.range[0]),Array.from(lut.slice(0,3)));
  assert.deepEqual(layerColor(layer,layer.range[1]),Array.from(lut.slice(-4,-1)));
  assert.match(layerGradient(layer),/^linear-gradient/);
  if(layer.id===2)for(let i=0;i<256;i++)assert.deepEqual(Array.from(lut.slice(i*4,i*4+3)),colorAt(layer.stops,layer.range[0]+(layer.range[1]-layer.range[0])*i/255),'rain palette must be unchanged');
 }
});

test('activity ranking uses both model outputs, rejects extremes and keeps distinct hours',async()=>{
 const {rankMapActivityHours}=await import('./mapActivityWindows.ts');
 const start=Date.UTC(2026,11,4,12);
 const hours=Array.from({length:24},(_,i)=>({validTime:start+i*3600000,models:COMPARISON_MODELS.map(model=>({model,temperatureC:23,windKmh:10,rainMm:0}))}));
 const ranked=rankMapActivityHours(hours,start,'walk',23.588,58.3829);
 assert.deepEqual(ranked.map(r=>r.time),[start,start+2*3600000,start+4*3600000]);
 const bad=hours.map(h=>({...h,models:h.models.map(m=>({...m,rainMm:3}))}));
 assert.deepEqual(rankMapActivityHours(bad,start,'walk',23.588,58.3829),[]);
 const photo=rankMapActivityHours(hours,start,'photo',23.588,58.3829);
 const {solarDaylight}=await import('./astro.ts');
 assert.ok(photo.every(h=>solarDaylight(23.588,58.3829,h.time)));
});

test('regional refinement improves local sampling with a hard512-point budget',()=>{
 for(const span of [.2,2,8,40,100]){
  const v={south:22,north:24,west:55,east:55+span},p=regionalGridPlan(v)!;
  assert.ok(p.cols*p.rows<=512);assert.ok(p.west<=v.west&&p.west+p.lonSpan>=v.east);
  assert.ok(p.south<=v.south&&p.north>=v.north);
 }
 const local=regionalGridPlan({south:23,north:24,west:58,east:59})!;
 assert.ok(local.lonSpan/local.cols<.55,'replace the previous coarse local floor');
 assert.equal(regionalGridPlan({south:1,north:2,west:0,east:150}),null);
 assert.equal(regionalGridPlan({south:NaN,north:2,west:0,east:1}),null);
});
