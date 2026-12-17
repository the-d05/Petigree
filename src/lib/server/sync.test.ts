import {it,expect,vi,afterEach,beforeEach} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from './store';
import {completeDates,validMarks} from './completeness';
import {currentPlan} from './plan-store';
import {cursorFor,parseCursor,syncHeaders,deltaFrom,maxDelta} from '../domain/sync';
import {applyDelta} from '../domain/feeding';
import {pullLedger,SessionExpired} from '../client/outbox';

let db:Store;
vi.mock('./db',()=>({database:()=>db}));
beforeEach(()=>{db=new Store(':memory:');});
afterEach(()=>{vi.unstubAllGlobals();db.close();});
const at='2024-03-10T04:55:00Z',zone='America/New_York';
const offer={eventId:'first',at,expected:0,action:{type:'serve' as const,id:'a',petId:'default',meal:'dinner' as const,offered:1,
 food:{id:'v1',category:'pate' as const,kcalPerServing:42,adequacy:'complete' as const,verified:true}}};
const later={...offer,eventId:'second',at:'2024-03-10T07:05:00Z',expected:1,action:{...offer.action,id:'b'}};
it('round trips compound closing, reversal and redo from the indexed event log',()=>{
 const base=db.mutate(offer),cursor=cursorFor(base)!;
 expect(parseCursor(syncHeaders(base)['x-petigree-after'])).toEqual(cursor);
 expect(db.changesSince(cursor)?.events).toEqual([]);
 db.mutate(later);
 db.mutate({at:later.at,expected:2,reverse:'second',eventId:'undo'});
 const final=db.mutate({at:later.at,expected:3,reverse:'undo',eventId:'redo'});
 const delta=db.changesSince(cursor)!;
 expect(JSON.parse(db.snapshotJson())).toEqual(final);
 expect(delta).toEqual(deltaFrom(final,cursor));
 expect(applyDelta(base,delta)).toEqual(final);
 expect(base.records.a.finalizedAt).toBeNull();
 expect(db.revision()).toBe(4);
 expect(db.changesSince({...cursor,id:'fork'})).toBeUndefined();
 expect(db.changesSince({...cursor,generation:'other'})).toBeUndefined();
 expect(db.changesSince({...cursor,revision:8})).toBeUndefined();
 expect(db.eraseFeedingHistory(()=>true)).toBe(true);
 expect(db.changesSince(cursor)).toBeUndefined();
 const fresh=db.mutate({...offer,generation:db.read().generation,expected:5});
 expect(db.changesSince(cursorFor(fresh)!)?.events).toEqual([]);
 expect(db.changesSince({...cursorFor(fresh)!,generation:undefined})).toBeUndefined();
});
it('rejects malformed cursors and falls back beyond the bounded event window',()=>{
 for(const value of [null,'{}','[0,"x",null]','[1.5,"a",null]','[1,"a",false]','[1,"?",null]','["1","a",null]','x'.repeat(300)])expect(parseCursor(value)).toBeUndefined();
 const base=db.mutate(offer),c=cursorFor(base)!;
 for(let i=1;i<=maxDelta+1;i++)db.mutate({at,expected:i,eventId:'obs'+i,action:{type:'observe',id:'a',consumed:0.5}});
 expect(db.changesSince(c)).toBeUndefined();
 expect(deltaFrom(db.read(),c)).toBeUndefined();
});
it('rejects gaps, duplicate IDs and divergent records without changing the base',async()=>{
 const base=db.mutate(offer),copy=structuredClone(base);
 const final=db.mutate(later),delta=db.changesSince(cursorFor(base)!)!;
 const event=delta.events[0];
 expect(()=>applyDelta(base,{...delta,revision:3})).toThrow('Incomplete');
 for(const invalid of [{...event,id:'first'},{...event,revision:3},{...event,changes:[{...event.changes[0],before:null}]}])
  expect(()=>applyDelta(base,{...delta,events:[invalid]})).toThrow();
 expect(base).toEqual(copy);
 const fetch=vi.fn().mockResolvedValueOnce(Response.json({...delta,revision:4})).mockResolvedValueOnce(Response.json(final));
 vi.stubGlobal('fetch',fetch);
 expect(await pullLedger(base)).toEqual(final);
 expect(fetch.mock.calls[1]).toEqual(['/api/ledger',{redirect:'manual',signal:expect.any(AbortSignal)}]);
 fetch.mockResolvedValueOnce(new Response(null,{status:204})).mockResolvedValueOnce(new Response(null,{status:401}));
 expect(await pullLedger(base)).toBe(base);
 await expect(pullLedger(base)).rejects.toBeInstanceOf(SessionExpired);
});
it('invalidates only marked dates affected by compound changes or reversal, including across DST',()=>{
 const base=db.mutate(offer);
 const saved={'2024-03-09':{zone,revision:1},'2024-03-10':{zone,revision:2},'2024-03-01':'legacy','2024-03-02':{zone:'UTC',revision:1}};
 expect(completeDates(saved,base,zone)).toEqual(['2024-03-09']);
 const next=db.mutate(later);
 expect(completeDates(saved,next,zone)).toEqual(['2024-03-10']);
 const undone=db.mutate({at:later.at,reverse:'second',eventId:'undo',expected:2});
 expect(completeDates(saved,undone,zone)).toEqual([]);
});
it('invalidates plan and completeness caches on writes, local day, meal window and erasure',()=>{
 const before=new Date('2024-03-10T09:59:00Z'),after=new Date('2024-03-10T10:00:00Z');
 db.mutate(offer);
 const plan=currentPlan(before);
 expect(currentPlan(before).id).toEqual(plan.id);
 expect(currentPlan(after).id).not.toEqual(plan.id);
 expect(currentPlan(new Date('2024-03-11T10:00:00Z')).day).toBe('2024-03-11');
 const first=currentPlan(before);
 db.setSetting('complete-days',{'2024-03-09':{zone,revision:1}});
 expect(validMarks()).toEqual(['2024-03-09']);
 expect(currentPlan(before).id).not.toBe(first.id);
 db.mutate(later);expect(validMarks()).toEqual([]);
 expect(currentPlan(before).revision).toBe(2);
 db.eraseFeedingHistory(()=>true);
 expect(currentPlan(before).revision).toBe(3);
 expect(validMarks()).toEqual([]);
});
it('sees commits from a second SQLite connection and retains the cursor across reopen',()=>{
 const dir=mkdtempSync(join(tmpdir(),'petigree-sync-')),path=join(dir,'test.sqlite');
 const a=new Store(path),b=new Store(path);
 try{
  const state=a.mutate(offer),c=cursorFor(state)!,version=a.version();
  expect(a.changesSince(c)?.events).toHaveLength(0);
  b.mutate(later);
  expect(a.version()).not.toBe(version);
  const reopened=new Store(path);
  try{expect(applyDelta(state,reopened.changesSince(c)!)).toEqual(b.read());}finally{reopened.close();}
  b.eraseFeedingHistory(()=>true);
  expect(a.changesSince(c)).toBeUndefined();
 }finally{a.close();b.close();rmSync(dir,{recursive:true,force:true});}
});
it('does not reuse a completeness projection computed inside an aborted transaction',()=>{
 db.mutate(offer);
 expect(()=>db.transaction(()=>{
  db.setSetting('complete-days',{'2024-03-09':{zone,revision:1}});
  expect(validMarks()).toEqual(['2024-03-09']);
  throw Error('simulated interruption');
 })).toThrow('simulated interruption');
 expect(validMarks()).toEqual([]);
});

