import type {Ledger} from '#lib/domain/feeding';
import {randomUUID} from 'node:crypto';
import {json} from '@sveltejs/kit';
import type {RequestHandler} from './$types';
import {database} from '#lib/server/db';
import {getProfile} from '#lib/server/profile';
import {localDay} from '#lib/domain/calendar';
import {historyHeader,historyStamp,historySequenceHeader} from '#lib/domain/history-review';
import {z} from 'zod';
import {marks,validMarks} from '#lib/server/completeness';
import {careVersion} from '#lib/server/care-version';

const schema=z.object({day:z.iso.date(),complete:z.boolean()}).strict();
function stamp(profileRevision:number){
 const db=database();
 return historyStamp(db.revision(),profileRevision,db.setting('complete-days-version','initial'));
}
function sequence(){
 const order=database().setting<number>('complete-days-sequence',0);
 if(!Number.isSafeInteger(order)||order<0)throw Error('Invalid journal sequence');
 return order;
}
function history(profileRevision:number,ledger?:Ledger){
 return json(validMarks(ledger),{headers:{
  'x-petigree-care-version':careVersion(),[historyHeader]:stamp(profileRevision),
  [historySequenceHeader]:String(sequence())
 }});
}

export const GET:RequestHandler=()=>database().transaction(()=>history(getProfile().revision),'read');
export const POST:RequestHandler=async({request})=>{
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return json({error:'Invalid day completeness request'},{status:400});
 const {day,complete}=parsed.data;
 const db=database();
 return db.transaction(()=>{
  const {zone,revision}=getProfile();
  // Check the review and write under one SQLite writer lock. Old clients
  // without a review stamp must refresh before they can change a mark.
  if(request.headers.get(historyHeader)!==stamp(revision))
   return json({error:'History changed. Review the day again.'},{status:409});
  if(day>=localDay(new Date().toISOString(),zone))
   return json({error:'Only past days can be marked complete'},{status:400});
  const next=marks();
  const ledger=complete?db.read():undefined;
  if(ledger){
   if(!Object.values(ledger.records).some(r=>localDay(r.servedAt,zone)===day))
    return json({error:'No records on this day'},{status:400});
   next[day]={zone,revision:ledger.revision};
  }else delete next[day];
  db.setSetting('complete-days',next);
  db.setSetting('complete-days-version',randomUUID());
  db.setSetting('complete-days-sequence',sequence()+1);
  return history(revision,ledger);
 });
};
