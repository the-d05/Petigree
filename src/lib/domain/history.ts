import {localDay,previousDays} from './calendar';
import {summarize,rollingTrend,type Serving,type DailyTotal} from './nutrition';
/** Completeness is explicitly attested; absence of records is never a zero-intake day. */
export function dailyHistory(records:readonly Serving[],completeDays:readonly string[],zone:string,day:string,count:number):DailyTotal[]{
 const grouped=new Map<string,Serving[]>();
 for(const r of records){const key=localDay(r.servedAt,zone);const group=grouped.get(key)??[];group.push(r);grouped.set(key,group);}
 const marked=new Set(completeDays);
 return previousDays(day,count).map(key=>{
  const entries=grouped.get(key)??[],total=summarize(entries);
  return {day:key,completeLog:marked.has(key)&&entries.length>0,reliable:entries.length>0&&total.reliable,kcal:total.kcal,supplemental:total.supplemental};
 });
}
export function historyTrends(records:readonly Serving[],completeDays:readonly string[],zone:string,day:string){
 return [3,7,14,30,90].map(days=>({days,trend:rollingTrend(dailyHistory(records,completeDays,zone,day,days),days)}));
}