import {getProfile,saveProfile,ProfileConflict} from './profile';
import {matchesPlan,type PlanContext} from '../domain/plan-context';
it('remembers a profile-only revision and refuses stale settings without changing the plan',()=>{
 const now=new Date('2024-03-10T09:59:00Z');
 const initial=getProfile(),first=currentPlan(now);
 const changed=saveProfile({...initial,name:'Synthetic tablet'});
 const second=currentPlan(now);
 expect(second.profileRevision).toBe(changed.revision);
 expect(second.id).not.toBe(first.id);
 expect(second.revision).toBe(first.revision);
 expect(()=>saveProfile({...initial,name:'Stale draft'})).toThrow(ProfileConflict);
 expect(getProfile()).toEqual(changed);
 expect(currentPlan(now)).toEqual(second);
});
it('never marks a preview recorded under a different planning context',()=>{
 const context:PlanContext={revision:2,profileRevision:3,zone,day:'2024-03-10',elapsedMeals:['breakfast']};
 expect(matchesPlan(context,{...context})).toBe(true);
 for(const change of [{revision:3},{profileRevision:4},{day:'2024-03-11'},{zone:'UTC'},{elapsedMeals:[]},{elapsedMeals:['lunch' as const]}]){
  expect(matchesPlan(context,{...context,...change})).toBe(false);
 }
});

