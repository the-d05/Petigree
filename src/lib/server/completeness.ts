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
 let earliest=ledger.revision;
 for(const [day,mark] of Object.entries(saved)){
  if(typeof mark!=='string'&&mark.zone===zone&&mark.revision<=ledger.revision){
   dates.set(day,mark.revision);
   earliest=Math.min(earliest,mark.revision);
  }
 }
 if(!dates.size)return [];
 const byInstant=new Map<string,string>();
 function invalidate(at:string,revision:number){
  let day=byInstant.get(at);
  if(!day){day=localDay(at,zone);byInstant.set(at,day);}
  const marked=dates.get(day);
  if(marked!==undefined&&revision>marked)dates.delete(day);
 }
 // Events are ordered by revision. A reset can leave a nonzero starting
 // revision, so compare revisions directly rather than indexing by them.
 for(let i=ledger.events.length-1;i>=0&&dates.size;i--){
  const event=ledger.events[i];
  if(event.revision<=earliest)break;
  for(const {before,after} of event.changes){
   if(before)invalidate(before.servedAt,event.revision);
   if(after&&before?.servedAt!==after.servedAt)invalidate(after.servedAt,event.revision);
  }
 }
 return [...dates.keys()];
}
const cache=new WeakMap<ReturnType<typeof database>,{version:string;dates:string[]}>();
export function validMarks(ledger?:Ledger){
 const db=database();
 // The setting version includes rollback and external commits. Local care
 // and plan writes cannot change the ledger, household zone or marks.
 const version=JSON.stringify([db.settingVersion('complete-days'),db.revision(),db.settingVersion('profile')]);
 const cached=cache.get(db);
 if(cached?.version===version)return cached.dates.slice();
 const saved=marks();
 const dates=Object.keys(saved).length?completeDates(saved,ledger??db.read(),getProfile().zone):[];
 cache.set(db,{version,dates});
 return dates.slice();
}
