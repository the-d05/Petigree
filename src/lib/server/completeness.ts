import {database} from './db';
import {getProfile} from './profile';
import {localDay} from '#lib/domain/calendar';
import type {Ledger} from '#lib/domain/feeding';
export type Marks=Record<string,string|{zone:string;revision:number}>;
export function marks(){return database().setting<Marks>('complete-days',{});}

// Check every changed serving against its own attestation. Reversals can
// remove the record, so inspecting only the current records is insufficient.
export function completeDates(saved:Marks,ledger:Ledger,zone:string):string[]{
 const dates=new Map<string,number>();
 for(const [day,mark] of Object.entries(saved)){
  if(typeof mark!=='string'&&mark.zone===zone&&mark.revision<=ledger.revision)dates.set(day,mark.revision);
 }
 if(!dates.size)return [];
 const byInstant=new Map<string,string>();
 function invalidate(at:string,revision:number){
  let day=byInstant.get(at);
  if(!day){day=localDay(at,zone);byInstant.set(at,day);}
  const marked=dates.get(day);
  if(marked!==undefined&&revision>marked)dates.delete(day);
 }
 for(const event of ledger.events){
  if(!dates.size)break;
  for(const {before,after} of event.changes){
   if(before)invalidate(before.servedAt,event.revision);
   if(after&&before?.servedAt!==after.servedAt)invalidate(after.servedAt,event.revision);
  }
 }
 return [...dates.keys()];
}
const cache=new WeakMap<ReturnType<typeof database>,{version:string;dates:string[]}>();
export function validMarks(ledger?:Ledger){
 const db=database(),version=db.version(),cached=cache.get(db);
 if(cached?.version===version)return cached.dates.slice();
 const dates=completeDates(marks(),ledger??db.read(),getProfile().zone);
 cache.set(db,{version,dates});
 return dates.slice();
}
