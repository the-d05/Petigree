import {afterEach,expect,it,vi} from 'vitest';
import {emptyLedger,execute} from '../domain/feeding';
import {eventRequest} from '../server/request';
import {anchored,checkQueueHistory,requireReplayHistory,wireRequest,HistoryDiverged,SyncConflict} from './queue-history';
import {checkHistory,deliverBatch,reviewPending} from './outbox';

const at='2026-01-01T12:00:00Z';
const meal={type:'serve' as const,id:'meal',petId:'default',meal:'breakfast' as const,offered:1,
 food:{id:'v1',category:'pate' as const,kcalPerServing:32,adequacy:'complete' as const,verified:true}};
const original=execute(emptyLedger(),meal,'first',at);
const fork=execute(emptyLedger(),meal,'replacement',at);
const request={expected:1,at,eventId:'correction',action:{type:'observe' as const,id:'meal',consumed:.25}};
const entry=anchored(request,original);
afterEach(()=>vi.unstubAllGlobals());

it('retains only the confirmed cursor locally and leaves the wire contract unchanged',()=>{
 expect(entry.anchor).toEqual({revision:1,id:'first',generation:undefined});
 expect(eventRequest.safeParse(entry).success).toBe(false);
 expect(eventRequest.parse(wireRequest(entry))).toEqual(request);
 expect(requireReplayHistory(original,[entry])).toBeUndefined();
 const advanced=execute(original,request.action,request.eventId,at);
 expect(reviewPending(advanced,[entry],[]).rows[0].status).toBe('acknowledged');
});

it('stops before sending or discarding anything when a later entry identifies a fork',async()=>{
 const send=vi.fn();
 vi.stubGlobal('fetch',send);
 const first=anchored({...request,eventId:'other'},fork);
 await expect(deliverBatch([first],fork,[entry])).rejects.toBeInstanceOf(HistoryDiverged);
 expect(send).not.toHaveBeenCalled();
 expect(()=>reviewPending(fork,[entry],[entry.eventId])).toThrow(HistoryDiverged);
 expect(()=>checkQueueHistory(emptyLedger(),[entry])).toThrow(HistoryDiverged);
});

it('requires explicit review of legacy requests and retains the reset discard path',()=>{
 expect(()=>requireReplayHistory(original,[request])).toThrow(SyncConflict);
 expect(reviewPending(original,[request],[]).rows[0].status).toBe('retry');
 const reset={...emptyLedger(),revision:2,generation:'reset'};
 expect(()=>requireReplayHistory(reset,[entry])).toThrow(SyncConflict);
 expect(reviewPending(reset,[entry],[]).unresolved).toBe(true);
 expect(reviewPending(reset,[entry],[entry.eventId]).next).toEqual([]);
 const fresh=anchored({...request,expected:2,generation:'reset'},reset);
 expect(checkHistory(original,reset)).toBe(reset);
 expect(()=>checkHistory(reset,{...original,revision:3})).toThrow(HistoryDiverged);
 expect(()=>checkQueueHistory(original,[fresh])).toThrow(HistoryDiverged);
 expect(()=>checkQueueHistory({...reset,generation:'parallel'},[fresh])).toThrow(HistoryDiverged);
 expect(fresh.anchor).toEqual({revision:2,generation:'reset',id:null});
 expect(()=>requireReplayHistory(execute(reset,meal,'new',at),[fresh])).not.toThrow();
});

it('protects successors at the newly acknowledged event even after restart without a snapshot',()=>{
 const later={...request,expected:2,eventId:'later'};
 const queued=anchored(later,original);
 const accepted=execute(original,request.action,request.eventId,at);
 const resumed=structuredClone(anchored(queued,accepted));
 expect(resumed.expected).toBe(later.expected);
 expect(requireReplayHistory(accepted,[resumed])).toBeUndefined();
 const other=execute(original,request.action,'alternate',at);
 expect(()=>requireReplayHistory(other,[resumed])).toThrow(HistoryDiverged);
});
