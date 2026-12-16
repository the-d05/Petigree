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
export interface Event { id: string; at: string; revision: number; changes: readonly Change[]; fingerprint: string; reverses?: string }
export interface Ledger { generation?: string; revision: number; records: Readonly<Record<string,FoodRecord>>; events: readonly Event[] }
export const emptyLedger = (): Ledger => ({revision:0,records:Object.create(null),events:[]});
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
  const records: Record<string,FoodRecord> = Object.assign(Object.create(null),state.records);
  for(const change of event.changes) {
    if(change.after) {validate(change.after);records[change.id]=change.after;}
    else delete records[change.id];
  }
  return {...state,revision:event.revision,records,events:[...state.events,event]};
}
// Canonical JSON for retry identity. Transport validation must reject non-JSON inputs.
function canonical(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return '['+value.map(canonical).join(',')+']';
  if (value && typeof value === 'object') {
    const entries=Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0);
    return '{'+entries.map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}';
  }
  throw new Error('Invalid request payload');
}
export function eventFingerprint(input:{at:string;action?:Action;reverse?:string}){
 return canonical(input.action?{action:input.action,at:input.at}:{reverse:input.reverse,at:input.at});
}
function prepare(state:Ledger,id:string,at:string,expected:number,fingerprint:string):boolean {
  requireCondition(typeof id==='string' && id.length>0 && Number.isFinite(Date.parse(at)),'Invalid event metadata');
  const existing=state.events.find(e=>e.id===id);
  if(existing) {
    requireCondition(existing.fingerprint===fingerprint,'Duplicate event ID with different payload');
    return false;
  }
  requireCondition(state.revision===expected,'Revision conflict');
  return true;
}
export function execute(state:Ledger,action:Action,eventId:string,at:string,expected=state.revision):Ledger {
  const event=actionEvent(state,action,eventId,at,expected);
  return event?apply(state,event):state;
}
function actionEvent(state:Ledger,action:Action,eventId:string,at:string,expected:number,index?:ServingIndex):Event|undefined {
  const fingerprint=eventFingerprint({action,at});
  if(!prepare(state,eventId,at,expected,fingerprint)) return;
  requireCondition(typeof action.id==='string' && action.id.length>0,'Invalid serving ID');
  requireCondition(['serve','observe','discard','finalize','remove'].includes(action.type),'Unknown action');
  const changes:Change[]=[];
  const update=(before:FoodRecord|null,after:FoodRecord|null)=>{
    requireCondition(before||after,'Empty change');
    changes.push({id:(after??before)!.id,before,after});
  };
  if(action.type==='serve'){
    const reused=index?index.used.has(action.id):state.events.some(e=>e.changes.some(c=>c.id===action.id));
    requireCondition(!state.records[action.id]&&!reused,'Serving already exists or ID was previously used');
    requireCondition(Object.hasOwn(allowedCategories,action.meal) && allowedCategories[action.meal].includes(action.food.category),'Category not permitted in meal');
    requireCondition(action.food.category!=='dry'||action.dryMode==='top-up'||action.dryMode==='replace','Dry serving needs top-up or replacement semantics');
    requireCondition(action.food.category==='dry'||action.dryMode===undefined,'Dry mode only applies to dry food');
    const history=index?.history(action.petId,action.food.category);
    const records=history?history.open:Object.values(state.records);
    const time=Date.parse(at);
    const newer=history?history.latest>time:records.some(prior=>prior.petId===action.petId&&prior.food.category===action.food.category&&Date.parse(prior.servedAt)>time);
    requireCondition(!newer,'Serving predates a later serving; reconcile chronology');
    if(action.food.category!=='chase'&&action.dryMode!=='top-up'){
      for(const prior of records){
        if(prior.petId===action.petId&&prior.food.category===action.food.category&&!prior.finalizedAt){
          if(action.food.category==='dry') {
            requireCondition(prior.consumed!==null && prior.consumed+prior.discarded===prior.offered,
              'Reconcile previous dry food before replacement');
          }
          update(prior,close(prior,at));
        }
      }
    }
    requireCondition(typeof action.petId==='string' && action.petId.length>0 && typeof action.food.id==='string' && action.food.id.length>0,'Invalid pet or product ID');
    requireCondition(action.food.kcalPerServing===null || (Number.isFinite(action.food.kcalPerServing) && action.food.kcalPerServing>=0),'Invalid energy value');
    requireCondition(['complete','supplemental','unknown'].includes(action.food.adequacy) && typeof action.food.verified==='boolean','Invalid nutrition metadata');
    const chase=action.food.category==='chase';
    update(null,{id:action.id,petId:action.petId,food:{...action.food},meal:action.meal,servedAt:at,
      offered:action.offered,consumed:chase?action.offered:null,confidence:chase?'observed':'unknown',
      discarded:0,unresolved:0,finalizedAt:chase?at:null,observedAt:chase?at:null});
  } else {
    const prior=state.records[action.id];
    requireCondition(prior,'Unknown serving');
    requireCondition(Date.parse(at)>=Date.parse(prior.servedAt),'Observation predates serving');
    if(action.type==='observe') update(prior,{...prior,consumed:action.consumed,confidence:'observed',observedAt:at,
      unresolved:prior.finalizedAt?prior.offered-prior.discarded-action.consumed:0});
    if(action.type==='remove') {
      const consumed=action.consumed;
      requireCondition(consumed===null||consumed+prior.discarded<=prior.offered,'Consumption conflicts with previous discard');
      update(prior,{...prior,consumed,confidence:consumed===null?'unknown':'observed',
        discarded:consumed===null?prior.discarded:prior.offered-consumed,
        unresolved:consumed===null?prior.offered-prior.discarded:0,
        observedAt:at,finalizedAt:prior.finalizedAt??at});
    }
    if(action.type==='discard') {
      requireCondition(Number.isFinite(action.amount)&&action.amount>0,'Invalid discard amount');
      update(prior,{...prior,discarded:prior.discarded+action.amount,unresolved:Math.max(0,prior.unresolved-action.amount)});
    }
    if(action.type==='finalize') {
      requireCondition(prior.food.category!=='dry' || prior.finalizedAt || (prior.consumed!==null && prior.consumed+prior.discarded===prior.offered),'Reconcile previous dry food before finalization');
      update(prior,close(prior,at));
    }
  }
  return {id:eventId,at,revision:state.revision+1,changes,fingerprint};
}
// Resolve reversal chains to their original event and effective parity.
export function reversalState(state:Ledger){
 const roots=new Map<string,string>(), active=new Map<string,boolean>(), latest=new Map<string,string>();
 for(const e of state.events){
  const root=e.reverses?roots.get(e.reverses):e.id;
  if(!root)throw Error('Invalid reversal chain');
  roots.set(e.id,root);active.set(root,e.reverses?!active.get(root):true);latest.set(root,e.id);
 }
 return {roots,active,latest};
}
export function undoTarget(state:Ledger):string|undefined{
 const {active,latest}=reversalState(state);
 const root=[...state.events].reverse().find(e=>!e.reverses&&active.get(e.id));
 return root?latest.get(root.id):undefined;
}
export function redoTarget(state:Ledger):string|undefined{
 const {roots,active,latest}=reversalState(state);
 for(const e of [...state.events].reverse()){
  if(!e.reverses)return undefined;
  const root=roots.get(e.id)!;
  if(!active.get(root)&&latest.get(root)===e.id)return e.id;
 }
 return undefined;
}
// Reverse a specific event only when no later effective event has touched
// its affected records. Reversals are themselves reversible audit events.
export function reverseEvent(state:Ledger,targetId:string,eventId:string,at:string,expected=state.revision):Ledger {
  const event=reversalEvent(state,targetId,eventId,at,expected);
  return event?apply(state,event):state;
}
function reversalEvent(state:Ledger,targetId:string,eventId:string,at:string,expected:number):Event|undefined {
  const fingerprint=eventFingerprint({reverse:targetId,at});
  if(!prepare(state,eventId,at,expected,fingerprint)) return;
  const target=state.events.find(e=>e.id===targetId);
  requireCondition(target,'Unknown event to reverse');
  const {roots,active,latest}=reversalState(state);
  const root=roots.get(target.id)!;
  requireCondition(latest.get(root)===target.id,'Undo conflict: event already reversed');
  const original=state.events.find(e=>e.id===root)!;
  for(const change of target.changes) {
    const later=state.events.some(e=>!e.reverses&&e.revision>original.revision&&active.get(e.id)&&e.changes.some(c=>c.id===change.id));
    requireCondition(!later,'Undo conflict: serving changed after target event');
    requireCondition(canonical(state.records[change.id]??null)===canonical(change.after),'Undo conflict: state mismatch');
  }
  return {id:eventId,at,revision:state.revision+1,reverses:target.id,fingerprint,
    changes:[...target.changes].reverse().map(c=>({id:c.id,before:c.after,after:c.before}))};
}
export function reverseLatest(state:Ledger,eventId:string,at:string,expected=state.revision):Ledger {
  const existing=state.events.find(e=>e.id===eventId);
  const target=existing?.reverses??state.events.at(-1)?.id;
  requireCondition(target,'No event to reverse');
  return reverseEvent(state,target,eventId,at,expected);
}

