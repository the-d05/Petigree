import {localDay,previousDays} from './calendar';
import type {FoodRecord} from './feeding';
import {keys,options,type Observation} from './observation';

export const pageSize=25;
export function servingHistory(records:readonly FoodRecord[],zone:string,date:string){
 const selected=date?records.filter(r=>localDay(r.servedAt,zone)===date):[...records];
 // Parse once per selected record rather than twice per sort comparison.
 return selected.map(record=>({record,time:Date.parse(record.servedAt)}))
  .sort((a,b)=>b.time-a.time||a.record.id.localeCompare(b.record.id))
  .map(entry=>entry.record);
}
export function historyPage(records:readonly FoodRecord[],requested:number){
 const last=Math.max(0,Math.ceil(records.length/pageSize)-1);
 const index=Math.max(0,Math.min(requested,last)),start=index*pageSize;
 return {index,last,start,items:records.slice(start,start+pageSize)};
}

export type CareReading={kind:string;at:string;observation?:Observation;weightKg?:number};
export type Period=7|30|90|365;
export function careWindow(care:readonly CareReading[],zone:string,day:string,days:Period){
 const start=previousDays(day,days-1)[0];
 const rows=care.filter(r=>r.kind==='observation'||r.kind==='weight')
  .map(r=>({...r,date:localDay(r.at,zone)}))
  .filter(r=>r.date>=start&&r.date<=day).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 const weights=rows.filter(r=>r.kind==='weight'&&r.weightKg!==undefined);
 const observations=rows.filter(r=>r.kind==='observation'&&r.observation);
 const moisture=observations.filter(r=>r.observation!.foodWaterMl!==undefined);
 const coverage=(entries:typeof rows)=>new Set(entries.map(r=>r.date)).size;
 const categories=keys.map(key=>{
  const readings=observations.filter(r=>r.observation![key]!==undefined);
  return {key,days:coverage(readings),counts:options[key].map(value=>({
   value,count:readings.filter(r=>r.observation![key]===value).length
  })).filter(c=>c.count>0)};
 });
 return {start,days,categories,weightDays:coverage(weights),first:weights[0],latest:weights.at(-1),
  moistureDays:coverage(moisture),moistureMl:moisture.length?
   moisture.reduce((sum,r)=>sum+r.observation!.foodWaterMl!,0):null};
}
