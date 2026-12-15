import {json} from '@sveltejs/kit';
import type {RequestHandler} from './$types';
import {database} from '$lib/server/db';
import {getProfile} from '$lib/server/profile';
import {localDay,previousDays} from '$lib/domain/calendar';
import {z} from 'zod';
const schema=z.object({day:z.string(),complete:z.boolean()}).strict();
type Marks=Record<string,string|{zone:string;revision:number}>;
function marks(){return database().setting<Marks>('complete-days',{});}
function validMarks(){const zone=getProfile().zone,ledger=database().read();return Object.entries(marks()).filter(([day,mark])=>typeof mark!=='string'&&mark.zone===zone&&!ledger.events.some(e=>e.revision>mark.revision&&e.changes.some(c=>[c.before,c.after].some(r=>r&&localDay(r.servedAt,zone)===day)))).map(([day])=>day);}
export const GET:RequestHandler=()=>json(validMarks());
export const POST:RequestHandler=async({request})=>{
 try{
 const {day,complete}=schema.parse(await request.json());
 const zone=getProfile().zone;
 const today=localDay(new Date().toISOString(),zone);
 previousDays(day,1);
 if(day>=today)return json({error:'Only past days can be marked complete'},{status:400});
 const next=marks();
 if(complete){
 if(!Object.values(database().read().records).some(r=>localDay(r.servedAt,zone)===day))return json({error:'No records on this day'},{status:400});
 next[day]={zone,revision:database().read().revision};
 }else delete next[day];
 database().setSetting('complete-days',next);
 return json(validMarks());
 }catch{return json({error:'Invalid day completeness request'},{status:400});}
};
