/** Standalone loopback-only producer; reverse proxy public /v1/ over HTTPS. */
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {resolve,sep,extname} from 'node:path';
import {readFile} from 'node:fs/promises';
import {createTileGateway} from './gateway.mjs';
import {createBrowserProducer} from './producer.mjs';
const host='127.0.0.1',port=Number(process.env.TILE_PORT||8788);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('invalid-tile-port');
const origin='http://'+host+':'+port;
const publicPort=process.env.TILE_PUBLIC_PORT===undefined?null:Number(process.env.TILE_PUBLIC_PORT);
if(publicPort!==null&&(!Number.isInteger(publicPort)||publicPort<1||publicPort>65535||publicPort===port))
 throw new Error('invalid-tile-public-port');
const dist=resolve(import.meta.dirname,'dist');
const cache=resolve(process.env.TILE_CACHE_DIR||'./.weather-tile-cache');
// This pilot must not grow an unbounded tile directory on a small host.
// The environment controls only limits, never weather values or source URLs.
const configuredMb=Number(process.env.TILE_CACHE_MAX_MB??384);
const configuredEntries=Number(process.env.TILE_CACHE_MAX_ENTRIES??30000);
if(!Number.isSafeInteger(configuredMb)||configuredMb<16||configuredMb>4096||
   !Number.isSafeInteger(configuredEntries)||configuredEntries<1||configuredEntries>250000)
 throw new Error('invalid-tile-cache-limits');
const producer=createBrowserProducer(origin);
const gateway=createTileGateway({
 renderTile:producer.renderTile,cacheDir:cache,
 maxCacheBytes:configuredMb*1024*1024,maxCacheEntries:configuredEntries,
});
const server=createServer(async(req,res)=>{
 const path=(req.url||'').split('?')[0];
 if(!path.startsWith('/__render/')){gateway.server.emit('request',req,res);return;}
 if(req.method!=='GET'){res.writeHead(405);res.end();return;}
 const remote=req.socket.remoteAddress;
 if(remote!=='127.0.0.1'&&remote!=='::1'&&remote!=='::ffff:127.0.0.1'){res.writeHead(403);res.end();return;}
 const target=resolve(dist,path.slice('/__render/'.length)||'index.html');
 if(!target.startsWith(dist+sep)){res.writeHead(403);res.end();return;}
 try{
  const data=await readFile(target);
  const ext=extname(target),type=ext==='.js'?'text/javascript':ext==='.wasm'?'application/wasm':ext==='.css'?'text/css':'text/html';
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
   // Isolate the headless raster page so OM workers may share data without
   // cloning whole forecast arrays per tile. Revert by environment flag if
   // a provider resource has not opted into compatible CORS/CORP.
   ...(process.env.TILE_RENDER_ISOLATION==='0'?{}:{
    'Cross-Origin-Opener-Policy':'same-origin',
    'Cross-Origin-Embedder-Policy':'require-corp',
   })});
  res.end(data);
 }catch{res.writeHead(404);res.end();}
});
const autoWarm=process.env.TILE_PILOT_WARM==='1';
let warming=null, warmTimer=null, published=null, previousPublished=null, stopping=false;
async function warm(){
 if(stopping||warming)return;
 try{
  const manifest=await gateway.catalog();
  if(stopping)return;
  const startTime = new Date().toISOString();
  for(const [zooms,maxNativeZoom] of [["3",3],["4,5,6",6]]){
   if(stopping)break;
   warming=spawn(process.execPath,[resolve(import.meta.dirname,'prewarmPilot.mjs')],{
    stdio:'inherit',env:{...process.env,TILE_PORT:String(port),TILE_PILOT_RUN_ID:manifest.runId,
     TILE_PILOT_START_UTC:startTime,TILE_PILOT_ZOOMS:zooms},
   });
   const ok=await new Promise(done=>{
    warming.once('error',()=>done(false));
    warming.once('exit',code=>done(code===0));
   });
   if(!ok||stopping)break;
   // Publish the complete lightweight tier before spending time on detail.
   // Do not demote an already published detailed manifest for the same run.
   if(published?.runId!==manifest.runId||published.maxNativeZoom<maxNativeZoom){
    if(published&&published.runId!==manifest.runId)previousPublished=published;
    published={...manifest,maxNativeZoom};
   }
  }
 }catch(error){console.warn('Pilot prewarm failed',error.message);}
 finally{
  warming=null;
  if(!stopping)warmTimer=setTimeout(warm,15*60*1000);
 }
}
server.listen(port,host,()=>{
 console.info('ECMWF ready-tile gateway listening on '+origin);
 if(autoWarm)void warm();
});
// The proxy only receives already generated tiles. Start a hosted session
// only after a complete warm pass has made its manifest available.
const publicServer=publicPort===null?null:createServer((req,res)=>{
 if(autoWarm&&req.url?.split('?')[0]==='/v1/manifest.json'&&req.method==='GET'){
  res.writeHead(published?200:503,{
   'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*',
  });
  res.end(JSON.stringify(published??{error:'pilot-warming'}));
  return;
 }
 gateway.servePrewarmed(req,res,autoWarm?[published,previousPublished].filter(Boolean):undefined);
});
publicServer?.listen(publicPort,'0.0.0.0',()=>console.info('Ready-tile cache-only listener on '+publicPort));
async function stop(){
 stopping=true;
 if(warmTimer!==null)clearTimeout(warmTimer);
 warming?.kill();
 publicServer?.close();
 server.close();
 await producer.close();
}
process.once('SIGINT',stop);process.once('SIGTERM',stop);