// Apply only a contiguous suffix anchored to this confirmed ledger. A single
// records copy avoids cloning the whole household once per remote change.
export function applyDelta(base:Ledger,delta:import('./sync').Delta):Ledger{
 const anchor=base.events.at(-1);
 requireCondition(anchor&&anchor.id===delta.from.id&&anchor.revision===base.revision&&
  base.revision===delta.from.revision&&base.generation===delta.from.generation,'Unmatched ledger cursor');
 requireCondition(delta.events.length>0&&base.revision+delta.events.length===delta.revision,'Incomplete ledger update');
 const records:Record<string,FoodRecord>=Object.assign(Object.create(null),base.records);
 const ids=new Set(base.events.map(e=>e.id));
 let revision=base.revision;
 for(const event of delta.events){
  requireCondition(event.revision===++revision&&!ids.has(event.id)&&event.changes.length>0,'Invalid ledger sequence');
  ids.add(event.id);
  for(const {id,before,after} of event.changes){
   requireCondition(canonical(records[id]??null)===canonical(before),'Ledger change mismatch');
   if(after){requireCondition(after.id===id,'Invalid serving identity');validate(after);records[id]=after;}
   else delete records[id];
  }
 }
 return {...base,revision,records,events:[...base.events,...delta.events]};
}


