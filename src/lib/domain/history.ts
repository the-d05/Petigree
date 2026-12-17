import {localDay,previousDays} from './calendar';
import {summarize,rollingTrend,type Serving} from './nutrition';
/** Completeness is explicitly attested; absence of records is never a zero-intake day. */
export function dailyHistory(records:readonly Serving[],completeDays:readonly string[],zone:string,day:string,count:number){
 const days=previousDays(day,count),wanted=new Set(days);
 const grouped=new Map<string,Serving[]>();
 for(const r of records){const key=localDay(r.servedAt,zone);if(!wanted.has(key))continue;const group=grouped.get(key)??[];group.push(r);grouped.set(key,group);}
 const marked=new Set(completeDays);
 return days.map(key=>{
  const entries=grouped.get(key)??[],total=summarize(entries);
  return {day:key,recorded:entries.length>0,estimated:entries.some(r=>r.confidence==='assumed'),completeLog:marked.has(key)&&entries.length>0,reliable:entries.length>0&&total.reliable,kcal:total.kcal,supplemental:total.supplemental};
 });
}
export function historyTrends(records:readonly Serving[],completeDays:readonly string[],zone:string,day:string){
 return summarizePeriods(dailyHistory(records,completeDays,zone,day,365));
}

export function summarizePeriods(history:ReturnType<typeof dailyHistory>){
 return [3,7,14,30,90,365].map(days=>{
  const window=history.slice(-days);
  const missing=days-window.filter(d=>d.recorded).length;
  const estimated=window.filter(d=>d.estimated).length;
  const usable=window.filter(d=>rollingTrend([d],1)!==null).length;
  return {days,missing,estimated,usable,trend:rollingTrend(window,days)};
 });
}

export function describePeriod(t:ReturnType<typeof summarizePeriods>[number]){
 const average=t.trend?t.trend.averageKcal.toFixed(1)+' kcal/day':'Insufficient reliable records';
 return t.days+' days: '+average+'. '+t.usable+' usable, '+t.missing+' missing, '+t.estimated+' estimated, '+(t.days-t.usable-t.missing-t.estimated)+' other incomplete or uncertain.';
}

/** Residual dry food is available across days without another offer or consumption event. */
export function dryCarryover(records:readonly Serving[],zone:string,day:string):Serving[]{
 return records.flatMap(r=>{
  if(r.food.category!=='dry'||r.finalizedAt||localDay(r.servedAt,zone)>=day)return [];
  const offered=r.offered-(r.consumed??0)-r.discarded-(r.unresolved??0);
  return offered>0?[{...r,offered,consumed:null,discarded:0,unresolved:0,confidence:'unknown' as const}]:[];
 });
}
