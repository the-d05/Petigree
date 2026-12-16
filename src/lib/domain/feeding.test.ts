import { describe, it, expect } from 'vitest';
import { emptyLedger, execute, reverseLatest, reverseEvent, undoTarget, redoTarget, foodLabels } from './feeding';
import type { FoodVersion } from './nutrition';
const food:FoodVersion={id:'test-v1',category:'pate',kcalPerServing:32,adequacy:'complete',verified:true};
const at='2026-01-01T12:00:00Z';
const serve=(id:string, f=food)=>({type:'serve' as const,id,petId:'fictional-pet',food:f,meal:'breakfast' as const,offered:1});
describe('feeding ledger',()=>{
 it('uses approved labels',()=>{expect(foodLabels.chase).toBe('Treats');expect(foodLabels.lickable).toBe('Licky');});
 it('records offered without asserting consumption',()=>{const s=execute(emptyLedger(),serve('a'),'e1',at);expect(s.records.a.consumed).toBeNull();});
 it('finalizes preceding category and atomically undoes',()=>{
  const a=execute(emptyLedger(),serve('a'),'e1',at);
  const b=execute(a,serve('b'),'e2',at);
  expect(b.records.a.confidence).toBe('assumed');
  const c=reverseLatest(b,'e3',at);
  expect(c.records.a).toEqual(a.records.a);expect(c.records.b).toBeUndefined();
  expect(reverseLatest(c,'e4',at).records).toEqual(b.records);
 });
 it('preserves observed fraction',()=>{
  let s=execute(emptyLedger(),serve('a'),'e1',at);
  s=execute(s,{type:'observe',id:'a',consumed:.875},'e2',at);
  s=execute(s,serve('b'),'e3',at);
  expect(s.records.a.consumed).toBe(.875);
  expect(s.records.a.confidence).toBe('observed');
 });
 it('does not finalize unrelated dry food',()=>{
  const dry:FoodVersion={...food,id:'dry-v1',category:'dry'};
  let s=execute(emptyLedger(),{...serve('dry',dry),dryMode:'top-up'},'e1',at);
  s=execute(s,serve('pate'),'e2',at);
  expect(s.records.dry.finalizedAt).toBeNull();
 });
 it('rejects stale revision, duplicate ID and excess consumption',()=>{
  const s=execute(emptyLedger(),serve('a'),'e1',at);
  expect(()=>execute(s,serve('b'),'e2',at,0)).toThrow('Revision conflict');
  expect(()=>execute(s,serve('b'),'e1',at)).toThrow('Duplicate event');
  expect(()=>execute(s,{type:'observe',id:'a',consumed:2},'e2',at)).toThrow('Quantity exceeds');
 });
 it('rejects pate in Bonus',()=>{expect(()=>execute(emptyLedger(),{...serve('a'),meal:'bonus'},'e1',at)).toThrow('Category not permitted');});
});

describe('leftover reconciliation',()=>{
 it('retains unresolved remainder when a partial wet serving closes',()=>{
  let s=execute(emptyLedger(),serve('a'),'e1',at);
  s=execute(s,{type:'observe',id:'a',consumed:.75},'e2',at);
  s=execute(s,serve('b'),'e3',at);
  expect(s.records.a.unresolved).toBe(.25);
  expect(s.records.a.discarded).toBe(0);
 });
 it('records removal without inventing consumption',()=>{
  let s=execute(emptyLedger(),serve('a'),'e1',at);
  s=execute(s,{type:'remove',id:'a',consumed:null},'e2',at);
  expect(s.records.a.consumed).toBeNull();
  expect(s.records.a.unresolved).toBe(1);
  expect(s.records.a.finalizedAt).toBe(at);
 });
 it('requires reconciliation for dry replacement but allows top-up',()=>{
  const dry:FoodVersion={...food,id:'dry-v1',category:'dry'};
  let s=execute(emptyLedger(),{...serve('a',dry),dryMode:'top-up'},'e1',at);
  expect(()=>execute(s,{...serve('b',dry),dryMode:'replace'},'e2',at)).toThrow('Reconcile');
  s=execute(s,{...serve('b',dry),dryMode:'top-up'},'e2',at);
  expect(s.records.a.finalizedAt).toBeNull();
  s=execute(s,{type:'remove',id:'a',consumed:.5},'e3',at);
  expect(s.records.a.discarded).toBe(.5);
 });
});

describe('retry and targeted correction',()=>{
 it('returns unchanged ledger for identical retry despite old revision',()=>{
  const a=execute(emptyLedger(),serve('a'),'e1',at,0);
  expect(execute(a,serve('a'),'e1',at,0)).toBe(a);
 });
 it('reverses unrelated earlier event without affecting later entry',()=>{
  let s=execute(emptyLedger(),serve('a'),'e1',at);
  const dry:FoodVersion={...food,id:'dry-v1',category:'dry'};
  s=execute(s,{...serve('b',dry),dryMode:'top-up'},'e2',at);
  s=reverseEvent(s,'e1','e3',at);
  expect(s.records.a).toBeUndefined();
  expect(s.records.b.offered).toBe(1);
  expect(reverseEvent(s,'e1','e3',at,2)).toBe(s);
 });
 it('rejects reversal after another observation',()=>{
  let s=execute(emptyLedger(),serve('a'),'e1',at);
  s=execute(s,{type:'observe',id:'a',consumed:.5},'e2',at);
  expect(()=>reverseEvent(s,'e1','e3',at)).toThrow('Undo conflict');
 });
 it('does not automatically finalize unknown grazing food',()=>{
  const dry:FoodVersion={...food,id:'dry-v1',category:'dry'};
  const s=execute(emptyLedger(),{...serve('a',dry),dryMode:'top-up'},'e1',at);
  expect(()=>execute(s,{type:'finalize',id:'a'},'e2',at)).toThrow('Reconcile');
 });
});

