import {afterEach,expect,it,vi} from 'vitest';
import {emptyLedger} from '../domain/feeding';
import {maxBatch} from '../domain/sync';
import {pending,deliverBatch} from './outbox';
import {replay} from './replay';
import {feedingStatus} from './sync-status';
vi.mock('./outbox',async importActual=>({
 ...await importActual<typeof import('./outbox')>(),pending:vi.fn(),deliverBatch:vi.fn()
}));
afterEach(()=>{vi.unstubAllGlobals();vi.resetAllMocks();});

it.each(['discard','replace'])('stops before sending stale entries after another tab performs %s',async operation=>{
 const entries=Array.from({length:maxBatch+1},(_,expected)=>({
  expected,eventId:'e'+expected,reverse:'r'+expected,at:'2026-01-01T12:00:00Z'
 }));
 const last=entries.at(-1)!;
 let stored=entries;
 const request=vi.fn((_key:string,work:()=>Promise<unknown>)=>work());
 vi.stubGlobal('navigator',{locks:{request}});
 vi.mocked(pending).mockImplementation(async()=>stored);
 const accepted=vi.fn();
 vi.mocked(deliverBatch).mockImplementationOnce(async()=>{
  // The lock for the next chunk is acquired after this delayed response.
  await Promise.resolve();
  stored=operation==='discard'?[]:[{...last,reverse:'replaced'}];
  return {...emptyLedger(),revision:maxBatch};
 });
 expect(await replay(entries,emptyLedger(),accepted)).toBe(false);
 expect(deliverBatch).toHaveBeenCalledTimes(1);
 expect(vi.mocked(deliverBatch).mock.calls[0][0]).toEqual(entries.slice(0,maxBatch));
 expect(request).toHaveBeenCalledTimes(2);
 expect(accepted).toHaveBeenCalledWith(expect.objectContaining({revision:maxBatch}),1);
});

it('never labels a pending, blocked, disconnected or starting ledger synchronized',()=>{
 expect(feedingStatus(true,false,0,false,false)).toBe('Synchronized');
 expect(feedingStatus(false,false,0,false,false)).toBe('Reconnecting');
 expect(feedingStatus(true,false,0,true,false)).toBe('Reconnecting');
 expect(feedingStatus(true,false,2,true,false)).toBe('Saved locally');
 expect(feedingStatus(true,false,2,false,true)).toBe('Reconnecting');
 expect(feedingStatus(true,true,2,true,true)).toBe('Review required');
});

it('does not send after the session closes while rechecking the stored queue',async()=>{
 const row={expected:0,eventId:'queued',reverse:'prior',at:'2026-01-01T12:00:00Z'};
 let active=true;
 vi.stubGlobal('navigator',{});
 vi.mocked(pending).mockImplementation(async()=>{active=false;return [row];});
 const accepted=vi.fn();
 await replay([row],emptyLedger(),accepted,()=>active);
 expect(deliverBatch).not.toHaveBeenCalled();
 expect(accepted).not.toHaveBeenCalled();
});
