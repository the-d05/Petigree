import {afterEach,it,expect,vi} from 'vitest';
import {emptyLedger} from '../domain/feeding';
import {sameQueue,mayRefresh,usableSnapshot,deliver,SessionExpired,SyncConflict} from './outbox';
const request={eventId:'a',expected:0,at:'2026-01-01T00:00:00Z',reverse:'x'};
afterEach(()=>vi.unstubAllGlobals());
it('does not delete newly arrived or replaced pending records',()=>{
 expect(sameQueue(['a'],[request])).toBe(true);
 expect(sameQueue(['a','b'],[request])).toBe(false);
 expect(sameQueue(['b'],[request])).toBe(false);
 expect(sameQueue([],[request])).toBe(false);
});
it('prevents stale tabs from restoring a removed, expired, renewed or more current snapshot',()=>{
 const snapshot={ledger:emptyLedger(),profile:{},completeDays:[],expires:Date.now()+10000};
 expect(mayRefresh(undefined,snapshot,true)).toBe(true);
 expect(mayRefresh(undefined,snapshot,false)).toBe(false);
 expect(mayRefresh(snapshot,{...snapshot,expires:0},true)).toBe(false);
 expect(mayRefresh({...snapshot,expires:snapshot.expires+1},snapshot,false)).toBe(false);
 expect(mayRefresh({...snapshot,ledger:{...snapshot.ledger,revision:1}},snapshot,false)).toBe(false);
 expect(mayRefresh(snapshot,snapshot,false)).toBe(true);
});
it('retains pending events until the server acknowledges the event ID',async()=>{
 const fetch=vi.fn();
 vi.stubGlobal('fetch',fetch);
 fetch.mockResolvedValueOnce(new Response(null,{status:401}));
 await expect(deliver(request)).rejects.toBeInstanceOf(SessionExpired);
 fetch.mockResolvedValueOnce(new Response(null,{status:409}));
 await expect(deliver(request)).rejects.toBeInstanceOf(SyncConflict);
 fetch.mockResolvedValueOnce(Response.json(emptyLedger()));
 await expect(deliver(request)).rejects.toThrow('acknowledgment missing');
});
import {restage} from './outbox';
import {execute} from '../domain/feeding';
it('replays a reviewed offline batch without overwriting independent server records',()=>{
 const action={type:'serve' as const,id:'remote',petId:'default',meal:'breakfast' as const,food:{id:'v',category:'pate' as const,adequacy:'unknown' as const,kcalPerServing:null,verified:false},offered:1};
 const server=execute(emptyLedger(),action,'remote-event',request.at,0);
 const entries=[{eventId:'local',at:request.at,expected:0,action:{...action,id:'mine',food:{...action.food,category:'lickable' as const}}},{eventId:'second',at:request.at,expected:1,action:{type:'observe' as const,id:'mine',consumed:0.5}}];
 const preview=(base:typeof server,r:import('./outbox').Pending)=>execute(base,r.action!,r.eventId,r.at,r.expected);
 const next=restage(server,entries);
 expect(next.map(r=>r.expected)).toEqual([1,2]);
 const result=next.reduce(preview,server);
 expect(result.records.remote).toEqual(server.records.remote);
 expect(result.records.mine.consumed).toEqual(0.5);
 expect(()=>restage(server,entries.slice(1))).toThrow();
 expect(entries[0].expected).toBe(0);
});

it('cannot rebase pre-erasure requests onto a new generation even with matching revisions',()=>{
 const fresh={...emptyLedger(),generation:'new',revision:10};
 const old={...request,expected:10};
 expect(()=>restage(fresh,[old])).toThrow('Feeding history was reset');
 const snapshot={ledger:fresh,profile:{},completeDays:[],expires:Date.now()+10000};
 expect(mayRefresh(snapshot,{...snapshot,ledger:{...fresh,generation:'old',revision:50}},false)).toBe(false);
});

