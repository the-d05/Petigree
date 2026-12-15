import type { Category, Meal, FoodVersion } from './nutrition';
import { allowedCategories } from './nutrition';

export const foodLabels: Record<Category,string> = {
  pate: 'Paté', dry: 'Dry Food', chase: 'Treats', lickable: 'Licky'
};

export interface FoodRecord {
  id: string;
  petId: string;
  food: FoodVersion;
  meal: Meal;
  servedAt: string;
  offered: number;
  consumed: number | null;
  confidence: 'unknown' | 'observed' | 'assumed';
  discarded: number;
  unresolved: number;
  finalizedAt: string | null;
  observedAt: string | null;
}
export type Action =
  | { type: 'serve'; id: string; petId: string; food: FoodVersion; meal: Meal; offered: number; dryMode?: 'top-up' | 'replace' }
  | { type: 'observe'; id: string; consumed: number }
  | { type: 'discard'; id: string; amount: number }
  | { type: 'finalize'; id: string }
  | { type: 'remove'; id: string; consumed: number | null };
export interface Change { id: string; before: FoodRecord | null; after: FoodRecord | null }
export interface Event { id: string; at: string; revision: number; changes: readonly Change[]; reverses?: string }
export interface Ledger { revision: number; records: Readonly<Record<string,FoodRecord>>; events: readonly Event[] }
export const emptyLedger = (): Ledger => ({revision:0,records:{},events:[]});
function requireCondition(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
function validate(record: FoodRecord) {
  requireCondition(Number.isFinite(record.offered) && record.offered>0,'Invalid offered quantity');
  requireCondition(Number.isFinite(record.discarded) && record.discarded>=0,'Invalid discard');
  requireCondition(record.consumed===null || (Number.isFinite(record.consumed) && record.consumed>=0),'Invalid consumption');
  requireCondition(Number.isFinite(record.unresolved) && record.unresolved>=0 && (record.consumed??0)+record.discarded+record.unresolved<=record.offered,'Quantity exceeds serving');
  if(record.food.category==='chase') requireCondition([record.offered,record.discarded,record.consumed??0].every(Number.isInteger),'Treat quantities must be integers');
}
function close(record: FoodRecord, at: string): FoodRecord {
  if(record.finalizedAt) return record;
  return {...record, finalizedAt:at,
    consumed:record.consumed??record.offered-record.discarded,
    unresolved:record.consumed===null?0:record.offered-record.discarded-record.consumed,
    confidence:record.consumed===null?'assumed':record.confidence};
}
function apply(state:Ledger,event:Event):Ledger {
  const records={...state.records};
  for(const change of event.changes) {
    if(change.after) {validate(change.after);records[change.id]=change.after;}
    else delete records[change.id];
  }
  return {revision:event.revision,records,events:[...state.events,event]};
}
function prepare(state:Ledger,id:string,at:string,expected:number) {
  requireCondition(id.length>0 && Number.isFinite(Date.parse(at)),'Invalid event metadata');
  const existing=state.events.find(e=>e.id===id);
  requireCondition(!existing,'Duplicate event ID; API must verify matching payload before returning prior result');
  requireCondition(state.revision===expected,'Revision conflict');
}
export function execute(state:Ledger,action:Action,eventId:string,at:string,expected=state.revision):Ledger {
  prepare(state,eventId,at,expected);
  const changes:Change[]=[];
  const update=(before:FoodRecord|null,after:FoodRecord|null)=>{
    requireCondition(before||after,'Empty change');
    changes.push({id:(after??before)!.id,before,after});
  };
  if(action.type==='serve'){
    requireCondition(!state.records[action.id],'Serving already exists');
    requireCondition(allowedCategories[action.meal].includes(action.food.category),'Category not permitted in meal');
    requireCondition(action.food.category!=='dry'||action.dryMode==='top-up'||action.dryMode==='replace','Dry serving needs top-up or replacement semantics');
    if(action.food.category!=='chase'&&action.dryMode!=='top-up'){
      for(const prior of Object.values(state.records)){
        if(prior.petId===action.petId&&prior.food.category===action.food.category&&!prior.finalizedAt){
          if(action.food.category==='dry') {
            requireCondition(prior.consumed!==null && prior.consumed+prior.discarded===prior.offered,
              'Reconcile previous dry food before replacement');
          }
          update(prior,close(prior,at));
        }
      }
    }
    const chase=action.food.category==='chase';
    update(null,{id:action.id,petId:action.petId,food:{...action.food},meal:action.meal,servedAt:at,
      offered:action.offered,consumed:chase?action.offered:null,confidence:chase?'observed':'unknown',
      discarded:0,unresolved:0,finalizedAt:chase?at:null,observedAt:chase?at:null});
  } else {
    const prior=state.records[action.id];
    requireCondition(prior,'Unknown serving');
    if(action.type==='observe') update(prior,{...prior,consumed:action.consumed,confidence:'observed',observedAt:at,
      unresolved:prior.finalizedAt?prior.offered-prior.discarded-action.consumed:0});
    if(action.type==='remove') {
      const consumed=action.consumed;
      update(prior,{...prior,consumed,confidence:consumed===null?'unknown':'observed',
        discarded:consumed===null?prior.discarded:prior.offered-consumed,
        unresolved:consumed===null?prior.offered-prior.discarded:0,
        observedAt:at,finalizedAt:prior.finalizedAt??at});
    }
    if(action.type==='discard') {
      requireCondition(Number.isFinite(action.amount)&&action.amount>0,'Invalid discard amount');
      update(prior,{...prior,discarded:prior.discarded+action.amount,unresolved:Math.max(0,prior.unresolved-action.amount)});
    }
    if(action.type==='finalize') update(prior,close(prior,at));
  }
  return apply(state,{id:eventId,at,revision:state.revision+1,changes});
}
// Undo/redo is a compensating event. Only the current ledger tip may be reversed
// in this initial reducer, avoiding silent overwrites of intervening changes.
export function reverseLatest(state:Ledger,eventId:string,at:string,expected=state.revision):Ledger {
  prepare(state,eventId,at,expected);
  const last=state.events.at(-1);
  requireCondition(last,'No event to reverse');
  return apply(state,{id:eventId,at,revision:state.revision+1,reverses:last.id,
    changes:[...last.changes].reverse().map(c=>({id:c.id,before:c.after,after:c.before}))});
}
