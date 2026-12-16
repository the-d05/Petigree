import {markCareChanged} from './care-version';
import {options} from '../domain/observation';
import {z} from 'zod';
import {database} from './db';
const observation=z.object({
 appetite:z.enum(options.appetite).optional(),
 preference:z.enum(options.preference).optional(),
 participation:z.enum(options.participation).optional(),
 enrichment:z.enum(options.enrichment).optional(),
 foodWaterMl:z.number().finite().nonnegative().optional()
}).strict();
export const careSchema=z.object({observation:observation.optional(),id:z.string().uuid(),kind:z.enum(['weight','grooming','medication','vaccination','vet','observation','bcs']),at:z.string().datetime({offset:true}),title:z.string().trim().min(1).max(200),notes:z.string().max(4000),weightKg:z.number().finite().positive().max(200).optional(),bcs:z.number().int().min(1).max(9).optional(),dueAt:z.string().datetime({offset:true}).nullable(),repeatDays:z.number().int().min(1).max(3650).optional(),supersedes:z.string().uuid().optional(),correctionReason:z.string().trim().min(1).max(1000).optional()}).strict().superRefine((r,ctx)=>{if(r.observation&&r.kind!=='observation')ctx.addIssue({code:'custom',message:'Observation fields require an observation record'});
 if(r.repeatDays!==undefined&&r.dueAt===null)ctx.addIssue({code:z.ZodIssueCode.custom,message:'Recurring care requires a due date'});if(Boolean(r.supersedes)!==Boolean(r.correctionReason))ctx.addIssue({code:z.ZodIssueCode.custom,message:'Corrections require original record and reason'});if(r.kind==='weight'&&r.weightKg===undefined)ctx.addIssue({code:z.ZodIssueCode.custom,message:'Weight required'});if(r.kind==='bcs'&&r.bcs===undefined)ctx.addIssue({code:z.ZodIssueCode.custom,message:'BCS required'});});
export type CareRecord=z.infer<typeof careSchema>;
export function careAudit(){return database().setting<CareRecord[]>('care',[]);}
export function careRecords(){const all=careAudit(),replaced=new Set(all.map(r=>r.supersedes));return all.filter(r=>!replaced.has(r.id));}
export class DuplicateMedication extends Error {
 constructor(readonly prior:CareRecord){super('Possible duplicate medication record');}
}
function normalized(title:string){return title.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');}
export function addCare(input:unknown,acknowledged:string|null=null){const record=careSchema.parse(input);
 return database().transaction(()=>saveCare(record,acknowledged));
}
function saveCare(record:CareRecord,acknowledged:string|null){
 if(database().setting<{ids:string[]}[]>('care-removals',[]).some(batch=>batch.ids.some(id=>id.toLowerCase()===record.id.toLowerCase())))throw Error('Record previously removed');
 const records=careAudit();const prior=records.find(r=>r.id.toLowerCase()===record.id.toLowerCase());if(prior){if(JSON.stringify(prior)!==JSON.stringify(record))throw Error('Conflicting record');return careRecords();}if(record.supersedes&&!careRecords().some(r=>r.id===record.supersedes&&r.kind===record.kind))throw Error('Correction target is no longer active or kind differs');
 if(record.kind==='medication'){
  const match=careRecords().reverse().find(r=>r.kind==='medication'&&r.id!==record.supersedes&&
   normalized(r.title)===normalized(record.title)&&Math.abs(Date.parse(r.at)-Date.parse(record.at))<=86400000);
  if(match&&match.id!==acknowledged)throw new DuplicateMedication(match);
 }
 const next=[...records,record];database().setSetting('care',next);markCareChanged();return careRecords();}
