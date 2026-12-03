/** Keep tide requests in the app's bounded native lane; never retry through
 * Capacitor's GET proxy, which has no explicit native socket deadlines. */
export async function tideFetch(input:RequestInfo|URL,options?:RequestInit):Promise<Response>{
 const cap=(globalThis as {Capacitor?:{isNativePlatform?:()=>boolean}}).Capacitor;
 if(cap?.isNativePlatform?.()){
  const {boundedNativeFetch}=await import("./net.ts");
  return boundedNativeFetch(String(input),options?.signal??undefined,15_000,{Accept:"application/json"});
 }
 return fetch(input,options);
}
