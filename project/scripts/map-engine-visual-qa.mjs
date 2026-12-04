import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const root=resolve('www');
await mkdir('map-engine-qa',{recursive:true});
const server=createServer(async(req,res)=>{
 try {
  const file=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(file!==root && !file.startsWith(root+'/')){res.writeHead(403).end();return;}
  const target=file===root?resolve(root,'index.html'):file;
  const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'};
  res.setHeader('Content-Type',mime[extname(target)]||'application/octet-stream');
  res.end(await readFile(target));
 } catch {res.writeHead(404).end();}
});
await new Promise(r=>server.listen(8765,'127.0.0.1',r));

let browser;
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH||undefined,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const results=[];
 for(const lang of ['en','ar']){
  const ctx=await browser.newContext({viewport:{width:320,height:740},deviceScaleFactor:1});
  const page=await ctx.newPage(),now=Date.parse('2026-12-04T08:00:00Z');
  await page.clock.setFixedTime(now);
 await page.addInitScript(({now,code,cloud,day,lang})=>{
 const p={id:'23.59,58.38',name:'مسقط',nameEn:'Muscat',country:'عُمان',countryEn:'Oman',admin:'',lat:23.59,lon:58.38,primary:true};
 const hour={t:now,temp:28,feels:29,precip:code===61?0.5:0,pop:0,code,wind:8,gust:12,uv:4,isDay:day,pressure:1010};
 const bundle={placeId:p.id,timezone:'Asia/Muscat',offset:14400,fetchedAt:now,forecastSource:'open-meteo-best-match',current:{...hour,humidity:55,cloud,dir:120,visibility:10000},hourly:Array.from({length:48},(_,i)=>({...hour,t:now+i*3600000})),daily:Array.from({length:15},(_,i)=>({t:now+i*86400000,code,tmax:30,tmin:23,sunrise:Date.parse('2026-11-23T02:30:00Z')+i*86400000,sunset:Date.parse('2026-11-23T13:30:00Z')+i*86400000,precip:0,pop:0,uv:5,wind:8})),air:null,marine:null,marineVersion:3};
 localStorage.setItem('myweather-cache-v6',JSON.stringify({places:[p],activeId:p.id,entries:{[p.id]:{at:now,bundle}}}));
 localStorage.setItem('myweather-prefs-v2',JSON.stringify({lang,theme:'sun',refreshMin:0,alerts:false,particles:'low',mapLayer:0}));
 },{now,code:0,cloud:30,day:true,lang});

  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let comparisons=0;
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='127.0.0.1')return r.continue();
   if(u.searchParams.get('models')?.includes('ecmwf_aifs025_single')){
    comparisons++;
    const times=Array.from({length:72},(_,i)=>new Date(now+i*3600000).toISOString());
    const hourly={time:times},hourly_units={time:'iso8601'};
    for(const model of ['ecmwf_ifs025','ecmwf_aifs025_single'])for(const [field,value,unit] of [['temperature_2m',24,'°C'],['wind_speed_10m',8,'km/h'],['precipitation',0,'mm']]){const k=field+'_'+model;hourly[k]=times.map(()=>value);hourly_units[k]=unit;}
    return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({latitude:Number(u.searchParams.get('latitude')),longitude:Number(u.searchParams.get('longitude')),utc_offset_seconds:0,hourly,hourly_units})});
   }
   if(u.hostname==='api.open-meteo.com'&&u.pathname==='/v1/forecast'&&u.searchParams.has('hourly')){
    const lats=u.searchParams.get('latitude').split(',').map(Number),lons=u.searchParams.get('longitude').split(',').map(Number);
    const times=Array.from({length:72},(_,i)=>new Date(now+i*3600000).toISOString());
    const values={temperature_2m:24,wind_speed_10m:12,wind_direction_10m:110,wind_u_component_10m:-11.2763,wind_v_component_10m:4.1042,pressure_msl:1010,cloud_cover:30,cloud_cover_low:20,cloud_cover_mid:10};
    const data=lats.map((latitude,i)=>{const hourly={time:times};for(const field of u.searchParams.get('hourly').split(','))hourly[field]=times.map(()=>values[field]??0);return {latitude,longitude:lons[i],utc_offset_seconds:0,hourly};});
    return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data.length===1?data[0]:data)});
   }
   return r.abort();
  });
  await page.goto('http://127.0.0.1:8765');
  await page.getByRole('button',{name:lang==='ar'?'الخريطة':'Map',exact:true}).click();
  const map=page.locator('.map-host.leaflet-container');await map.waitFor();
  // Confirm genuine fixture-backed sampling reached the rendered field.
  await page.waitForFunction(()=>document.querySelector('[aria-label="Map data attribution"], [aria-label="مصادر بيانات الخريطة"]')?.textContent?.match(/Fetched|جلب/));
  await page.getByRole('button',{name:lang==='ar'?'الحرارة':'Temperature',exact:true}).click();
  await page.waitForTimeout(300);
  const shot=await page.screenshot();
  const rendered=await page.evaluate(async base64=>{
   const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode();
   const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const g=c.getContext('2d');g.drawImage(img,0,0);
   const rect=document.querySelector('.map-host').getBoundingClientRect(),scale=img.width/innerWidth;
   const p=g.getImageData(Math.floor((rect.left+rect.width*.5)*scale),Math.floor((rect.top+rect.height*.4)*scale),1,1).data;
   return [...p];
  },shot.toString('base64'));
  assert.ok(Math.max(...rendered.slice(0,3))>45,'actual temperature field paints the screen');
  await map.click({position:{x:160,y:240}});
  const compare=page.getByRole('button',{name:/AIFS AI \/ IFS/});await compare.waitFor();
  assert.equal(comparisons,0,'AI is opt-in, not background traffic');
  await compare.click();
  const table=page.getByRole('table');await table.waitFor();
  assert.ok((await table.innerText()).includes('AIFS · AI'));
  assert.ok((await table.innerText()).includes('24°'));
  await page.getByRole('combobox').selectOption('photo');
  assert.equal(comparisons,1,'one bounded series request per location');
  const layout=await table.evaluate(e=>({width:e.getBoundingClientRect().width,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}));
  assert.ok(layout.left>=0&&layout.right<=321,'comparison fits 320px screen');
  await page.screenshot({path:`map-engine-qa/comparison-${lang}-320.png`});
  await compare.click();await compare.click();await table.waitFor();
  assert.equal(comparisons,1,'reopen reuses cache');
  assert.equal(await page.getByRole('textbox').count(),0,'no assistant/chat UI');
  assert.deepEqual(errors,[],lang+' runtime errors');
  results.push({lang,width:320,comparisons,layout,errors,status:'PASS',rendered,network:'deterministic forecast/model fixtures; basemap offline'});
  await ctx.close();
 }
 await import('node:fs/promises').then(fs=>fs.writeFile('map-engine-qa/browser-results.json',JSON.stringify(results,null,2)));
 console.log(JSON.stringify(results));
} finally {await browser?.close();server.close();}
