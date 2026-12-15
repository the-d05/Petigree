import {afterEach,it,expect,vi} from 'vitest';
import {emptyLedger} from '../domain/feeding';
import {sameQueue,mayRefresh,deliver,SessionExpired,SyncConflict} from './outbox';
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
 const next=restage(server,entries,preview);
 expect(next.map(r=>r.expected)).toEqual([1,2]);
 const result=next.reduce(preview,server);
 expect(result.records.remote).toEqual(server.records.remote);
 expect(result.records.mine.consumed).toEqual(0.5);
 expect(()=>restage(server,entries.slice(1),preview)).toThrow();
 expect(entries[0].expected).toBe(0);
});

it('cannot rebase pre-erasure requests onto a new generation even with matching revisions',()=>{
 const fresh={...emptyLedger(),generation:'new',revision:10};
 const old={...request,expected:10};
 expect(()=>restage(fresh,[old],()=>{throw Error('must not preview');})).toThrow('Feeding history was reset');
 const snapshot={ledger:fresh,profile:{},completeDays:[],expires:Date.now()+10000};
 expect(mayRefresh(snapshot,{...snapshot,ledger:{...fresh,generation:'old',revision:50}},false)).toBe(false);
});
