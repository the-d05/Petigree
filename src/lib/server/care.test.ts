import {it,expect,vi} from 'vitest';
import {addCare,careRecords,DuplicateMedication} from './care';
import {nextReminder,dueInstant} from '../domain/care-time';
vi.mock('./db',()=>{
 let items:unknown[]=[];
 return {database:()=>({transaction:(work:()=>unknown)=>work(),setting:(key:string)=>key==="care"?items:[],setSetting:(key:string,v:unknown[])=>{if(key==='care')items=v;}})};
});
const zone='America/New_York';
it('preserves instructed time across calendar and offset changes',()=>{
 expect(nextReminder('2024-02-28T13:00:00Z',1,zone)).toBe('2024-02-29T08:00');
 expect(dueInstant(nextReminder('2026-03-07T13:00:00Z',1,zone),zone)).toBe('2026-03-08T12:00:00.000Z');
 expect(dueInstant(nextReminder('2026-10-31T12:00:00Z',1,zone),zone)).toBe('2026-11-01T13:00:00.000Z');
 expect(nextReminder('2026-12-31T23:00:00Z',1,'Asia/Tokyo')).toBe('2027-01-02T08:00');
 expect(()=>dueInstant('2026-11-01T01:30',zone)).toThrow('repeated');
 expect(()=>dueInstant('2026-03-08T02:30',zone)).toThrow('skipped');
});
it('requires explicit duplicate acknowledgment tied to the current active record',()=>{
 const first={id:crypto.randomUUID(),kind:'medication',title:'Example A',at:'2026-12-01T23:00:00Z',notes:'',dueAt:null};
 const second={...first,id:crypto.randomUUID(),title:' example   a ',at:'2026-12-02T01:00:00Z'};
 expect(()=>addCare({...first,repeatDays:1})).toThrow();
 expect(addCare(first)).toHaveLength(1);
 expect(addCare(first)).toHaveLength(1);
 expect(()=>addCare(second)).toThrow(DuplicateMedication);
 expect(careRecords()).toHaveLength(1);
 expect(addCare(second,first.id)).toHaveLength(2);
 expect(()=>addCare({...second,id:crypto.randomUUID()},first.id)).toThrow(DuplicateMedication);
 expect(addCare({...second,id:crypto.randomUUID(),at:'2026-12-03T01:00:01Z'})).toHaveLength(3);
});
import {careSchema} from './care';
import {observationLines} from '../domain/observation';
it('keeps absent observations distinct from zero and refuses invalid data',()=>{
 const entry={id:crypto.randomUUID(),kind:'observation',title:'Meal',at:'2026-12-01T23:00:00Z',notes:'',dueAt:null};
 expect(observationLines(careSchema.parse(entry).observation)).toEqual([]);
 const observation={foodWaterMl:0,participation:'none'};
 expect(observationLines(careSchema.parse({...entry,observation}).observation)).toHaveLength(2);
 expect(careSchema.safeParse({...entry,observation:{foodWaterMl:-1}}).success).toBe(false);
 expect(careSchema.safeParse({...entry,kind:'vet',observation}).success).toBe(false);
});
