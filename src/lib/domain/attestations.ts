import {localDay} from './calendar';
import type {Ledger} from './feeding';

// A local correction or reversal can affect an earlier serving day, even
// when that serving no longer exists in the materialized records.
export function unaffectedDays(days:readonly string[],base:Ledger,next:Ledger,zone:string):string[]{
 if(!days.length||base.generation!==next.generation||next.revision<base.revision)return [];
 const count=next.revision-base.revision;
 if(count>next.events.length)return [];
 const remaining=new Set(days);
 for(let i=next.events.length-count;i<next.events.length&&remaining.size;i++){
  const event=next.events[i];
  if(event.revision!==next.revision-(next.events.length-i-1))return [];
  for(const {before,after} of event.changes){
   if(before)remaining.delete(localDay(before.servedAt,zone));
   if(after&&after.servedAt!==before?.servedAt)remaining.delete(localDay(after.servedAt,zone));
  }
 }
 return [...remaining];
}
