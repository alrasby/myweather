/** Oklab interpolation for wind/temperature presentation only. Forecast
 * numbers, source grids, rain/snow thresholds and units are untouched. */
type RGB=readonly [number,number,number];
const linear=(x:number)=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
function lab(rgb:RGB){
 const [r,g,b]=rgb.map(v=>linear(v/255)) as [number,number,number];
 const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
 return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
export function perceptualMapColor(a:RGB,b:RGB,t:number):[number,number,number]{
 t=Math.max(0,Math.min(1,t));if(t===0)return [...a];if(t===1)return [...b];
 const aa=lab(a),bb=lab(b),[L,A,B]=aa.map((v,i)=>v+(bb[i]!-v)*t) as [number,number,number];
 const l=(L+.3963377774*A+.2158037573*B)**3,m=(L-.1055613458*A-.0638541728*B)**3,s=(L-.0894841775*A-1.291485548*B)**3;
 const encode=(v:number)=>{v=Math.max(0,Math.min(1,v));return Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055));};
 return [encode(4.0767416621*l-3.3077115913*m+.2309699292*s),encode(-1.2684380046*l+2.6097574011*m-.3413193965*s),encode(-.0041960863*l-.7034186147*m+1.707614701*s)];
}