describe('historical integrity',()=>{
 it('rejects dry mode on wet food',()=>{
  expect(()=>execute(emptyLedger(),{...serve('a'),dryMode:'top-up'},'e1',at)).toThrow('Dry mode only');
 });
 it('rejects delayed serving before a newer serving',()=>{
  const s=execute(emptyLedger(),serve('a'),'e1',at);
  expect(()=>execute(s,serve('b'),'e2','2026-01-01T11:00:00Z')).toThrow('chronology');
 });
 it('rejects observation before serving',()=>{
  const s=execute(emptyLedger(),serve('a'),'e1',at);
  expect(()=>execute(s,{type:'observe',id:'a',consumed:.5},'e2','2026-01-01T11:00:00Z')).toThrow('predates');
 });
 it('does not reuse historical serving identifiers',()=>{
  const s=reverseLatest(execute(emptyLedger(),serve('a'),'e1',at),'e2',at);
  expect(()=>execute(s,serve('a'),'e3',at)).toThrow('previously used');
 });
 it('does not erase known discards during removal',()=>{
  const s=execute(execute(emptyLedger(),serve('a'),'e1',at),{type:'discard',id:'a',amount:.5},'e2',at);
  expect(()=>execute(s,{type:'remove',id:'a',consumed:.75},'e3',at)).toThrow('previous discard');
 });
});

describe('multi-step reversal',()=>{
 it('undoes two dependent changes and redoes both in order',()=>{
  let s=execute(emptyLedger(),serve('a'),'e1',at);
  s=execute(s,{type:'observe',id:'a',consumed:.5},'e2',at);
  s=reverseEvent(s,undoTarget(s)!,'e3',at);
  s=reverseEvent(s,undoTarget(s)!,'e4',at);
  expect(s.records.a).toBeUndefined();
  s=reverseEvent(s,redoTarget(s)!,'e5',at);
  expect(s.records.a.consumed).toBeNull();
  s=reverseEvent(s,redoTarget(s)!,'e6',at);
  expect(s.records.a.consumed).toBe(.5);
  expect(redoTarget(s)).toBeUndefined();
 });
 it('clears redo after a new action',()=>{
  let s=execute(emptyLedger(),serve('a'),'e1',at);
  s=reverseEvent(s,undoTarget(s)!,'e2',at);
  s=execute(s,serve('b'),'e3',at);
  expect(redoTarget(s)).toBeUndefined();
 });
});

import {feedingSequence,type FeedingRequest} from './feeding';
it('matches the single-event reducer after corrections, compound failures, numeric IDs and reversal chains',()=>{
 const dry={...food,category:'dry' as const};
 const base=execute(emptyLedger(),serve('original'),'first',at);
 const original=structuredClone(base);
 const sequence=feedingSequence(base);
 let expected=base;
 function add(id:string,change:Pick<FeedingRequest,'action'|'reverse'>,time=at){
  const entry={...change,expected:expected.revision,eventId:id,at:time};
  const next=change.action?execute(expected,change.action,id,time):reverseEvent(expected,change.reverse!,id,time);
  expect(sequence.append(entry)).toEqual(next.events.at(-1));
  expect(sequence.append(entry)).toBeUndefined();
  expected=next;
 }
 add('second',{action:serve('later')},'2026-01-01T12:01:00Z');
 expect(()=>sequence.append({action:serve('too-early'),expected:2,eventId:'early',at})).toThrow(/predates/);
 add('undo',{reverse:'second'},'2026-01-01T12:02:00Z');
 expect(()=>sequence.append({action:serve('later'),expected:3,eventId:'reuse',at})).toThrow(/previously/);
 expect(()=>sequence.append({action:{...serve('bad'),offered:-1},expected:3,eventId:'broken',at})).toThrow(/quantity/);
 add('another',{action:serve('replacement')});
 for(const id of ['10','2']){
  add('offer'+id,{action:{...serve(id,dry),dryMode:'top-up'}});
  add('observe'+id,{action:{type:'observe',id,consumed:1}});
 }
 add('replace',{action:{...serve('new',dry),dryMode:'replace'}});
 add('undo-replace',{reverse:'replace'});
 add('redo-replace',{reverse:'undo-replace'});
 expect(sequence.finish()).toEqual(expected);
 expect(base).toEqual(original);
 expect(()=>sequence.append({expected:expected.revision,at,eventId:'more',action:serve('next')})).toThrow(/Closed/);
});