import {reviewPending,sameReviewed,type Pending} from './outbox';
it('isolates a failed entry and its dependent correction from unrelated work',()=>{
 const action={type:'serve' as const,id:'remote',petId:'default',meal:'bonus' as const,food:{id:'v',category:'lickable' as const,adequacy:'unknown' as const,kcalPerServing:null,verified:false},offered:1};
 const newer='2026-01-01T00:00:02Z';
 const server=execute(emptyLedger(),action,'remote-event',newer,0);
 const entries:Pending[]=[
  {eventId:'old-offer',at:request.at,expected:0,action:{...action,id:'old'}},
  {eventId:'dependent',at:request.at,expected:1,action:{type:'observe',id:'old',consumed:0.5}},
  {eventId:'independent',at:request.at,expected:2,action:{...action,id:'treat',food:{...action.food,category:'chase'},offered:3}}
 ];
 const preview=(base:typeof server,r:Pending)=>execute(base,r.action!,r.eventId,r.at,r.expected);
 const first=reviewPending(server,entries,[]);
 expect(first.rows.map(r=>r.status)).toEqual(['conflict','conflict','retry']);
 expect(first.unresolved).toBe(true);
 expect(reviewPending(server,entries,['old-offer']).unresolved).toBe(true);
 const final=reviewPending(server,entries,['old-offer','dependent']);
 expect(final.rows.map(r=>r.status)).toEqual(['discard','discard','retry']);
 expect(final.unresolved).toBe(false);
 expect(final.next).toEqual([{...entries[2],expected:server.revision}]);
 expect(final.next.reduce(preview,server).records.remote).toEqual(server.records.remote);
 expect(final.next.reduce(preview,server).records.treat.consumed).toBe(3);
 expect(entries.map(r=>r.expected)).toEqual([0,1,2]);
});
it('recognizes a lost acknowledgment without incrementing the next expected revision',()=>{
 const action={type:'serve' as const,id:'a',petId:'default',meal:'breakfast' as const,food:{id:'v',category:'pate' as const,adequacy:'unknown' as const,kcalPerServing:null,verified:false},offered:1};
 const base=execute(emptyLedger(),action,'sent',request.at,0);
 const entries:Pending[]=[{eventId:'sent',at:request.at,expected:0,action},{eventId:'next',at:request.at,expected:1,action:{type:'observe',id:'a',consumed:0.5}}];
 const review=reviewPending(base,entries,[]);
 expect(review.rows.map(r=>r.status)).toEqual(['acknowledged','retry']);
 expect(review.next).toEqual([entries[1]]);
 expect(review.unresolved).toBe(false);
 expect(reviewPending(base,[{...entries[0],action:{...action,offered:2}}],[]).unresolved).toBe(true);
});
it('detects queue additions, removals and changed same-ID payloads before a review write',()=>{
 const second={...request,eventId:'b'};
 expect(sameReviewed([second,request],[request,second])).toBe(true);
 expect(sameReviewed([request],[request,second])).toBe(false);
 expect(sameReviewed([request,second],[request])).toBe(false);
 expect(sameReviewed([{...request,reverse:'different'},second],[request,second])).toBe(false);
 expect(sameReviewed([{...request,expected:2},second],[request,second])).toBe(false);
});

import {mergeSnapshot} from './outbox';
it('preserves newer settings and acknowledged servings from separate tabs without crossing the trust boundary',()=>{
 const common={completeDays:['2026-01-01'],expires:Date.now()+5000};
 const newerProfile={...common,ledger:emptyLedger(),profile:{revision:3}};
 const newerLedger={...common,ledger:{...emptyLedger(),revision:1},profile:{revision:2}};
 const merged={...newerLedger,profile:newerProfile.profile,completeDays:[]};
 expect(mergeSnapshot(newerLedger,newerProfile)).toEqual(merged);
 expect(mergeSnapshot(newerProfile,newerLedger)).toEqual(merged);
 expect(mergeSnapshot(merged,newerProfile)).toBeUndefined();
 expect(mergeSnapshot(merged,newerLedger)).toBeUndefined();
 expect(mergeSnapshot(undefined,newerProfile)).toBeUndefined();
 expect(mergeSnapshot(newerLedger,{...newerProfile,expires:common.expires+1})).toBeUndefined();
 expect(mergeSnapshot(newerLedger,{...newerProfile,ledger:{...emptyLedger(),generation:'reset'}})).toBeUndefined();
});

import {advanceCopy} from './outbox';
import {reverseEvent} from '../domain/feeding';
import {unaffectedDays} from '../domain/attestations';
it('advances a trusted offline copy without renewing trust or losing unrelated marked dates',()=>{
 const action={type:'serve' as const,id:'food',petId:'default',meal:'breakfast' as const,offered:1,
  food:{id:'v',category:'pate' as const,verified:true,adequacy:'complete' as const,kcalPerServing:30}};
 const ledger=execute(emptyLedger(),action,'first','2026-01-03T01:30:00Z',0);
 const copy={profile:{zone:'America/New_York',revision:4},ledger,expires:Date.now()+60000,completeDays:['2026-01-01','2026-01-02']};
 const corrected=execute(ledger,{type:'observe',id:'food',consumed:0.5},'second','2026-01-03T12:00:00Z',1);
 const next=advanceCopy(copy,corrected)!;
 expect(next).toEqual({...copy,ledger:corrected,completeDays:['2026-01-01']});
 expect(advanceCopy(next,ledger)).toBe(next);
 expect(advanceCopy(undefined,corrected)).toBeUndefined();
 expect(advanceCopy({...copy,expires:0},corrected)).toBeUndefined();
 expect(advanceCopy(copy,{...corrected,generation:'reset'})).toBeUndefined();
 const reversed=reverseEvent(ledger,'first','undo','2026-01-03T12:00:00Z',1);
 expect(unaffectedDays(copy.completeDays,ledger,reversed,copy.profile.zone)).toEqual(['2026-01-01']);
 expect(unaffectedDays(copy.completeDays,ledger,{...corrected,events:[]},copy.profile.zone)).toEqual([]);
});
it('does not remove a queued entry when an acknowledgment has the right ID but different content',async()=>{
 const action={type:'serve' as const,id:'food',petId:'default',meal:'breakfast' as const,offered:1,
  food:{id:'v',category:'pate' as const,verified:true,adequacy:'complete' as const,kcalPerServing:30}};
 const server=execute(emptyLedger(),action,request.eventId,request.at,0);
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json(server)));
 await expect(deliver(request)).rejects.toThrow('payload differs');
});

