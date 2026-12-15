import type {Category,FoodVersion,Meal,DailyTotal,Serving} from './nutrition';
import {previousDays} from './calendar';
export interface PlanItem { meal: Meal; category: Category; quantity: number }
export interface PlanInput {
  foods: Record<Category,FoodVersion>;
  target: {min:number;max:number} | null;
  history: readonly DailyTotal[];
  day: string;
  treatLimit: number;
  served?: readonly Serving[];
  elapsedMeals?: readonly Meal[];
}
export interface PlanResult { items: PlanItem[]; kcal:number|null; supplementalFraction:number|null; reasons:string[]; feasible:boolean }
export function plan(input:PlanInput):PlanResult {
  const {foods,target}=input;
  const core:PlanItem[]=[{meal:'breakfast',category:'pate',quantity:1},{meal:'breakfast',category:'dry',quantity:1},{meal:'lunch',category:'pate',quantity:1},{meal:'dinner',category:'pate',quantity:1}];
  const served=input.served??[];
  const remaining=(items:PlanItem[])=>items.filter(item=>!input.elapsedMeals?.includes(item.meal)&&!served.some(r=>r.meal===item.meal&&r.food.category===item.category));
  if (!target || !Number.isFinite(target.min) || !Number.isFinite(target.max) || target.min<=0 || target.max<target.min || Object.values(foods).some(f=>!f.verified||f.kcalPerServing===null||!Number.isFinite(f.kcalPerServing)||f.kcalPerServing<0||f.adequacy==='unknown')) {
    return {items:remaining(core),kcal:null,supplementalFraction:null,feasible:false,reasons:['Planning disabled: verify food profiles and nutritional reference. Core routine shown, not a nutritional prescription.']};
  }
  const expected=previousDays(input.day,7);
  const recent=expected.map(d=>input.history.find(h=>h.day===d));
  const complete=recent.every(h=>h?.completeLog&&h.reliable&&Number.isFinite(h.kcal)&&h.kcal>0&&Number.isFinite(h.supplemental)&&h.supplemental>=0&&h.supplemental<=h.kcal);
  const historyRatio=complete?recent.reduce((s,h)=>s+h!.supplemental,0)/recent.reduce((s,h)=>s+h!.kcal,0):null;
  const treatLimit=Math.min(50,Math.max(0,Math.floor(Number.isFinite(input.treatLimit)?input.treatLimit:0)));
  if(served.some(r=>!r.food.verified||r.food.kcalPerServing===null||!Number.isFinite(r.food.kcalPerServing)||r.food.kcalPerServing<0||r.food.adequacy==='unknown'||!Number.isFinite(r.offered)||!Number.isFinite(r.discarded)||r.offered<0||r.discarded<0||r.discarded>r.offered)){
    return {items:[],kcal:null,supplementalFraction:null,feasible:false,reasons:['Remaining-day calculation unavailable: previously served food has unverified nutritional data.']};
  }
  const reserved=served.reduce((sum,r)=>sum+(r.offered-r.discarded)*r.food.kcalPerServing!,0);
  const reservedSupplemental=served.filter(r=>r.food.adequacy==='supplemental').reduce((sum,r)=>sum+(r.offered-r.discarded)*r.food.kcalPerServing!,0);
  const servedTreats=served.filter(r=>r.food.category==='chase').reduce((sum,r)=>sum+r.offered,0);
  let best:PlanResult|null=null,score=Infinity;
  for(let treats=2;treats<=treatLimit;treats++){
    for(let mask=0;mask<8;mask++){
      for(const fourth of [null,'pate','dry','lickable'] as const){
        const items=[...core,{meal:'lunch',category:'chase',quantity:Math.ceil(treats/2)},{meal:'dinner',category:'chase',quantity:Math.floor(treats/2)}] as PlanItem[];
        (['breakfast','lunch','dinner'] as const).forEach((meal,i)=>{if(mask&(1<<i))items.push({meal,category:'lickable',quantity:1});});
        if(fourth)items.push({meal:'fourth',category:fourth,quantity:1});
        const future=remaining(items);
        const futureTreats=future.filter(i=>i.category==='chase').reduce((sum,i)=>sum+i.quantity,0);
        if(futureTreats>Math.max(0,treatLimit-servedTreats)&&futureTreats>future.filter(i=>i.category==='chase').length)continue;
        let kcal=reserved,supplemental=reservedSupplemental;
        for(const item of future){const f=foods[item.category];const energy=f.kcalPerServing!*item.quantity;kcal+=energy;if(f.adequacy==='supplemental')supplemental+=energy;}
        const fraction=kcal>0?supplemental/kcal:1;
        const excess=Math.max(0,kcal-target.max),deficit=Math.max(0,target.min-kcal);
        const supplementalExcess=Math.max(0,supplemental-Math.min(kcal,target.min)*.1);
        // Cap supplemental budget at the minimum reference energy: adding complete food above that reference cannot improve the composition score.
        const rank=(excess+deficit)*1000+supplementalExcess*1000+(historyRatio!==null&&historyRatio>.1?supplemental*.5:0)-futureTreats*.15+Math.max(0,kcal-target.min)*.01+(fourth?1:0)+(fourth==='dry'?1:0);
        if(rank<score){score=rank;best={items:future,kcal,supplementalFraction:fraction,feasible:excess===0&&deficit===0&&supplementalExcess<1e-9&&servedTreats+futureTreats<=treatLimit,reasons:[]};}
      }
    }
  }
  if(!best)return {items:remaining(core),kcal:null,supplementalFraction:null,feasible:false,reasons:['Treat limit conflicts with two protected enrichment opportunities. Review configuration.']};
  if(served.length)best.reasons.push('Previously offered food less documented discards is reserved conservatively; suggestions omit already served meal/category pairs.');
  best.reasons.push('Preserves remaining primary meals and enrichment opportunities; elapsed meals are not reassigned.');
  if(historyRatio!==null&&historyRatio>.1)best.reasons.push('Reliable recent supplemental intake exceeds the configured 10% guideline; prioritizes composition without increasing energy to dilute supplemental intake.');
  if(historyRatio===null)best.reasons.push('Insufficient reliable history; no history-based adjustment.');
  if(!best.feasible)best.reasons.push('No enumerated combination meets all reference objectives; review product choices and targets.');
  return best;
}
