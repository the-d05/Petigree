import type {Category,FoodVersion,Meal,DailyTotal,Serving} from './nutrition';
import {rollingTrend} from './nutrition';
import {previousDays} from './calendar';
export interface PlanItem { meal: Meal; category: Category; quantity: number }
export type Preference={kcal?:number;moistureChoice?:'pate'|'lickable'};
export interface PlanInput {
  preference?:Preference;
  foods: Record<Category,FoodVersion & {dailyLimit?:number}>;
  previous?: readonly PlanItem[];
  target: {min:number;max:number} | null;
  history: readonly DailyTotal[];
  day: string;
  treatLimit: number;
  served?: readonly Serving[];
  carryover?: readonly Serving[];
  elapsedMeals?: readonly Meal[];
}
export interface PlanResult { items: PlanItem[]; kcal:number|null; supplementalFraction:number|null; reasons:string[]; feasible:boolean }
// Summing decimal serving energies can differ from the entered boundary by
// a few binary digits. Never round to display precision to decide feasibility.
function equalEnergy(a:number,b:number){
  return Math.abs(a-b)<=8*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b));
}
function unavailable():PlanResult{
  return {items:[],kcal:null,supplementalFraction:null,feasible:false,
    reasons:['Energy calculation is outside the supported numeric range. Check serving quantities and energy values.']};
}
export function plan(input:PlanInput):PlanResult {
  const {foods,target}=input;
  const core:PlanItem[]=[{meal:'breakfast',category:'pate',quantity:1},{meal:'breakfast',category:'dry',quantity:1},{meal:'lunch',category:'pate',quantity:1},{meal:'dinner',category:'pate',quantity:1}];
  const served=input.served??[];
  const remaining=(items:PlanItem[])=>items.filter(item=>!input.elapsedMeals?.includes(item.meal)&&!served.some(r=>r.meal===item.meal&&r.food.category===item.category));
  if (!target || !Number.isFinite(target.min) || !Number.isFinite(target.max) || target.min<=0 || target.max<target.min || Object.values(foods).some(f=>!f.verified||f.kcalPerServing===null||!Number.isFinite(f.kcalPerServing)||f.kcalPerServing<0||f.adequacy==='unknown')) {
    return {items:[],kcal:null,supplementalFraction:null,feasible:false,reasons:['Planning disabled: verify food profiles and nutritional reference. No nutritional suggestions available.']};
  }
  const preferred=input.preference?.kcal;
  const moisture=input.preference?.moistureChoice;
  if(preferred!==undefined&&(!Number.isFinite(preferred)||preferred<target.min||preferred>target.max))
    return {items:[],kcal:null,supplementalFraction:null,feasible:false,reasons:['Choose a planning preference inside the reference range.']};
  const expected=new Set(previousDays(input.day,7));
  // Reject duplicate dates instead of silently choosing one conflicting total.
  const recent=input.history.filter(h=>expected.has(h.day));
  const historyRatio=rollingTrend(recent,expected.size)?.supplementalFraction??null;
  const highSupplemental=historyRatio!==null&&historyRatio>.1&&!equalEnergy(historyRatio,.1);
  const treatLimit=Math.min(50,Math.max(0,Math.floor(Number.isFinite(input.treatLimit)?input.treatLimit:0)));
  const reservedFoods=[...served,...(input.carryover??[])];
  if(reservedFoods.some(r=>!r.food.verified||r.food.kcalPerServing===null||!Number.isFinite(r.food.kcalPerServing)||r.food.kcalPerServing<0||r.food.adequacy==='unknown'||!Number.isFinite(r.offered)||!Number.isFinite(r.discarded)||r.offered<0||r.discarded<0||r.discarded>r.offered)){
    return {items:[],kcal:null,supplementalFraction:null,feasible:false,reasons:['Remaining-day calculation unavailable: previously served food has unverified nutritional data.']};
  }
  const reserved=reservedFoods.reduce((sum,r)=>sum+(r.offered-r.discarded)*r.food.kcalPerServing!,0);
  const reservedSupplemental=reservedFoods.filter(r=>r.food.adequacy==='supplemental').reduce((sum,r)=>sum+(r.offered-r.discarded)*r.food.kcalPerServing!,0);
  if(!Number.isFinite(reserved)||!Number.isFinite(reservedSupplemental))return unavailable();
  // Reserve all offers across product revisions, including Bonus. Discards do not renew limits.
  const categories=Object.keys(foods) as Category[];
  const capacity=(category:Category)=>{
    const limit=Math.min(foods[category].dailyLimit??Infinity,category==='chase'?treatLimit:Infinity);
    return limit-served.filter(r=>r.food.category===category).reduce((n,r)=>n+r.offered,0);
  };
  const available=new Map(categories.map(c=>[c,capacity(c)]));
  const sessions=remaining((['lunch','dinner'] as const).map(meal=>({meal,category:'chase',quantity:1})));
  const protectedItems=[...remaining(core),...sessions];
  const fits=(items:PlanItem[])=>categories.every(c=>items.filter(i=>i.category===c).reduce((n,i)=>n+i.quantity,0)<=available.get(c)!);
  if(!fits(protectedItems))return {items:[],kcal:null,supplementalFraction:null,feasible:false,
    reasons:['Daily product or treat limit conflicts with past offers or protected meals and play sessions. Review limits and food choices. Recording remains available.']};
  const prior=remaining([...(input.previous??[])]);
  const delta=(items:PlanItem[],other:PlanItem[])=>items.filter(i=>!other.some(j=>j.category===i.category&&j.meal===i.meal&&i.quantity===j.quantity)).length;
  let best:PlanResult|null=null,score=Infinity,bestDistance=Infinity,bestSupplementalExcess=0;
  const preferredAtEnergy=new Map<number,{matches:number;rank:number;result:PlanResult}>();
  const maximum=sessions.length?Math.floor(available.get('chase')!):0;
  for(let treats=sessions.length;treats<=maximum;treats++){
    for(let mask=0;mask<8;mask++){
      for(const fourth of [null,'pate','dry','lickable'] as const){
        const items=[...core,...sessions.map((item,index)=>({...item,quantity:Math.floor((treats+index)/sessions.length)}))];
        (['breakfast','lunch','dinner'] as const).forEach((meal,i)=>{if(mask&(1<<i))items.push({meal,category:'lickable',quantity:1});});
        if(fourth)items.push({meal:'fourth',category:fourth,quantity:1});
        const future=remaining(items);
        if(!fits(future))continue;
        const changes=prior.length?delta(future,prior)+delta(prior,future):0;
        let kcal=reserved,supplemental=reservedSupplemental;
        for(const item of future){const f=foods[item.category];const energy=f.kcalPerServing!*item.quantity;kcal+=energy;if(f.adequacy==='supplemental')supplemental+=energy;}
        if(!Number.isFinite(kcal)||!Number.isFinite(supplemental))continue;
        if(equalEnergy(kcal,target.min))kcal=target.min;
        else if(equalEnergy(kcal,target.max))kcal=target.max;
        const fraction=kcal>0?supplemental/kcal:null;
        const excess=Math.max(0,kcal-target.max),deficit=Math.max(0,target.min-kcal);
        const budget=Math.min(kcal,target.min)*.1;
        const supplementalExcess=equalEnergy(supplemental,budget)?0:Math.max(0,supplemental-budget);
        // Cap supplemental budget at the minimum reference energy: adding complete food above that reference cannot improve the composition score.
        const feasible=excess===0&&deficit===0&&supplementalExcess===0;
        const rank=changes*2+(excess+deficit)*1000+supplementalExcess*1000+(highSupplemental?supplemental*.5:0)-treats*.15+Math.max(0,kcal-target.min)*.01+future.filter(i=>i.meal==='fourth').reduce((n,i)=>n+(i.category==='dry'?2:1),0);
        // Compare only feasible options. A moisture preference never adds energy.
        const distance=feasible&&preferred!==undefined&&!equalEnergy(kcal,preferred)?Math.abs(kcal-preferred):0;
        const matches=feasible&&moisture?future.filter(i=>i.category===moisture).length:0;
        const result:PlanResult={items:future,kcal,supplementalFraction:fraction,feasible,reasons:[]};
        if(feasible&&moisture){
          const atEnergy=preferredAtEnergy.get(kcal);
          if(!atEnergy||matches>atEnergy.matches||(matches===atEnergy.matches&&rank<atEnergy.rank))
            preferredAtEnergy.set(kcal,{matches,rank,result});
        }
        if(!best||(feasible&&!best.feasible)||(feasible===best.feasible&&
          (distance<bestDistance||(distance===bestDistance&&rank<score)))){
          bestDistance=distance;score=rank;best=result;bestSupplementalExcess=supplementalExcess;
        }
      }
    }
  }
  if(!best||best.kcal===null)return unavailable();
  if(best.feasible&&moisture){
    const energy=best.kcal;
    let matches=-1,rank=Infinity;
    for(const [kcal,candidate] of preferredAtEnergy){
      if(!equalEnergy(energy,kcal))continue;
      if(candidate.matches>matches||(candidate.matches===matches&&candidate.rank<rank)){
        best=candidate.result;
        matches=candidate.matches;rank=candidate.rank;
      }
    }
  }
  if(preferred!==undefined)best.reasons.push('Preferred daily energy: '+preferred+' kcal within the unchanged reference range.');
  if(moisture)best.reasons.push('At equal energy, favors '+(moisture==='pate'?'Paté':'Licky')+' for food moisture by household preference. No water intake inferred.');
  if(prior.length)best.reasons.push('Prefers fewer changes to the previous plan among compatible options.');
  if(input.carryover?.length)best.reasons.push('Includes remaining dry food from earlier days as available energy. It does not count as a new serving or observed intake today.');
  if(served.length)best.reasons.push('Previously offered food less documented discards is reserved conservatively; suggestions omit already served meal/category pairs.');
  best.reasons.push('Preserves remaining primary meals and enrichment opportunities; elapsed meals are not reassigned.');
  if(highSupplemental)best.reasons.push('Reliable recent supplemental intake exceeds the configured 10% guideline; prioritizes composition without increasing energy to dilute supplemental intake.');
  if(historyRatio===null)best.reasons.push('Insufficient reliable history; no history-based adjustment.');
  if(!best.feasible&&best.kcal!==null){
    best.reasons.push('No combination met every objective. This projection is for review only.');
    if(best.kcal<target.min)best.reasons.push('Projected energy falls below the configured minimum of '+target.min+' kcal.');
    if(best.kcal>target.max)best.reasons.push('Projected energy exceeds the configured maximum of '+target.max+' kcal.');
    if(bestSupplementalExcess>0)best.reasons.push('Supplemental energy exceeds the planning budget of 10% of the lower of projected energy and the reference minimum.');
  }
  return best;
}