import {HistoryDiverged} from '../client/outbox';
import {maxBatch} from '../domain/sync';
it('refuses a restored fork at or beyond the same revision, including a fallback snapshot',async()=>{
 const base=db.mutate(offer);
 const fork={...cursorFor(base)!,id:'different'};
 expect(()=>db.mutate(later,fork)).toThrow(/cursor conflict/);
 expect(db.read()).toEqual(base);
 expect(db.mutate(offer,fork)).toEqual(base);
 const next=db.mutate(later,cursorFor(base));
 const fetch=vi.fn();
 vi.stubGlobal('fetch',fetch);
 for(const state of [base,next]){
  const copy=structuredClone(state);
  copy.events[0].id='different';
  fetch.mockResolvedValueOnce(Response.json(copy));
  await expect(pullLedger(base)).rejects.toBeInstanceOf(HistoryDiverged);
 }
 fetch.mockResolvedValueOnce(Response.json({from:fork})).mockResolvedValueOnce(Response.json(base));
 await expect(pullLedger(next)).rejects.toBeInstanceOf(HistoryDiverged);
});
it('commits ordered batches atomically, preserving idempotency and rejecting partial retries with different payloads',()=>{
 const invalid={...later,expected:9};
 expect(()=>db.mutateBatch([offer,invalid])).toThrow(/Revision conflict/);
 expect(db.revision()).toBe(0);
 expect(()=>db.mutateBatch([offer,offer])).toThrow(/batch/);
 expect(()=>db.mutateBatch(Array.from({length:maxBatch+1},(_,i)=>({...offer,eventId:String(i)})))).toThrow(/batch/);
 const base=db.mutateBatch([offer,later]);
 expect(base.revision).toBe(2);
 expect(db.mutateBatch([offer,later])).toEqual(base);
 expect(()=>db.mutateBatch([offer,{...later,action:{...later.action,offered:2}}])).toThrow(/Duplicate/);
 expect(db.read()).toEqual(base);
 const undo={expected:2,at:later.at,eventId:'undo',reverse:'second'};
 const replay=db.mutateBatch([later,undo],cursorFor(base));
 expect(replay.revision).toBe(3);
 expect(db.changesSince(cursorFor(base)!)?.events.map(e=>e.id)).toEqual(['undo']);
});

it('skips the confirmed prefix even when retention reset the event array',()=>{
 db.mutate(offer);
 db.eraseFeedingHistory(()=>true);
 const reset=db.read();
 const base=db.mutate({...offer,generation:reset.generation,expected:reset.revision});
 const saved={'2024-03-09':{zone,revision:base.revision}};
 const next=db.mutate({...later,generation:base.generation,expected:base.revision});
 const prefix=vi.fn(()=>base.events[0].changes);
 Object.defineProperty(next.events[0],'changes',{get:prefix});
 expect(completeDates(saved,{...next,events:next.events.slice(0,1),revision:base.revision},zone)).toEqual(['2024-03-09']);
 expect(completeDates(saved,next,zone)).toEqual([]);
 expect(prefix).not.toHaveBeenCalled();
});

it('avoids ledger reads for empty marks and unrelated writes but rechecks the household zone',()=>{
 db.mutate(offer);
 const read=vi.spyOn(db,'read');
 expect(validMarks()).toEqual([]);
 expect(read).not.toHaveBeenCalled();
 db.setSetting('complete-days',{'2024-03-09':{zone,revision:1}});
 expect(validMarks()).toEqual(['2024-03-09']);
 db.setSetting('unrelated',1);
 expect(validMarks()).toEqual(['2024-03-09']);
 expect(read).toHaveBeenCalledTimes(1);
 db.setSetting('profile',{...getProfile(),zone:'UTC'});
 expect(validMarks()).toEqual([]);
 expect(read).toHaveBeenCalledTimes(2);
});