it('refuses divergent cached histories during acknowledgments and independent profile saves',()=>{
 const action={type:'serve' as const,id:'a',petId:'default',meal:'breakfast' as const,offered:1,
  food:{id:'v',category:'pate' as const,verified:true,adequacy:'complete' as const,kcalPerServing:30}};
 const ledger=execute(emptyLedger(),action,'first',request.at);
 const copy={profile:{zone:'UTC',revision:2},ledger,expires:Date.now()+5000,completeDays:[]};
 const fork=execute(emptyLedger(),action,'fork',request.at);
 expect(()=>advanceCopy(copy,fork)).toThrow(/differs/);
 expect(()=>mergeSnapshot(copy,{...copy,ledger:fork})).toThrow(/differs/);
});

it('requires fresh opt-in for copies that predate server-bounded trust',()=>{
 const copy={ledger:emptyLedger(),profile:{},completeDays:[],expires:Date.now()+10000};
 expect(usableSnapshot(copy)).toBe(false);
 expect(usableSnapshot({...copy,sessionBound:true})).toBe(true);
 expect(usableSnapshot({...copy,sessionBound:true,expires:Date.now()+86400000})).toBe(false);
});

it('cannot roll back a newer trusted tab when a delayed opt-in finishes',()=>{
 const action={type:'serve' as const,id:'a',petId:'default',meal:'breakfast' as const,offered:1,
  food:{id:'v',category:'pate' as const,verified:true,adequacy:'complete' as const,kcalPerServing:30}};
 const ledger=execute(emptyLedger(),action,'first',request.at);
 const saved={sessionBound:true as const,ledger,profile:{revision:2},expires:Date.now()+5000,completeDays:[]};
 const next={...saved,expires:saved.expires+5000};
 expect(mergeSnapshot(saved,{...next,ledger:emptyLedger()},true)).toBeUndefined();
 expect(mergeSnapshot(saved,{...next,profile:{revision:1}},true)).toBeUndefined();
 const fork=execute(emptyLedger(),action,'other',request.at);
 expect(()=>mergeSnapshot(saved,{...next,ledger:fork},true)).toThrow(/differs/);
 expect(mergeSnapshot(saved,next,true)).toBe(next);
 expect(mergeSnapshot({...saved,expires:0},next,true)).toBe(next);
 expect(mergeSnapshot(undefined,next,true)).toBe(next);
});

it('never restores a cleared day when a delayed tab saves the same ledger and settings',()=>{
 const saved={sessionBound:true as const,ledger:emptyLedger(),profile:{revision:2,zone:'UTC'},
  expires:Date.now()+60000,completeDays:[] as string[],historySequence:2};
 const stale={...saved,completeDays:['2026-01-01'],historySequence:1};
 expect(mergeSnapshot(saved,stale)??saved).toEqual(saved);
 expect(mergeSnapshot(stale,saved)).toEqual(saved);
 expect(mergeSnapshot(saved,stale,true)).toBeUndefined();
 expect(mergeSnapshot(saved,{...stale,historySequence:undefined})??saved).toEqual(saved);
 const advanced={...stale,ledger:{...stale.ledger,revision:1}};
 expect(mergeSnapshot(saved,advanced)).toEqual({...saved,ledger:advanced.ledger});
 expect(mergeSnapshot(advanced,saved)).toEqual({...saved,ledger:advanced.ledger});
});

it('keeps only unaffected confirmations when ledger and journal updates cross',()=>{
 const action={type:'serve' as const,id:'a',petId:'default',meal:'breakfast' as const,offered:1,
  food:{id:'v',category:'pate' as const,verified:true,adequacy:'complete' as const,kcalPerServing:30}};
 const base=emptyLedger();
 const journal={sessionBound:true as const,ledger:base,profile:{revision:1,zone:'UTC'},
  expires:Date.now()+60000,completeDays:['2025-12-31','2026-01-01'],historySequence:3};
 const edit={...journal,historySequence:2,ledger:execute(base,action,'edit',request.at)};
 const expected={...journal,ledger:edit.ledger,completeDays:['2025-12-31']};
 expect(mergeSnapshot(journal,edit)).toEqual(expected);
 expect(mergeSnapshot(edit,journal)).toEqual(expected);
 const settings={...edit,profile:{revision:2,zone:'America/New_York'}};
 const invalidated={...expected,profile:settings.profile,completeDays:[]};
 expect(mergeSnapshot(settings,journal)).toEqual(invalidated);
 expect(mergeSnapshot(journal,settings)).toEqual(invalidated);
});
