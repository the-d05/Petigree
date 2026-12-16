import {json} from '@sveltejs/kit';
import type {RequestHandler} from './$types';
import {database} from '#lib/server/db';
import {getProfile} from '#lib/server/profile';
import {localDay,previousDays} from '#lib/domain/calendar';
import {z} from 'zod';
const schema=z.object({day:z.string(),complete:z.boolean()}).strict();
import {marks,validMarks} from '#lib/server/completeness';
import {careVersion} from '#lib/server/care-version';
export const GET:RequestHandler=()=>json(validMarks(),{headers:{'x-petigree-care-version':careVersion()}});
export const POST:RequestHandler=async({request})=>{
 try{
 const {day,complete}=schema.parse(await request.json());
 const db=database();
 return db.transaction(()=>{
 const zone=getProfile().zone;
 const today=localDay(new Date().toISOString(),zone);
 previousDays(day,1);
 if(day>=today)return json({error:'Only past days can be marked complete'},{status:400});
 const next=marks();
 if(complete){
 const ledger=db.read();
 if(!Object.values(ledger.records).some(r=>localDay(r.servedAt,zone)===day))return json({error:'No records on this day'},{status:400});
 next[day]={zone,revision:ledger.revision};
 }else delete next[day];
 db.setSetting('complete-days',next);
 return json(validMarks());
 });
 }catch{return json({error:'Invalid day completeness request'},{status:400});}
};