// A replay owns its scratch records. Nothing reaches the input ledger and a
// failed compound entry leaves no partially closed servings in the next row.
export type FeedingRequest={generation?:string;eventId:string;at:string;expected:number;action?:Action;reverse?:string};
export function feedingSequence(base:Ledger){
 const events=[...base.events];
 const records:Record<string,FoodRecord>=Object.assign(Object.create(null),base.records);
 const state={...base,records,events};
 const index=new ServingIndex(state);
 let closed=false;
 return {
  get revision(){return state.revision;},
  append(request:FeedingRequest){
   requireCondition(!closed,'Closed feeding sequence');
   requireCondition(request.generation===state.generation,'Feeding history generation conflict');
   requireCondition(Boolean(request.action)!==Boolean(request.reverse),'Specify exactly one action');
   const {action,reverse,eventId,at,expected}=request;
   const event=action?actionEvent(state,action,eventId,at,expected,index):reversalEvent(state,reverse!,eventId,at,expected);
   if(!event)return;
   for(const change of event.changes)if(change.after)validate(change.after);
   for(const change of event.changes){
    if(change.after)records[change.id]=change.after;
    else delete records[change.id];
    index.update(change);
   }
   events.push(event);
   state.revision=event.revision;
   return event;
  },
  finish(){closed=true;return base.revision===state.revision?base:state;}
 };
}

// Only the latest time and open servings participate in a new offer.
// If undo removes a serving, rebuild that category on its next use.
class ServingIndex {
 readonly used=new Set<string>();
 private groups=new Map<string,{latest:number;open:FoodRecord[]}>();
 constructor(private readonly state:Ledger){
  for(const event of state.events)for(const change of event.changes)this.used.add(change.id);
 }
 history(pet:string,category:Category){
  const key=JSON.stringify([pet,category]);
  let group=this.groups.get(key);
  if(!group){
   group={latest:-Infinity,open:[]};
   for(const r of Object.values(this.state.records)){
    if(r.petId!==pet||r.food.category!==category)continue;
    group.latest=Math.max(group.latest,Date.parse(r.servedAt));
    if(!r.finalizedAt)group.open.push(r);
   }
   this.groups.set(key,group);
  }
  return group;
 }
 update({id,before,after}:Change){
  this.used.add(id);
  const r=(after??before)!;
  const key=JSON.stringify([r.petId,r.food.category]);
  const group=this.groups.get(key);
  if(!group)return;
  // A reopened serving or numeric property key may change Object.values order.
  if(!after||(!after.finalizedAt&&(!before||before.finalizedAt)&&/^\d+$/.test(id))||
    (before?.finalizedAt&&!after.finalizedAt)){
   this.groups.delete(key);return;
  }
  group.latest=Math.max(group.latest,Date.parse(after.servedAt));
  const pos=group.open.findIndex(item=>item.id===id);
  if(pos>=0){
   if(after.finalizedAt)group.open.splice(pos,1);
   else group.open[pos]=after;
  }else if(!after.finalizedAt)group.open.push(after);
 }
}
