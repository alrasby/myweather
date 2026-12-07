/** Dedicated off-device Chromium producer; only source-backed .om data may become raster pixels. */
import {LruBlockCache} from '@openmeteo/file-reader';
import {defaultOmProtocolSettings,omProtocol,updateCurrentBounds} from '@openmeteo/weather-map-layer';
import {parseModelMetadata,pinnedTileUrl,validTile} from './contracts.mjs';
import {metaTileBounds} from './metatiles.mjs';
import { CLOUD, RAIN, SNOW } from "../src/weather/ecmwfRasterPalette";
const config={
 ...defaultOmProtocolSettings,
 // Use the same 8 MiB reader budget with fewer source range round trips.
 fileReaderConfig:{...defaultOmProtocolSettings.fileReaderConfig,cache:new LruBlockCache(256*1024,32)},
 colorScales:{...defaultOmProtocolSettings.colorScales,cloud_cover:CLOUD,precipitation:RAIN,snowfall_water_equivalent:SNOW},
 maxStatesWithData:6,
};
type Request={runId:string;timeIndex:number;layer:'cloud_cover'|'precipitation'|'snowfall_water_equivalent';z:number;x:number;y:number};
async function generate(data:{referenceTime:string;validTimes:string[]},request:Request):Promise<number[]>{
 const manifest=parseModelMetadata({reference_time:data.referenceTime,valid_times:data.validTimes});
 if(!validTile(manifest,request))throw new Error('render-request-invalid');
 // Reuse the SAME upstream decoded window for neighboring real tiles.
 updateCurrentBounds(metaTileBounds(request));
 const ctrl=new AbortController();
 const result=await omProtocol({url:pinnedTileUrl(manifest,request),type:'image'},ctrl,config);
 const bitmap=result.data;
 if(!(bitmap instanceof ImageBitmap))throw new Error('source-did-not-produce-bitmap');
 try{
  const canvas=new OffscreenCanvas(manifest.tileSize,manifest.tileSize),ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('raster-canvas-unavailable');
  ctx.drawImage(bitmap,0,0);
  const blob=await canvas.convertToBlob({type:'image/png'});
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
 }finally{bitmap.close();}
}
(window as typeof window & {__renderReadyTile?:typeof generate}).__renderReadyTile=generate;
