/** Preserve rain/ECMWF frame coordination; static colour fields need no RAF.
 * Particle motion is visual only and never modifies geographic wind values. */
export function needsMapAnimation(kind:number,playing:boolean,particles:number,saver:boolean):boolean{
 return kind===2||playing||(kind===0&&!saver&&particles>0);
}
/** Constrained, session-local three-arm bandit. Rewards measured render cost
 * and visual quality; no location/history/server data, fixed-size state.
 * Over-budget frames immediately reduce quality; unexplored higher quality
 * is tried only when its proportional cost fits the same frame budget. */
export class MapQualityLearner{
 private arm=2;
 private total=0;
 private readonly levels=[.6,.8,1] as const;
 private readonly stats=this.levels.map(()=>({count:0,cost:0,reward:0,lastSeen:0}));
 get scale(){return this.levels[this.arm]!;}
 observe(ms:number){
  if(!Number.isFinite(ms)||ms<0||ms>1000)return;
  const stat=this.stats[this.arm]!,scale=this.scale;
  stat.count++;this.total++;stat.lastSeen=this.total;
  const alpha=1/Math.min(stat.count,60),reward=scale-Math.max(0,ms-10)/10;
  stat.cost+=(ms-stat.cost)*alpha;stat.reward+=(reward-stat.reward)*alpha;
  if(ms>20){this.arm=Math.max(0,this.arm-1);return;}
  if(this.total%45!==0)return;
  let best=this.arm,score=-Infinity;
  for(let i=0;i<this.levels.length;i++){
   const candidate=this.stats[i]!,recent=candidate.count>0&&this.total-candidate.lastSeen<180,
    predicted=recent?candidate.cost:ms*this.levels[i]!/scale;
   if(i>this.arm&&predicted>10)continue;
   const reward=recent?candidate.reward:this.levels[i]!;
   const ucb=reward+.05*Math.sqrt(Math.log(this.total+1)/(candidate.count+1));
   if(ucb>score){score=ucb;best=i;}
  }
  this.arm=best;
 }
 snapshot(){return {method:'bounded-render-bandit' as const,samples:this.total,quality:this.scale,arms:this.stats.map(s=>({...s}))};}
}
