import {z} from 'zod';
import {database} from './db';
export const careSchema=z.object({id:z.string().uuid(),kind:z.enum(['weight','grooming','medication','vaccination','vet','observation','bcs']),at:z.string().datetime({offset:true}),title:z.string().min(1).max(200),notes:z.string().max(4000),weightKg:z.number().finite().positive().max(200).optional(),bcs:z.number().int().min(1).max(9).optional(),dueAt:z.string().datetime({offset:true}).nullable()}).strict().superRefine((r,ctx)=>{if(r.kind==='weight'&&r.weightKg===undefined)ctx.addIssue({code:z.ZodIssueCode.custom,message:'Weight required'});if(r.kind==='bcs'&&r.bcs===undefined)ctx.addIssue({code:z.ZodIssueCode.custom,message:'BCS required'});});
export type CareRecord=z.infer<typeof careSchema>;
export function careRecords(){return database().setting<CareRecord[]>('care',[]);}
export function addCare(input:unknown){const record=careSchema.parse(input);const records=careRecords();const prior=records.find(r=>r.id===record.id);if(prior){if(JSON.stringify(prior)!==JSON.stringify(record))throw Error('Conflicting record');return records;}const next=[...records,record];database().setSetting('care',next);return next;}
