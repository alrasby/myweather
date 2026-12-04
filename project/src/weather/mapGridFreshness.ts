/** Cache ages are independent of forecast valid time: future forecast values
 * do not authorize keeping an old model run indefinitely. */
export const MAP_GRID_TTL_MS=10*60_000;
export function isMapGridFresh(fetchedAt:number|undefined,now:number,times:readonly number[]):boolean{
 return fetchedAt!==undefined&&Number.isFinite(now)&&now>=fetchedAt&&
  now-fetchedAt<MAP_GRID_TTL_MS&&times.length>0&&
  Number.isFinite(times[0])&&times[0]!<=now+3600000&&
  Number.isFinite(times[times.length-1])&&times[times.length-1]!>=now;
}
